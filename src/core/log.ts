// Tiny in-memory ring buffer so the on-screen log panel (and "Share log") can
// show exactly what the resolver did, with no native logging dependency.

type Listener = (lines: string[]) => void;

const MAX_LINES = 300;
let lines: string[] = [];
const listeners = new Set<Listener>();

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function log(message: string): void {
  const d = new Date();
  const stamp = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  lines = [...lines.slice(-(MAX_LINES - 1)), `${stamp} ${message}`];
  listeners.forEach((l) => l(lines));
}

export function getLog(): string[] {
  return lines;
}

export function clearLog(): void {
  lines = [];
  listeners.forEach((l) => l(lines));
}

export function subscribeLog(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
