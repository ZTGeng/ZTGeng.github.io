import '../../../shared/symbol-workbench.css';
import { createHistoryView } from '../../../shared/symbol-workbench.js';
import '../02-meaning-form/pq.css';
import { animateSymbolFusion } from '../../../shared/symbol-fusion.js';
import { INITIAL_TQ, TQ_TARGETS, applyTqRule, compositeRule, hyphenLabel, isTqState,
  parsePositiveInteger, tqAxiom, tqKey, tqLabel } from './tq-rules.js';

const root = document.getElementById('tq-workbench');
const get = id => document.getElementById(`tq-${id}`);
const row = get('string');
const input = get('x');
const generate = get('generate');
const lensButtons = [...document.querySelectorAll('[data-tq-lens]')];
const storageKey = 'geb-tq-session-v1';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let nodes = [{ value: INITIAL_TQ }];
let current = 0;
let lens = false;
let heldLens;
let mergeTimer;
let animationVersion = 0;

function tile(text, kind, inserted = false) {
  const element = document.createElement('span');
  element.className = `miu-token${inserted ? ' pq-inserted' : ''}`;
  if (kind === 'C' && lens) element.classList.add('tq-meaning');
  element.dataset.letter = kind;
  element.textContent = text;
  return element;
}

function renderTokens(element, value, expanded = false) {
  const fragment = document.createDocumentFragment();
  const [x, y, z] = value.counts;
  if (value.kind === 'C') {
    fragment.append(tile(lens ? '合数：' : 'C', 'C'), tile(lens ? String(x) : hyphenLabel(x), 'hyphens'));
  } else {
    [x, y, z].forEach((count, index) => {
      const amount = expanded && index === 0 ? y : 1n;
      const displayed = expanded && index !== 1 ? count - amount : count;
      const group = tile(lens ? String(displayed) : hyphenLabel(displayed), 'hyphens');
      group.dataset.slot = `group-${index}`;
      fragment.append(group);
      if (expanded && index !== 1) fragment.append(tile(hyphenLabel(amount), 'hyphens', true));
      if (index < 2) {
        const operator = tile(lens ? (index === 0 ? '=' : '×') : (index === 0 ? 'q' : 't'), index === 0 ? 'q' : 't');
        operator.dataset.slot = `operator-${index}`;
        fragment.append(operator);
      }
    });
  }
  element.replaceChildren(fragment);
  element.setAttribute('aria-label', tqLabel(value, lens));
}

const historyView = createHistoryView({
  list: get('history'), reset: get('reset'), tooltip: get('history-tooltip'),
  renderValue: (element, value) => renderTokens(element, value),
  onSelect: id => select(id, '已选中历史状态', true),
  onReset: () => {
    nodes = [{ value: INITIAL_TQ }];
    input.value = input.defaultValue;
    validateInput();
    select(0, '已清空推导历史并恢复起点', true);
  },
});

function cancelAnimation() {
  clearTimeout(mergeTimer);
  animationVersion++;
  for (const animation of row.getAnimations({ subtree: true })) animation.cancel();
  row.classList.remove('pq-merging');
}

function resetLens() {
  const held = heldLens;
  heldLens = undefined;
  lens = false;
  if (held?.pointerId !== undefined && held.button.hasPointerCapture(held.pointerId)) {
    held.button.releasePointerCapture(held.pointerId);
  }
}

function releaseLens(button, pointerId, key) {
  if (!heldLens || (button && heldLens.button !== button)
    || (pointerId !== undefined && heldLens.pointerId !== pointerId)
    || (key !== undefined && heldLens.key !== key)) return;
  resetLens();
  render();
}

function render(expanded = false) {
  const { value } = nodes[current];
  renderTokens(row, value, expanded);
  row.dataset.counts = tqKey(value);
  root.dataset.lens = lens ? 'meaning' : 'symbols';
  const length = value.kind === 'C' ? value.counts[0] + 1n : value.counts.reduce((sum, count) => sum + count, 2n);
  get('length').textContent = `${length} 字符`;
  get('apply').disabled = applyTqRule(value) === null;
  get('composite').disabled = compositeRule(value) === null;
  historyView.render(nodes, current);
  if (input.value !== input.defaultValue) get('reset').disabled = false;
  const known = new Set(nodes.map(node => tqKey(node.value)));
  for (const [index, number] of TQ_TARGETS.entries()) {
    const targetValue = { kind: 'C', counts: [number] };
    renderTokens(get(`target-${index}`), targetValue);
    const reached = known.has(tqKey(targetValue));
    const target = get(`target-${index}`).closest('.pq-target');
    target.classList.toggle('is-reached', reached);
    target.querySelector('.pq-target-state').textContent = reached ? '已生成' : '待尝试';
  }
  for (const button of lensButtons) button.setAttribute('aria-pressed', String(lens));
  get('axiom-formula').textContent = lens ? 'x = x × 1' : 'xqxt-';
  get('rule-formula').textContent = lens ? 'x = y × z → x + y = y × (z + 1)' : 'xqytz → xyqytz-';
  get('composite-formula').textContent = lens ? 'x = (y + 1) × (z + 1) → 合数：x' : 'xqy-tz- → Cx';
}

