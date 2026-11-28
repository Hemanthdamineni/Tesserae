/**
 * Text-to-speech panel.
 *
 * Loaded on demand by `text-to-speech.astro` so no speech code ships to pages
 * that do not read text aloud.
 *
 * The panel owns the browser APIs: it populates the voice picker from
 * `speechSynthesis.getVoices()` (handling the async `voiceschanged` event),
 * builds a `SpeechSynthesisUtterance` from the current settings and drives
 * play / pause / resume / stop. Everything that is worth unit-testing — voice
 * grouping and filtering by language, clamping rate/pitch/volume, building the
 * utterance settings from the form and guarding the text length — lives in
 * pure functions in this module, so it can be tested without a DOM or a
 * `speechSynthesis` implementation (jsdom has neither).
 *
 * Nothing here talks to the network: the voices come from the browser's local
 * engine and the page never sends the text anywhere.
 */
import type { OptionValues, TextRunResult } from '@/lib/types';
import { capabilities } from '@/lib/capabilities';
import { clamp } from '@/lib/format';
import { downloadBlob } from '@/lib/files';
import {
  extractReadableText,
  sentenceIndexAt,
  splitSentences,
  splitSpeechChunks,
  type SentenceSpan,
  type SpeechChunk,
} from '@/tools/audio/read-aloud';
import {
  encodeSpeechMp3,
  encodeSpeechWav,
  loadNeuralTts,
  synthesizeLongText,
} from '@/tools/audio/neural-tts';
import { bindRangeOutputs, clearError, readOptions, showError } from '../workbench/shared';

/**
 * Overall cap on the text the panel accepts. Text is spoken in sentence-sized
 * chunks well below browser limits; this only stops an accidental paste of a
 * whole book from freezing the tab, and is reported rather than silently cut.
 */
export const MAX_TEXT_LENGTH = 100_000;

/** The runtime shape of a `SpeechSynthesisVoice`. */
export interface VoiceLike {
  name: string;
  lang: string;
  default: boolean;
  localService: boolean;
  voiceURI: string;
}

/** The speech controls the user has set. Values are un-clamped form inputs. */
export type TtsSettings = {
  voiceId: string;
  rate: number;
  pitch: number;
  volume: number;
};

/** One group in the voice picker: all voices of a language tag. */
export interface VoiceGroup {
  lang: string;
  label: string;
  voices: VoiceLike[];
}

/** The resolved, clamped settings the speech engine is told to use. */
export interface UtteranceConfig {
  /** The text to speak, truncated to `MAX_TEXT_LENGTH` when too long. */
  text: string;
  /** The `voiceURI` of the chosen voice, or null for the browser default. */
  voiceURI: string | null;
  /** The `lang` of the chosen voice, or null for the browser default. */
  lang: string | null;
  rate: number;
  pitch: number;
  volume: number;
  /** Whether the text was cut short by the length guard. */
  truncated: boolean;
  /** Character count of the text. */
  characters: number;
  /** Word count of the text. */
  words: number;
  /** How many sentence-sized chunks the text will be spoken in. */
  chunks: number;
}

const DEFAULT_SETTINGS: TtsSettings = { voiceId: '', rate: 1, pitch: 1, volume: 1 };

/** Clamp the speech rate into the range the engine accepts. */
export function clampRate(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_SETTINGS.rate;
  return clamp(n, 0.1, 10);
}

/** Clamp the pitch into the range the engine accepts. */
export function clampPitch(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_SETTINGS.pitch;
  return clamp(n, 0, 2);
}

/** Clamp the volume into the range the engine accepts. */
export function clampVolume(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_SETTINGS.volume;
  return clamp(n, 0, 1);
}

