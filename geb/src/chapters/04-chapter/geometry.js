// @ts-check
import { PLANE_POINT, PLANE_LINE_Y, DISK_POINT, DISK_REFERENCE, diskAutomorphism, diskGeodesic,
  diskPath, diskRelation, normalizeAngle, planeRelation, projectSphere, snapPlaneAngle,
  sphereCandidatePoint, sphereDragAngle, sphereIntersections } from './geometry-model.js';
/** @typedef {'euclidean' | 'elliptic' | 'hyperbolic'} GeometryMode */
/** @typedef {import('./geometry-model.js').Vec2} Vec2 */
/** @typedef {import('./geometry-model.js').Vec3} Vec3 */
/** @param {string} id */
const get = id => document.getElementById(`geometry-${id}`);
const canvas = /** @type {SVGSVGElement} */ (document.querySelector('svg#geometry-canvas'));
const slider = /** @type {HTMLInputElement} */ (get('angle'));
const tabs = [...document.querySelectorAll('button[data-geometry]')];
const angles = { euclidean: 20, elliptic: 35, hyperbolic: 0 };
/** @type {GeometryMode} */
let mode = 'euclidean';
/** @type {number | undefined} */
let pointer;
let lastResult = '';
const scale = 175, originX = 320, originY = 215;
/** @param {Vec2} point @returns {Vec2} */
const screen = point => [originX + scale * point[0], originY - scale * point[1]];

const descriptions = {
  euclidean: { system: '欧氏几何', point: '平面上的位置', line: '向两端无限延伸的欧氏直线', count: '恰好 1 条',
    note: '普通欧氏直线向两端无限延伸；交点可能在画布之外。接近平行方向时会自动吸附。' },
  elliptic: { system: '椭圆几何', point: '球面上一对对径点，视为同一个点', line: '球面大圆，对径点两两认同', count: '0 条',
    note: '球面是直观表示：严格的椭圆几何把一对对径点视为同一个点。图中的 P₁、P₂ 表示同一个 P；两大圆的两个对径交点也只算一个交点。虚线表示球面背面。椭圆几何还调整了点与直线的全局约定，并非只替换欧氏第五公设。' },
  hyperbolic: { system: '双曲几何', point: '庞加莱圆盘内部的位置', line: '与边界正交的圆弧，或经过圆心的直径', count: '无穷多条',
    note: '圆盘边界不属于双曲平面。边界上的空心端点只表示理想端点；仅在边界相遇的两条测地线，在双曲平面内并不相交。' },
};

/** All SVG geometry below is generated from the mathematical model.
 * @param {Vec2} point @param {string} label @param {string} [kind] */
function pointMarkup(point, label, kind = '') {
  const [x, y] = screen(point);
  return `<circle class="geometry-point ${kind}" cx="${x}" cy="${y}" r="6"/><text x="${x + 13}" y="${y - 12}">${label}</text>`;
}
/** @param {Vec2} point */
function intersectionMarkup(point) {
  const [x, y] = screen(point);
  return `<circle class="geometry-intersection" cx="${x}" cy="${y}" r="5"/>`;
}
/** @param {string} text @param {boolean} disjoint */
function setResult(text, disjoint) {
  // Only announce meaningful relation changes, not every pointer move.
  if (text !== lastResult) { get('result').textContent = text; lastResult = text; }
  get('result').classList.toggle('is-disjoint', disjoint);
  get('workbench').dataset.intersects = String(!disjoint);
}

function drawPlane() {
  const angle = angles.euclidean * Math.PI / 180;
  const relation = planeRelation(angles.euclidean);
  const [px, py] = PLANE_POINT;
  const ends = [[px - 4 * Math.cos(angle), py - 4 * Math.sin(angle)], [px + 4 * Math.cos(angle), py + 4 * Math.sin(angle)]];
  let grid = '';
  for (let i = -4; i <= 4; i++) {
    const x = originX + i * 70, y = originY + i * 70;
    grid += `<path d="M${x},0V430M0,${y}H640"/>`;
  }
  const start = screen(/** @type {Vec2} */ (ends[0])), end = screen(/** @type {Vec2} */ (ends[1]));
  const referenceY = screen([0, PLANE_LINE_Y])[1];
  const intersection = relation.intersection;
  const visible = intersection && Math.abs(intersection[0]) < 1.7;
  setResult(relation.intersects ? `相交${visible ? '' : '（交点在画布外）'}` : '不相交 · 已平行', !relation.intersects);
  return `<g class="geometry-grid">${grid}</g><path class="geometry-reference" d="M0,${referenceY}H640"/>
    <path class="geometry-candidate${relation.intersects ? '' : ' is-parallel'}" d="M${start.join(',')}L${end.join(',')}"/>
    <text class="geometry-reference-label" x="570" y="${referenceY - 14}">L</text>${pointMarkup(PLANE_POINT, 'P')}
    ${visible ? intersectionMarkup(intersection) : ''}`;
}

