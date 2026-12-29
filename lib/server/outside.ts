// What every AI provider shares.
export type Provider = 'sarvam' | 'gemini';

/** Something went wrong at an outside service. The message never holds a key or what anyone said. */
export class OutsideError extends Error {
  provider: Provider;
  status: number | null;
  constructor(provider: Provider, message: string, status: number | null = null) {
    super(`${provider}: ${message}`);
    this.name = 'OutsideError';
    this.provider = provider;
    this.status = status;
  }
}

/** One question for an AI: a prompt, and the shape the JSON answer must have. */
export type Ask = { name: string; system: string; user: string; shape: object; temperature: number; timeoutMs?: number };
