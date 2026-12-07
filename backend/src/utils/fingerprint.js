import { sha256 } from './hash.js';

// Order matters: specific patterns first, generic numbers last.
const PATTERNS = [
  [/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<UUID>'],
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, '<EMAIL>'],
  [/\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/g, '<TS>'],
  [/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, '<IP>'],
  [/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, '<TIME>'],
  [/0x[0-9a-f]+/gi, '<HEX>'],
  [/\b\d+\b/g, '<NUM>'],
];

export function normalizeMessage(message) {
  return PATTERNS.reduce((m, [re, rep]) => m.replace(re, rep), String(message)).trim();
}

/** First stack frame that belongs to the app (skips node_modules and node internals). */
export function topAppFrame(stack) {
  const lines = String(stack).split('\n').map((l) => l.trim()).filter((l) => l.startsWith('at '));
  for (const l of lines) {
    if (l.includes('node_modules') || l.includes('node:internal') || l.includes('(internal')) continue;
    const m = l.match(/^at (?:(.+?) \()?(.+?):(\d+):\d+\)?$/);
    if (m) return `${m[1] || 'anonymous'}@${m[2].split(/[\\/]/).pop()}:${m[3]}`;
  }
  return 'no-frame';
}

export function fingerprint(message, stack) {
  return sha256(`${normalizeMessage(message)}|${topAppFrame(stack)}`);
}