/** @param {(parameter: number) => Vec3} sample */
function greatCirclePaths(sample) {
  let front = '', back = '', previous;
  const steps = 240;
  // Include horizon crossings analytically by interpolating each short chord's
  // depth, then renormalizing onto the great circle. No hidden full segments.
  for (let index = 0; index <= steps; index++) {
    const world = sample(index * Math.PI * 2 / steps);
    const projected = projectSphere(world);
    const next = screen([projected.x, projected.y]);
    if (previous) {
      const before = previous.projected;
      if ((before.depth >= 0) !== (projected.depth >= 0)) {
        const t = before.depth / (before.depth - projected.depth);
        const w = previous.world.map((value, axis) => value + t * (world[axis] - value));
        const length = Math.hypot(...w);
        const horizon = projectSphere(/** @type {Vec3} */ (w.map(value => value / length)));
        const middle = screen([horizon.x, horizon.y]);
        const segmentA = `L${middle.join(',')}`;
        const segmentB = `M${middle.join(',')}L${next.join(',')}`;
        if (before.depth >= 0) { front += segmentA; back += segmentB; }
        else { back += segmentA; front += segmentB; }
      } else if (projected.depth >= 0) front += `L${next.join(',')}`;
      else back += `L${next.join(',')}`;
    } else if (projected.depth >= 0) front = `M${next.join(',')}`;
    else back = `M${next.join(',')}`;
    previous = { world, projected, screen: next };
  }
  return { front, back };
}

function drawSphere() {
  const reference = greatCirclePaths(t => [Math.cos(t), Math.sin(t), 0]);
  const candidate = greatCirclePaths(t => sphereCandidatePoint(angles.elliptic, t));
  const p = projectSphere([0, 0, 1]), opposite = projectSphere([0, 0, -1]);
  const intersections = sphereIntersections(angles.elliptic).map(projectSphere);
  setResult('总会相交 · 两个对径交点视为一个', false);
  return `<defs><radialGradient id="geometry-sphere-shade" cx="35%" cy="25%" r="75%"><stop stop-color="#343d47"/><stop offset="1" stop-color="#1d242b"/></radialGradient></defs>
    <circle class="geometry-sphere" cx="${originX}" cy="${originY}" r="${scale}" fill="url(#geometry-sphere-shade)"/>
    <path class="geometry-reference geometry-back" d="${reference.back}"/><path class="geometry-candidate geometry-back" d="${candidate.back}"/>
    <path class="geometry-reference" d="${reference.front}"/><path class="geometry-candidate" d="${candidate.front}"/>
    ${intersections.map(point => intersectionMarkup([point.x, point.y])).join('')}
    ${pointMarkup([p.x, p.y], 'P₁')}${pointMarkup([opposite.x, opposite.y], 'P₂', 'geometry-antipode')}
    <text class="geometry-reference-label" x="${originX + scale - 20}" y="${originY - 18}">L</text>`;
}

function drawDisk() {
  const line = diskGeodesic(DISK_POINT, angles.hyperbolic);
  const relation = diskRelation(DISK_REFERENCE, line);
  setResult(relation.intersects ? '在圆盘内部相交' : relation.kind === 'asymptotic' ? '不相交 · 仅共用理想端点' : '不相交 · 无共同理想端点', !relation.intersects);
  const markers = line.endpoints.map(([x, y]) => `<circle class="geometry-ideal" cx="${x}" cy="${y}" r="0.022"/>`).join('');
  const handle = diskAutomorphism(DISK_POINT, [0.45 * Math.cos(angles.hyperbolic * Math.PI / 180), 0.45 * Math.sin(angles.hyperbolic * Math.PI / 180)]);
  return `<circle class="geometry-disk" cx="${originX}" cy="${originY}" r="${scale}"/>
    <g transform="translate(${originX},${originY}) scale(${scale},${-scale})"><path class="geometry-reference" d="${diskPath(DISK_REFERENCE)}"/>
    <path class="geometry-candidate${relation.intersects ? '' : ' is-parallel'}" d="${diskPath(line)}"/>${markers}</g>
    ${pointMarkup(DISK_POINT, 'P')}${pointMarkup(handle, '', 'geometry-handle')}
    ${relation.intersection ? intersectionMarkup(relation.intersection) : ''}
    <text class="geometry-reference-label" x="${originX + scale - 35}" y="${originY - 14}">L</text>`;
}