/** Read a numeric form field, falling back when it is empty or malformed. */
function asFinite(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** Normalise raw form values into clamped, finite settings. */
export function normalizeSettings(raw: Partial<TtsSettings> | OptionValues): TtsSettings {
  return {
    voiceId: typeof raw.voiceId === 'string' ? raw.voiceId : '',
    rate: clampRate(asFinite(raw.rate, DEFAULT_SETTINGS.rate)),
    pitch: clampPitch(asFinite(raw.pitch, DEFAULT_SETTINGS.pitch)),
    volume: clampVolume(asFinite(raw.volume, DEFAULT_SETTINGS.volume)),
  };
}

/** A readable display name for a BCP-47 language tag, e.g. "en" → "English". */
export function languageLabel(lang: string): string {
  if (!lang) return lang;
  try {
    const names = new Intl.DisplayNames(['en'], {
      type: 'language',
      languageDisplay: 'standard',
    });
    return names.of(lang) ?? lang;
  } catch {
    return lang;
  }
}

/**
 * Group voices by their language tag, skip empties, sort the groups by
 * language, and sort the voices within each group by name. This is what the
 * picker's `<optgroup>`s are built from.
 */
export function groupVoices(voices: VoiceLike[]): VoiceGroup[] {
  const byLang = new Map<string, VoiceLike[]>();
  for (const voice of voices) {
    if (!voice || !voice.lang) continue;
    const list = byLang.get(voice.lang);
    if (list) list.push(voice);
    else byLang.set(voice.lang, [voice]);
  }
  return [...byLang.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([lang, list]) => ({
      lang,
      label: `${lang} · ${languageLabel(lang)}`,
      voices: [...list].sort((a, b) => a.name.localeCompare(b.name)),
    }));
}

/** The voice whose `voiceURI` (or `name`) matches `id`, or undefined. */
export function findVoice(voices: VoiceLike[], id: string): VoiceLike | undefined {
  if (!id) return undefined;
  const wanted = id.trim().toLowerCase();
  return voices.find((voice) => {
    if (!voice) return false;
    return voice.voiceURI.toLowerCase() === wanted || voice.name.toLowerCase() === wanted;
  });
}

/** Cut the text down to `MAX_TEXT_LENGTH` if it is too long to speak. */
export function guardTextLength(text: string): { text: string; truncated: boolean } {
  const length = [...text].length;
  if (length <= MAX_TEXT_LENGTH) return { text, truncated: false };
  return {
    text: [...text].slice(0, MAX_TEXT_LENGTH).join(''),
    truncated: true,
  };
}

function countWords(text: string): number {
  const match = text.trim().match(/\S+/g);
  return match ? match.length : 0;
}

/**
 * Turn the current text and settings into the exact values the speech engine
 * is told to use. Pure: given the same inputs it always returns the same
 * config, so the tool's `run()` and the panel build identical plans.
 */
export function buildUtteranceConfig(
  text: string,
  settings: TtsSettings,
  voice?: VoiceLike,
): UtteranceConfig {
  const guarded = guardTextLength(text ?? '');
  const speech = guarded.text;
  // A resolved voice wins; otherwise the requested voice id itself is the
  // voice URI (that is what the meta `voice` option holds — the panel fills
  // it from `getVoices()`, and the pure tool `run()` has no voice list to
  // resolve against). Blank means the browser default.
  const voiceURI = voice?.voiceURI ?? (settings.voiceId.trim() || null);
  return {
    text: speech,
    voiceURI,
    lang: voice?.lang ? voice.lang : null,
    rate: settings.rate,
    pitch: settings.pitch,
    volume: settings.volume,
    truncated: guarded.truncated,
    characters: [...speech].length,
    words: countWords(speech),
    chunks: speech.trim() ? splitSpeechChunks(speech).length : 0,
  };
}

/** Build a `TextRunResult` report describing a speech plan. */
export function planToResult(config: UtteranceConfig): TextRunResult {
  const notes: string[] = [];
  const warnings: string[] = [];

  if (config.voiceURI) {
    notes.push(`Voice: ${config.voiceURI}${config.lang ? ` (${config.lang})` : ''}.`);
  } else {
    notes.push('No voice selected — the browser will use its default voice.');
  }
  notes.push(
    `Rate ${config.rate.toFixed(1)} · pitch ${config.pitch.toFixed(1)} · volume ${config.volume.toFixed(1)}.`,
  );
  if (config.chunks > 1) {
    notes.push(
      `Long text is read in ${config.chunks.toLocaleString()} sentence-sized chunks, so nothing is cut off.`,
    );
  }
  if (config.truncated) {
    warnings.push(
      `The text was cut to ${MAX_TEXT_LENGTH.toLocaleString()} characters — the panel’s overall limit.`,
    );
  }

  return {
    output: JSON.stringify(
      {
        text: config.text,
        voice: config.voiceURI,
        rate: config.rate,
        pitch: config.pitch,
        volume: config.volume,
        characters: config.characters,
        words: config.words,
        chunks: config.chunks,
        truncated: config.truncated,
      },
      null,
      2,
    ),
    render: 'code',
    language: 'json',
    stats: {
      characters: config.characters,
      words: config.words,
      rate: config.rate,
      pitch: config.pitch,
      volume: config.volume,
    },
    notes,
    warnings: warnings.length ? warnings : undefined,
  };
}

/**
 * Mount the text-to-speech panel into a `[data-tts-panel]` element.
 *
 * This is the only place the panel touches `speechSynthesis`, so when a
 * browser (or jsdom) has none, the panel degrades gracefully: it shows an
 * honest message and never throws.
 */
export function mountTextToSpeechPanel(panel: HTMLElement): void {
  const textEl = panel.querySelector<HTMLTextAreaElement>('[data-tts-text]')!;
  const voiceSelect = panel.querySelector<HTMLSelectElement>('[data-tts-voice]')!;
  const voiceStatus = panel.querySelector<HTMLElement>('[data-tts-voice-status]')!;
  const optionsRoot = panel.querySelector<HTMLElement>('[data-options]') ?? panel;
  const playBtn = panel.querySelector<HTMLButtonElement>('[data-tts-play]')!;
  const pauseBtn = panel.querySelector<HTMLButtonElement>('[data-tts-pause]')!;
  const stopBtn = panel.querySelector<HTMLButtonElement>('[data-tts-stop]')!;
  const generateBtn = panel.querySelector<HTMLButtonElement>('[data-tts-generate]');
  const engineSelect = panel.querySelector<HTMLSelectElement>('[data-tts-engine]');
  const formatSelect = panel.querySelector<HTMLSelectElement>('[data-tts-format]');
  const fileInput = panel.querySelector<HTMLInputElement>('[data-tts-file]');
  const highlight = panel.querySelector<HTMLElement>('[data-tts-highlight]');
  const neuralWrap = panel.querySelector<HTMLElement>('[data-tts-neural-wrap]');
  const neuralVoice = panel.querySelector<HTMLSelectElement>('[data-tts-neural-voice]');
  const engineStatus = panel.querySelector<HTMLElement>('[data-tts-engine-status]');
  const status = panel.querySelector<HTMLElement>('[data-tts-status]')!;
  const errorBox = panel.querySelector<HTMLElement>('[data-tts-error]')!;
  const resultWrap = panel.querySelector<HTMLElement>('[data-tts-result]')!;

  if (!textEl || !voiceSelect || !voiceStatus || !playBtn || !pauseBtn || !stopBtn) return;

  bindRangeOutputs(panel);
  clearError(errorBox);

  const unsupported = (message: string): void => {
    playBtn.disabled = true;
    pauseBtn.disabled = true;
    stopBtn.disabled = true;
    if (status) status.textContent = message;
    if (errorBox) showError(errorBox, message);
  };

  // jsdom has no speechSynthesis — degrade gracefully instead of crashing.
  if (!capabilities.speechSynthesis || typeof window.speechSynthesis === 'undefined') {
    unsupported('Your browser does not support the Web Speech API.');
    return;
  }

  const synth = window.speechSynthesis;
  const voices: VoiceLike[] = [];

  /** Rebuild the voice picker, grouped by language. */
  function populateVoices(): void {
    const available = synth.getVoices();
    voices.length = 0;
    for (const voice of available) {
      if (voice && voice.name && voice.voiceURI) {
        voices.push({
          name: voice.name,
          lang: voice.lang,
          default: voice.default,
          localService: voice.localService,
          voiceURI: voice.voiceURI,
        });
      }
    }
    const groups = groupVoices(voices);

    voiceSelect.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Browser default';
    voiceSelect.appendChild(placeholder);

    for (const group of groups) {
      const optgroup = document.createElement('optgroup');
      optgroup.label = group.label;
      for (const voice of group.voices) {
        const option = document.createElement('option');
        option.value = voice.voiceURI;
        option.textContent = `${voice.name}${voice.default ? ' (default)' : ''}`;
        optgroup.appendChild(option);
      }
      voiceSelect.appendChild(optgroup);
    }

    voiceStatus.textContent = voices.length
      ? `${voices.length} voice${voices.length === 1 ? '' : 's'} from your browser.`
      : 'No voices found — the browser will use its default voice.';
    voiceSelect.disabled = voices.length === 0;
  }

  // getVoices() is async: it may be empty until 'voiceschanged' fires.
  populateVoices();
  synth.addEventListener?.('voiceschanged', populateVoices);

  /** The settings the panel currently holds. */
  function settings(): TtsSettings {
    return normalizeSettings({
      ...readOptions(optionsRoot),
      voiceId: voiceSelect.value,
    });
  }

  /** Render the validated speech plan under the controls. */
  function renderResult(): void {
    const text = textEl.value;
    if (!text.trim() || !resultWrap) return;
    const host = resultWrap.querySelector<HTMLElement>('[data-tts-report]')!;
    if (!host) return;
    const voice = findVoice(voices, voiceSelect.value);
    const config = buildUtteranceConfig(text, settings(), voice);
    host.replaceChildren();
    const pre = document.createElement('pre');
    pre.className = 'overflow-x-auto rounded-lg border p-3 text-xs leading-relaxed';
    pre.textContent = JSON.stringify(config, null, 2);
    host.appendChild(pre);
    if (config.truncated) {
      const note = document.createElement('p');
      note.className = 'mt-2 text-xs text-[rgb(var(--danger))]';
      note.textContent = `Only the first ${MAX_TEXT_LENGTH.toLocaleString()} characters can be spoken — the overall limit.`;
      host.appendChild(note);
    }
    resultWrap.hidden = false;
  }

  function renderHighlight(text: string, index: number): void {
    if (!highlight) return;
    const spans = splitSentences(text);
    highlight.replaceChildren();
    spans.forEach((sentence, i) => {
      const span = document.createElement('span');
      span.textContent = `${sentence.text} `;
      span.className = i === index ? 'rounded bg-[rgb(var(--accent-soft))]' : '';
      highlight.appendChild(span);
    });
    highlight.hidden = spans.length === 0;
  }

  async function generateNeuralAudio(): Promise<void> {
    if (!generateBtn) return;
    const text = textEl.value;
    if (!text.trim()) {
      showError(errorBox, 'Enter some text to generate.', 'It cannot be blank.');
      return;
    }
    const guarded = guardTextLength(text);
    const source = guarded.text;
    renderResult();
    generateBtn.disabled = true;
    clearError(errorBox);
    try {
      const backend = await loadNeuralTts({
        onProgress: (_, message) => {
          if (engineStatus && message) engineStatus.textContent = message;
        },
      });
      const result = await synthesizeLongText(source, {
        backend,
        voice: neuralVoice?.value || 'af_heart',
        speed: settings().rate,
        onProgress: (_, message) => {
          if (engineStatus && message) engineStatus.textContent = message;
        },
      });
      const format = formatSelect?.value === 'mp3' ? 'mp3' : 'wav';
      const blob =
        format === 'mp3' ? await encodeSpeechMp3(result.audio) : encodeSpeechWav(result.audio);
      downloadBlob(blob, `tesserae-speech.${format}`);
      if (result.chunks.length) renderHighlight(source, 0);
      if (status) status.textContent = `Downloaded ${format.toUpperCase()} audio.`;
      if (engineStatus) engineStatus.textContent = 'Audio ready.';
    } catch (error) {
      showError(errorBox, error instanceof Error ? error.message : 'Audio generation failed.');
    } finally {
      generateBtn.disabled = false;
    }
  }

  function syncEngine(): void {
    const neural = engineSelect?.value === 'neural';
    if (neuralWrap) neuralWrap.hidden = !neural;
    if (panel.querySelector<HTMLElement>('[data-tts-browser-voice]')) {
      panel.querySelector<HTMLElement>('[data-tts-browser-voice]')!.hidden = neural;
    }
    playBtn.hidden = neural;
    pauseBtn.hidden = neural;
    stopBtn.hidden = neural;
    if (generateBtn) generateBtn.hidden = !neural;
  }

  engineSelect?.addEventListener('change', syncEngine);
  generateBtn?.addEventListener('click', () => void generateNeuralAudio());
  fileInput?.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    clearError(errorBox);
    if (status) status.textContent = `Reading ${file.name}…`;
    void extractReadableText(file)
      .then(({ text, warning }) => {
        textEl.value = text;
        renderHighlight(text, -1);
        if (warning) {
          showError(errorBox, warning);
          if (status) status.textContent = `Loaded ${file.name} — no readable text.`;
        } else {
          clearError(errorBox);
          if (status) status.textContent = `Loaded ${file.name}.`;
        }
      })
      .catch((error) =>
        showError(errorBox, error instanceof Error ? error.message : 'Could not read that file.'),
      )
      .finally(() => {
        fileInput.value = '';
      });
  });
  syncEngine();

  /** The text currently being spoken, chunk by chunk. */
  let playback: {
    chunks: SpeechChunk[];
    spans: SentenceSpan[];
    index: number;
    token: number;
  } | null = null;
  /** Bumped on every play/stop so stale utterance callbacks are ignored. */
  let session = 0;
  /** Whether the engine is currently producing audio. */
  let speaking = false;
  /** Whether the engine is paused mid-sentence. */
  let paused = false;

  function syncButtons(): void {
    playBtn.disabled = speaking;
    pauseBtn.disabled = !speaking;
    pauseBtn.textContent = paused ? 'Resume' : 'Pause';
    stopBtn.disabled = !speaking;
  }

  function endPlayback(message: string): void {
    playback = null;
    speaking = false;
    paused = false;
    syncButtons();
    if (status) status.textContent = message;
    renderHighlight(textEl.value, -1);
  }

  /**
   * Speak the chunk at the current index. Browsers cut long utterances off
   * and some engines stall on them, so each chunk is a separate utterance and
   * the next one starts from `onend`; pause/resume act on the live utterance
   * and stop cancels the queue.
   */
  function speakNext(): void {
    if (!playback) return;
    const current = playback;
    const chunk = current.chunks[current.index];
    if (!chunk) {
      endPlayback('Finished.');
      return;
    }
    const voice = findVoice(voices, voiceSelect.value);
    const config = buildUtteranceConfig(chunk.text, settings(), voice);
    const utterance = new SpeechSynthesisUtterance(chunk.text);
    if (voice) utterance.voice = voice;
    if (config.lang) utterance.lang = config.lang;
    utterance.rate = config.rate;
    utterance.pitch = config.pitch;
    utterance.volume = config.volume;
    const token = current.token;

    utterance.onstart = () => {
      if (!playback || playback.token !== token) return;
      speaking = true;
      paused = false;
      syncButtons();
      if (status) {
        status.textContent =
          current.chunks.length > 1
            ? `Speaking ${current.index + 1} of ${current.chunks.length}…`
            : 'Speaking…';
      }
      renderHighlight(textEl.value, sentenceIndexAt(current.spans, chunk.start));
    };
    utterance.onend = () => {
      if (!playback || playback.token !== token) return;
      current.index++;
      if (current.index < current.chunks.length) speakNext();
      else endPlayback('Finished.');
    };
    utterance.onerror = () => {
      if (!playback || playback.token !== token) return;
      endPlayback('Speech could not be started.');
      if (errorBox) {
        showError(errorBox, 'Speech synthesis failed.', 'Try a shorter text or a different voice.');
      }
    };
    synth.speak(utterance);
  }

  playBtn.addEventListener('click', () => {
    const text = textEl.value;
    if (!text.trim()) {
      if (status) status.textContent = 'Type some text to speak first.';
      if (errorBox) showError(errorBox, 'Enter some text to speak.', 'It cannot be blank.');
      return;
    }
    clearError(errorBox);
    session++;
    playback = null;
    synth.cancel();
    const config = buildUtteranceConfig(text, settings(), findVoice(voices, voiceSelect.value));
    const chunks = splitSpeechChunks(config.text);
    if (!chunks.length) return;
    playback = {
      chunks,
      spans: splitSentences(config.text),
      index: 0,
      token: session,
    };
    paused = false;
    speaking = true;
    syncButtons();
    renderResult();
    speakNext();
  });

  pauseBtn.addEventListener('click', () => {
    if (!speaking) return;
    if (paused) {
      synth.resume();
      paused = false;
      if (status) status.textContent = 'Speaking…';
    } else {
      synth.pause();
      paused = true;
      if (status) status.textContent = 'Paused.';
    }
    syncButtons();
  });

  stopBtn.addEventListener('click', () => {
    session++;
    playback = null;
    synth.cancel();
    speaking = false;
    paused = false;
    syncButtons();
    if (status) status.textContent = 'Stopped.';
    renderHighlight(textEl.value, -1);
  });

  const clearBtn = panel.querySelector<HTMLButtonElement>('[data-tts-clear]')!;
  clearBtn?.addEventListener('click', () => {
    textEl.value = '';
    if (status) status.textContent = '';
    clearError(errorBox);
  });

  const pasteBtn = panel.querySelector<HTMLButtonElement>('[data-tts-paste]')!;
  pasteBtn?.addEventListener('click', () => {
    void navigator.clipboard
      ?.readText()
      .then((clip) => {
        if (clip) textEl.value = clip;
        clearError(errorBox);
      })
      .catch(() => {
        if (errorBox)
          showError(errorBox, 'Could not read the clipboard.', 'Paste with Ctrl/Cmd+V instead.');
      });
  });

  panel.querySelectorAll<HTMLButtonElement>('[data-tts-example]').forEach((btn) => {
    btn.addEventListener('click', () => {
      try {
        const payload = JSON.parse(btn.dataset.ttsExamplePayload ?? '{}') as {
          input?: string;
          options?: Record<string, unknown>;
        };
        textEl.value = payload.input ?? '';
        clearError(errorBox);
        if (status) status.textContent = 'Ready — press Play.';
        textEl.focus();
      } catch {
        /* malformed example */
      }
    });
  });

  window.addEventListener('pagehide', () => {
    synth.cancel();
    synth.removeEventListener?.('voiceschanged', populateVoices);
  });

  syncButtons();
}
