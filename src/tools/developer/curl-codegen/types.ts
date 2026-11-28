export interface Header {
  name: string;
  value: string;
}

export interface FormField {
  name: string;
  /** A literal value, present when the field is not a file upload. */
  value?: string;
  /** The local path from `@path`, present for file uploads. */
  file?: string;
  filename?: string;
  contentType?: string;
}

export type Body =
  | { kind: 'none' }
  | { kind: 'text'; content: string }
  | { kind: 'multipart'; fields: FormField[] }
  | { kind: 'binary'; file: string };

export interface Request {
  method: string;
  url: string;
  headers: Header[];
  body: Body;
  followRedirects: boolean;
  insecure: boolean;
  proxy?: string;
  timeoutMs?: number;
}
