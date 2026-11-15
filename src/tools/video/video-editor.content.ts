export const content = {
  faq: [
    {
      q: 'How does 9:16 vertical reframing work?',
      a: 'The tool adapts landscape clips to fit vertical 9:16 mobile displays by scaling the main video to center canvas and applying an aesthetically blurred background of the footage.',
    },
    {
      q: 'Does changing speed alter audio pitch?',
      a: 'When adjusting video speed, audio timestamps are resampled with pitch preservation so speech remains natural and intelligible.',
    },
    {
      q: 'Are edited video files uploaded to any server?',
      a: 'Never. All frame rendering, canvas blurs, geometric rotations, and hardware encoding happen 100% on-device in your web browser.',
    },
  ],
  article: [
    {
      heading: 'Client-Side Video Transformation',
      body: 'Editing video in the browser eliminates tedious upload delays and protects confidential footage. Modern WebCodecs APIs combined with hardware-accelerated OffscreenCanvas enable real-time geometric operations, including aspect ratio reframing, 90-degree rotations, mirror flipping, and canvas letterboxing directly on your local GPU without third-party cloud dependencies.',
    },
    {
      heading: 'Social Media Aspect Ratio Reframing',
      body: 'Content creators frequently need to repurpose landscape footage into vertical reels, stories, or square feeds. Tesserae provides built-in aspect ratio presets for 9:16 TikTok and Instagram Reels, 1:1 square posts, and 4:5 portrait feeds, keeping the primary subject centered with elegant background padding and seamless framing.',
    },
    {
      heading: 'Speed Adjustment and Audio Muting',
      body: 'Whether creating high-energy timelapses at up to 4.0x speed, dramatic slow-motion replays at 0.25x speed, or stripping noisy background audio with one-click muting, the editor processes video streams without quality degradation or loss of frame sync across major video containers.',
    },
    {
      heading: 'Private and Offline Video Processing',
      body: 'Because every frame transformation, canvas filter, and container muxing operation executes inside your local browser sandbox, your personal recordings and professional media assets remain strictly private. The application requires zero backend processing and continues functioning even without an active internet connection.',
    },
  ],
};
