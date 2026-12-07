import { LINES } from './lines/fairy.mjs';
export { LINES };
import { LINES_EXTRA } from './lines/fairy-status.mjs';
export { LINES_EXTRA };
import { LINES_PAIMON } from './lines/paimon.mjs';
export { LINES_PAIMON };

export function linesFor(body) {
  return body === 'paimon' ? LINES_PAIMON : Object.assign({}, LINES, LINES_EXTRA);
}

export function pickLine(category, fallback) {
  const pool = LINES[category];
  if (!Array.isArray(pool) || pool.length === 0) return fallback || '……';
  return pool[Math.floor(Math.random() * pool.length)];
}
