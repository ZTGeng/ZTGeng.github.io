import { hyphenLabel, parsePositiveInteger } from '../02-meaning-form/pq-rules.js';

export { hyphenLabel, parsePositiveInteger };
export const INITIAL_TQ = Object.freeze({ kind: 'tq', counts: Object.freeze([2n, 2n, 1n]) });
export const TQ_TARGETS = Object.freeze([6n, 12n, 21n]);

export function tqAxiom(input) {
  const x = parsePositiveInteger(input);
  return x === null ? null : { kind: 'tq', counts: [x, x, 1n] };
}

// C states keep the multiplication witness so restored sessions need no factor search.
export function isTqState(value) {
  if (!value || !['tq', 'C'].includes(value.kind) || !Array.isArray(value.counts)
    || value.counts.length !== 3 || !value.counts.every(n => typeof n === 'bigint' && n > 0n)) return false;
  const [x, y, z] = value.counts;
  return x === y * z && (value.kind === 'tq' || (y > 1n && z > 1n));
}

export function applyTqRule(value) {
  if (!isTqState(value) || value.kind !== 'tq') return null;
  const [x, y, z] = value.counts;
  return { kind: 'tq', counts: [x + y, y, z + 1n] };
}

export function compositeRule(value) {
  if (!isTqState(value) || value.kind !== 'tq' || value.counts[1] <= 1n || value.counts[2] <= 1n) return null;
  return { kind: 'C', counts: [...value.counts] };
}

export function tqKey(value) {
  return value.kind === 'C' ? `C:${value.counts[0]}` : `tq:${value.counts.join(',')}`;
}

export function tqLabel(value, meaning = false) {
  const [x, y, z] = value.counts;
  if (value.kind === 'C') return meaning ? `合数：${x}` : `C ${hyphenLabel(x)}`;
  return meaning ? `${x} = ${y} × ${z}` : `${hyphenLabel(x)} q ${hyphenLabel(y)} t ${hyphenLabel(z)}`;
}
