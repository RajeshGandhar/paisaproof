// Calls the executable compiled from the proved Lean definitions. There is no price arithmetic in this package.
import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Order, Quote, RefundRequest } from './types.ts';
import { decode, encode } from './wire.ts';
export type * from './types.ts';

export function enginePath(): string {
  const set = process.env['PAISAPROOF_ENGINE'];
  const path = set ?? fileURLToPath(new URL(
    `../../../lean/.lake/build/bin/engine${process.platform === 'win32' ? '.exe' : ''}`, import.meta.url));
  if (!existsSync(path)) throw new Error(`engine not found at ${path}: run "lake build" in lean/, or set PAISAPROOF_ENGINE`);
  return path;
}

interface Waiting { ok(line: string): void; bad(e: Error): void }

/** A running engine. Calls made in the same tick travel together. Call `close()` when done. */
export class Engine {
  #child: ChildProcessWithoutNullStreams;
  #waiting: Waiting[] = [];
  #next = 0;
  #rest = '';
  #batch = '';
  #dead: Error | undefined;

  constructor(path: string = enginePath()) {
    this.#child = spawn(path, ['serve']);
    this.#child.stdout.setEncoding('latin1').on('data', (s: string) => this.#read(s));
    this.#child.stdin.on('error', () => {});   // the exit handler reports it
    this.#child.on('error', e => this.#fail(e));
    this.#child.on('exit', code => this.#fail(new Error(`the engine stopped (exit code ${code})`)));
  }

  /** Prices an order and runs the refund requests against it, in the order given. */
  async quote(order: Order, refunds: readonly RefundRequest[] = []): Promise<Quote> {
    const line = encode(order, refunds);
    if (this.#dead) throw this.#dead;
    const answer = await new Promise<string>((ok, bad) => {
      this.#waiting.push({ ok, bad });
      if (this.#batch === '') setImmediate(() => { this.#child.stdin.write(this.#batch + '\n'); this.#batch = ''; });
      this.#batch += line + '\n';
    });
    return decode(answer);
  }

  close(): void {
    this.#fail(new Error('the engine was closed'));
    this.#child.stdin.end();
  }

  #read(s: string): void {
    const lines = (this.#rest + s).split('\n');
    this.#rest = lines.pop() ?? '';
    for (const l of lines) this.#waiting[this.#next++]?.ok(l);
    if (this.#next === this.#waiting.length) { this.#waiting = []; this.#next = 0; }
  }

  #fail(e: Error): void {
    this.#dead ??= e;
    for (const w of this.#waiting.slice(this.#next)) w.bad(this.#dead);
    this.#waiting = []; this.#next = 0;
  }
}
