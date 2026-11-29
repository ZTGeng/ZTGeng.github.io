import '../../../shared/symbol-workbench.css';
import { createHistoryView } from '../../../shared/symbol-workbench.js';
import './pq.css';
import { INITIAL_PQ, PQ_TARGETS, applyPqRule, hyphenLabel, isPqTheorem,
  parsePositiveInteger, pqAxiom, pqKey, pqLabel } from './pq-rules.js';

const root = document.getElementById('pq-workbench');
const get = id => document.getElementById(`pq-${id}`);
const row = get('string');
const input = get('x');
const generate = get('generate');
const lensButtons = [...document.querySelectorAll('[data-pq-lens]')];
const storageKey = 'geb-pq-session-v1';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let nodes = [{ value: INITIAL_PQ }];
let current = 0;
let lens = 'symbols';
let heldLens;
let mergeTimer;
let animationVersion = 0;
const insertionPause = 800;
const fusionDuration = 420;

function tile(text, kind, inserted = false) {
  const element = document.createElement('span');
  element.className = `miu-token${inserted ? ' pq-inserted' : ''}`;
  element.dataset.letter = kind;
  element.textContent = text;
  return element;
}

function renderTokens(element, value, expanded = false) {
  const symbols = lens === 'symbols';
  const fragment = document.createDocumentFragment();
  const operators = lens === 'addition' ? ['=', '+'] : lens === 'subtraction' ? ['-', '='] : ['q', 'p'];
  value.forEach((count, index) => {
    const displayed = expanded && (index === 0 || index === 2) ? count - 1n : count;
    const group = tile(symbols ? hyphenLabel(displayed) : String(displayed), 'hyphens');
    group.dataset.slot = `group-${index}`;
    fragment.append(group);
    if (expanded && (index === 0 || index === 2)) fragment.append(tile('-', 'hyphens', true));
    if (index < 2) {
      const operator = tile(operators[index], index === 0 ? 'q' : 'p');
      operator.dataset.slot = `operator-${index}`;
      fragment.append(operator);
    }
  });
  element.replaceChildren(fragment);
  element.setAttribute('aria-label', pqLabel(value, lens));
}

const historyView = createHistoryView({
  list: get('history'), reset: get('reset'), tooltip: get('history-tooltip'),
  renderValue: (element, value) => renderTokens(element, value),
  onSelect: id => select(id, '已选中历史状态', true),
  onReset: () => {
    nodes = [{ value: INITIAL_PQ }];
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
  lens = 'symbols';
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
  renderTokens(get('lens-preview'), value);
  row.dataset.counts = pqKey(value);
  root.dataset.lens = lens;
  get('length').textContent = `${value.reduce((sum, count) => sum + count, 2n)} 字符`;
  historyView.render(nodes, current);
  if (input.value !== input.defaultValue) get('reset').disabled = false;
  const known = new Set(nodes.map(node => pqKey(node.value)));
  for (const [index, value] of PQ_TARGETS.entries()) {
    renderTokens(get(`target-${index}`), value);
    const reached = known.has(pqKey(value));
    const target = get(`target-${index}`).closest('.pq-target');
    target.classList.toggle('is-reached', reached);
    target.querySelector('.pq-target-state').textContent = reached ? '已生成' : '待尝试';
  }
  for (const button of lensButtons) button.setAttribute('aria-pressed', String(button.dataset.pqLens === lens));
  get('axiom-formula').textContent = lens === 'addition' ? '(x + 1) = x + 1'
    : lens === 'subtraction' ? '(x + 1) − x = 1' : 'x-qxp-';
  get('rule-formula').textContent = lens === 'addition' ? 'x = y + z → (x + 1) = y + (z + 1)'
    : lens === 'subtraction' ? 'x − y = z → (x + 1) − y = (z + 1)' : 'xqypz → x-qypz-';
  get('axiom-note').textContent = lens === 'symbols'
    ? 'x 是描述模式的占位符，代表至少一条横线，两处 x 必须相同。'
    : '透镜显示时，x 表示原来那组横线的数量；公理本身没有改变。';
  get('rule-note').textContent = lens === 'symbols'
    ? '对已得到的定理应用下列规则。x、y、z 分别是不同的占位符。'
    : '透镜显示时，x、y、z 表示三组横线各自的数量；生成规则本身没有改变。';
  get('lens-status').textContent = lens === 'addition' ? '按住时显示加法关系，松开后恢复符号。'
    : lens === 'subtraction' ? '按住时显示减法关系，松开后恢复符号。' : '';
}

function save() {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({ states: nodes.map(node => node.value.map(String)), current }));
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
      if (!Array.isArray(state) || state.length !== 3 || !state.every(count => typeof count === 'string')) return;
      const value = state.map(parsePositiveInteger);
      if (!isPqTheorem(value) || (index === 0 && pqKey(value) !== pqKey(INITIAL_PQ))) return;
      const key = pqKey(value);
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
  get('status').textContent = `${announcement}。当前字符串 ${pqLabel(nodes[id].value)}。`;
  save();
  if (focus) get('history').children[id].firstElementChild.focus({ preventScroll: true });
}

function remember(value, announcement, expanded = false) {
  let id = nodes.findIndex(node => pqKey(node.value) === pqKey(value));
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
  const value = pqAxiom(input.value);
  if (value) remember(value, '已由公理模式生成字符串');
});
input.addEventListener('input', () => {
  cancelAnimation();
  resetLens();
  validateInput();
  render();
});
get('apply').addEventListener('click', () => {
  const value = applyPqRule(nodes[current].value);
  if (!value) return;
  remember(value, '已应用规则', !reducedMotion.matches);
  if (reducedMotion.matches) return;
  const version = animationVersion;
  mergeTimer = setTimeout(() => {
    if (version !== animationVersion) return;
    for (const inserted of row.querySelectorAll('.pq-inserted')) {
      const target = inserted.previousElementSibling;
      const from = inserted.getBoundingClientRect();
      const to = target.getBoundingClientRect();
      target.classList.add('pq-merge-target');
      inserted.animate([
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
        { transform: `translate(${to.x + to.width / 2 - from.x - from.width / 2}px, ${to.y + to.height / 2 - from.y - from.height / 2}px) scale(.6)`, opacity: 0 },
      ], { duration: fusionDuration, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' });
    }
    mergeTimer = setTimeout(() => {
      if (version !== animationVersion) return;
      const positions = new Map([...row.querySelectorAll('[data-slot]')]
        .map(element => [element.dataset.slot, element.getBoundingClientRect()]));
      renderTokens(row, nodes[current].value);
      row.classList.add('pq-merging');
      for (const element of row.querySelectorAll('[data-slot]')) {
        const before = positions.get(element.dataset.slot);
        const after = element.getBoundingClientRect();
        element.animate([
          { transform: `translate(${before.x - after.x}px, ${before.y - after.y}px)` },
          { transform: 'translate(0, 0)' },
        ], { duration: 280, easing: 'ease-out' });
      }
      mergeTimer = setTimeout(() => row.classList.remove('pq-merging'), 440);
    }, fusionDuration);
  }, insertionPause);
});

for (const button of lensButtons) {
  function beginHold(interaction) {
    cancelAnimation();
    historyView.hideTooltip();
    resetLens();
    heldLens = { button, ...interaction };
    lens = button.dataset.pqLens;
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
