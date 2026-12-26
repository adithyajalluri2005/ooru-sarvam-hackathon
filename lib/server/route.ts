// What every route shares: who may call it, how much they may send, and plain words when it fails.
import { inputLimits } from '../settings.ts';
import { isAllowed } from './limits.ts';

/** The request itself is wrong. The message is safe to show. */
export class BadRequest extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const reply = (status: number, error: string) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

function isFromOurPage(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin) return request.headers.get('sec-fetch-site') !== 'cross-site';
  return URL.canParse(origin) && new URL(origin).host === request.headers.get('host');
}

/** True only when the app runs on this laptop and is opened from it. */
export const isOwnLaptop = (host: string | null) => /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host ?? '');

const visitorOf = (request: Request) => request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';

export const post = (work: (request: Request) => Promise<Response>) => async (request: Request) => {
  if (!isFromOurPage(request)) return reply(403, 'This only works from the DesiLingo page.');
  if (!isAllowed(visitorOf(request))) return reply(429, 'Too many requests just now. Wait a minute, then try again.');
  const path = new URL(request.url).pathname;
  try {
    return await work(request);
  } catch (error) {
    if (error instanceof BadRequest) return reply(error.status, error.message);
    console.error(`${path} failed: ${error instanceof Error ? `${error.name}: ${error.message}` : 'unknown'}`);
    return reply(502, 'That did not work. Try again.');
  }
};

/** Reads the body, and stops as soon as it is too big. */
export async function readBytes(request: Request, most: number): Promise<Uint8Array<ArrayBuffer>> {
  if (Number(request.headers.get('content-length') ?? 0) > most) throw new BadRequest('That is too big.', 413);
  if (!request.body) throw new BadRequest('Nothing was sent.');
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) {
      await reader.cancel();
      throw new BadRequest('That is too big.', 413);
    }
    parts.push(value);
  }
  if (!size) throw new BadRequest('Nothing was sent.');
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const bytes = await readBytes(request, inputLimits.jsonBytes);
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  throw new BadRequest('That is not in the right shape.');
}

export function readText(value: unknown, name: string, longest: number): string {
  if (typeof value !== 'string' || !value.trim()) throw new BadRequest(`${name} is missing.`);
  if (value.length > longest) throw new BadRequest(`${name} is too long.`);
  return value.trim();
}

export function readTexts(value: unknown, name: string, most: number, longest: number): string[] {
  if (!Array.isArray(value) || value.length > most) throw new BadRequest(`${name} is not in the right shape.`);
  return value.map((item) => readText(item, name, longest));
}
