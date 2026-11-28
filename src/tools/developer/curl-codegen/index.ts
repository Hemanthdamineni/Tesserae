import type { Request } from './types';
import { genAxios } from './axios';
import { genCsharp } from './csharp';
import { genFetch } from './fetch';
import { genGo } from './go';
import { genHttp } from './http';
import { genJava } from './java';
import { genNode } from './node';
import { genPhp } from './php';
import { genPowerShell } from './powershell';
import { genPython } from './python';
import { genRuby } from './ruby';
import { genRust } from './rust';

/** One renderer per output format. */
export const GENERATORS: Record<string, (request: Request) => string> = {
  fetch: genFetch,
  axios: genAxios,
  node: genNode,
  python: genPython,
  go: genGo,
  php: genPhp,
  ruby: genRuby,
  java: genJava,
  csharp: genCsharp,
  rust: genRust,
  powershell: genPowerShell,
  http: genHttp,
};

/** The syntax-highlighting language for each output format. */
export const LANGUAGES: Record<string, string> = {
  fetch: 'javascript',
  axios: 'javascript',
  node: 'javascript',
  python: 'python',
  go: 'go',
  php: 'php',
  ruby: 'ruby',
  java: 'java',
  csharp: 'csharp',
  rust: 'rust',
  powershell: 'powershell',
  http: 'http',
};