function render() {
  const description = descriptions[mode];
  for (const field of ['system', 'point', 'line', 'count']) get(field).textContent = description[field];
  get('model-note').textContent = description.note;
  get('workbench').dataset.mode = mode;
  slider.value = String(angles[mode]);
  const angleText = `${Math.round(angles[mode] * 10) / 10}°`;
  get('angle-value').textContent = angleText; slider.setAttribute('aria-valuetext', angleText);
  canvas.innerHTML = `<title>${description.system}：参考直线 L 与过 P 的候选直线</title>${mode === 'euclidean' ? drawPlane() : mode === 'elliptic' ? drawSphere() : drawDisk()}`;
}
/** @param {number} degrees */
function setAngle(degrees) {
  angles[mode] = mode === 'euclidean' ? snapPlaneAngle(degrees) : Math.max(-90, Math.min(90, degrees));
  render();
}
function stopDrag() {
  const previous = pointer; pointer = undefined;
  if (previous !== undefined && canvas.hasPointerCapture(previous)) canvas.releasePointerCapture(previous);
}
/** @param {number} index */
function selectMode(index) {
  stopDrag(); mode = /** @type {GeometryMode} */ (/** @type {HTMLElement} */ (tabs[index]).dataset.geometry);
  tabs.forEach((tab, i) => { tab.setAttribute('aria-selected', String(i === index)); /** @type {HTMLButtonElement} */ (tab).tabIndex = i === index ? 0 : -1; });
  get('canvas-panel').setAttribute('aria-labelledby', tabs[index].id); render();
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectMode(index));
  tab.addEventListener('keydown', (/** @type {KeyboardEvent} */ event) => {
    const next = event.key === 'ArrowRight' ? (index + 1) % 3 : event.key === 'ArrowLeft' ? (index + 2) % 3
      : event.key === 'Home' ? 0 : event.key === 'End' ? 2 : undefined;
    if (next === undefined) return;
    event.preventDefault(); selectMode(next); /** @type {HTMLElement} */ (tabs[next]).focus();
  });
});
slider.addEventListener('input', () => {
  let next = Number(slider.value);
  if (mode === 'euclidean' && angles.euclidean === 0 && next !== 0 && Math.abs(next) <= 2) next = Math.sign(next) * 3;
  setAngle(next);
});
get('reset').addEventListener('click', () => { stopDrag(); setAngle({ euclidean: 20, elliptic: 35, hyperbolic: 0 }[mode]); });

/** Convert the actual SVG screen transform, including letterboxing and resize.
 * @param {PointerEvent} event @returns {Vec2 | null} */
function localPointer(event) {
  const matrix = canvas.getScreenCTM();
  if (!matrix) return null;
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  return [(point.x - originX) / scale, (originY - point.y) / scale];
}
/** @param {Vec2} position */
function drag(position) {
  if (mode === 'elliptic') {
    const p = projectSphere([0, 0, 1]);
    setAngle(sphereDragAngle([position[0] - p.x, position[1] - p.y]));
  } else if (mode === 'hyperbolic') {
    // The preimage under the disk automorphism lies on a diameter with the
    // desired tangent direction at P. A Euclidean chord angle would be wrong.
    const w = diskAutomorphism([-DISK_POINT[0], -DISK_POINT[1]], position);
    setAngle(normalizeAngle(Math.atan2(w[1], w[0]) * 180 / Math.PI));
  } else setAngle(normalizeAngle(Math.atan2(position[1] - PLANE_POINT[1], position[0] - PLANE_POINT[0]) * 180 / Math.PI));
}
canvas.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  const position = localPointer(event); if (!position) return;
  const p = mode === 'euclidean' ? PLANE_POINT : mode === 'hyperbolic' ? DISK_POINT : /** @type {Vec2} */ ([0, projectSphere([0, 0, 1]).y]);
  if (Math.hypot(position[0] - p[0], position[1] - p[1]) < 0.07) return;
  if (mode === 'hyperbolic' && Math.hypot(...position) >= 1) return;
  event.preventDefault(); canvas.focus({ preventScroll: true }); pointer = event.pointerId; canvas.setPointerCapture(pointer); drag(position);
});
canvas.addEventListener('pointermove', event => {
  if (pointer !== event.pointerId) return;
  const position = localPointer(event); if (!position) return;
  if (mode === 'hyperbolic' && Math.hypot(...position) >= 1) return;
  drag(position);
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(name, stopDrag);
canvas.addEventListener('keydown', event => {
  const increment = event.shiftKey ? 10 : 1;
  let next = event.key === 'Home' ? 0 : event.key === 'End' ? 90
    : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? angles[mode] - increment
      : event.key === 'ArrowRight' || event.key === 'ArrowUp' ? angles[mode] + increment : undefined;
  if (next === undefined) return;
  event.preventDefault();
  // Keyboard users can leave the magnetic parallel region in a single step.
  if (mode === 'euclidean' && angles.euclidean === 0 && next !== 0 && Math.abs(next) <= 2) next = Math.sign(next) * 3;
  setAngle(Math.max(-90, Math.min(90, next)));
});
window.addEventListener('blur', stopDrag);
window.addEventListener('pagehide', stopDrag);
document.addEventListener('visibilitychange', () => { if (document.hidden) stopDrag(); });
render();