function save() {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({ states: nodes.map(node => ({ kind: node.value.kind, counts: node.value.counts.map(String) })), current }));
  } catch {
    // Keep the workbench usable if browser storage is unavailable or full.
  }
}

function restore() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    if (!Array.isArray(saved?.states) || !Number.isInteger(saved.current)) return;
    const restored = [];
    const ids = new Map();
    let selected;
    for (const [index, state] of saved.states.entries()) {
      if (!Array.isArray(state?.counts) || state.counts.length !== 3 || !state.counts.every(count => typeof count === 'string')) return;
      const value = { kind: state.kind, counts: state.counts.map(parsePositiveInteger) };
      if (!isTqState(value) || (index === 0 && tqKey(value) !== tqKey(INITIAL_TQ))) return;
      const key = tqKey(value);
      if (!ids.has(key)) {
        ids.set(key, restored.length);
        restored.push({ value });
      }
      if (index === saved.current) selected = ids.get(key);
    }
    if (selected === undefined) return;
    nodes = restored;
    current = selected;
  } catch {
    // Ignore invalid or older stored sessions.
  }
}

function select(id, announcement, focus = false, expanded = false) {
  cancelAnimation();
  resetLens();
  current = id;
  render(expanded);
  get('status').textContent = `${announcement}。当前字符串 ${tqLabel(nodes[id].value)}。`;
  save();
  if (focus) get('history').children[id].firstElementChild.focus({ preventScroll: true });
}

function remember(value, announcement, expanded = false) {
  let id = nodes.findIndex(node => tqKey(node.value) === tqKey(value));
  if (id < 0) {
    id = nodes.length;
    nodes.push({ value });
  }
  select(id, announcement, false, expanded);
}

function validateInput() {
  const invalid = parsePositiveInteger(input.value) === null;
  input.setAttribute('aria-invalid', String(invalid));
  generate.disabled = invalid;
  get('input-error').textContent = invalid ? '请输入大于或等于 1 的整数。' : '';
}

get('axiom').addEventListener('submit', event => {
  event.preventDefault();
  const value = tqAxiom(input.value);
  if (value) remember(value, '已由公理模式生成字符串');
});
input.addEventListener('input', () => {
  cancelAnimation();
  resetLens();
  validateInput();
  render();
});
get('apply').addEventListener('click', () => {
  const value = applyTqRule(nodes[current].value);
  if (!value) return;
  remember(value, '已应用乘法规则', !reducedMotion.matches);
  if (reducedMotion.matches) return;
  const version = animationVersion;
  animateSymbolFusion({
    row,
    renderResult: () => renderTokens(row, nodes[current].value),
    isCurrent: () => version === animationVersion,
    schedule: (callback, delay) => { mergeTimer = setTimeout(callback, delay); },
  });
});

get('composite').addEventListener('click', () => {
  const value = compositeRule(nodes[current].value);
  if (!value) return;
  remember(value, '已生成 C 定理');
  if (!reducedMotion.matches) row.animate([{ opacity: .35 }, { opacity: 1 }], { duration: 280 });
});

for (const button of lensButtons) {
  function beginHold(interaction) {
    cancelAnimation();
    historyView.hideTooltip();
    resetLens();
    heldLens = { button, ...interaction };
    lens = true;
    render();
  }
  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    button.focus({ preventScroll: true });
    beginHold({ pointerId: event.pointerId });
    button.setPointerCapture(event.pointerId);
  });
  for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(eventName, event => releaseLens(button, event.pointerId));
  }
  button.addEventListener('keydown', event => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (!event.repeat) beginHold({ key: event.key });
  });
  button.addEventListener('keyup', event => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    releaseLens(button, undefined, event.key);
  });
  button.addEventListener('blur', () => releaseLens(button));
  button.addEventListener('click', event => event.preventDefault());
  button.addEventListener('contextmenu', event => event.preventDefault());
}
window.addEventListener('blur', () => releaseLens());
window.addEventListener('keyup', event => releaseLens(undefined, undefined, event.key));
window.addEventListener('pointerup', event => releaseLens(undefined, event.pointerId));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelAnimation();
    resetLens();
    render();
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    historyView.hideTooltip();
    releaseLens();
  }
});
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) {
    cancelAnimation();
    render();
  }
});

restore();
validateInput();
render();

window.addEventListener('pagehide', () => {
  cancelAnimation();
  resetLens();
  render();
});
