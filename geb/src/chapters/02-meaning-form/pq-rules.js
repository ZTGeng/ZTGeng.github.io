// Counts stay exact without allocating the expanded string of hyphens.
export const INITIAL_PQ = Object.freeze([2n, 1n, 1n]);
export const PQ_TARGETS = Object.freeze([[10n, 5n, 5n], [7n, 3n, 4n], [12n, 4n, 8n]]);

export function parsePositiveInteger(value) {
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) return null;
  const number = BigInt(text);
  return number > 0n ? number : null;
}

export function pqAxiom(value) {
  const x = parsePositiveInteger(value);
  return x === null ? null : [x + 1n, x, 1n];
}

export function isPqTheorem(value) {
  return Array.isArray(value) && value.length === 3
    && value.every(count => typeof count === 'bigint' && count > 0n)
    && value[0] === value[1] + value[2];
}

export function applyPqRule(value) {
  if (!isPqTheorem(value)) return null;
  return [value[0] + 1n, value[1], value[2] + 1n];
}

export function pqKey(value) {
  return value.join(',');
}

export function hyphenLabel(count) {
  return count <= 3n ? '-'.repeat(Number(count)) : `-${count}-`;
}

export function pqLabel(value, lens = 'symbols') {
  const [a, b, c] = value;
  if (lens === 'addition') return `${a} = ${b} + ${c}`;
  if (lens === 'subtraction') return `${a} − ${b} = ${c}`;
  return `${hyphenLabel(a)} q ${hyphenLabel(b)} p ${hyphenLabel(c)}`;
}
