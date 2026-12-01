// @ts-check
/** @typedef {[number, number]} Vec2 */
/** @typedef {[number, number, number]} Vec3 */
/** @typedef {{kind: 'diameter' | 'circle', point: Vec2, tangent: Vec2, endpoints: [Vec2, Vec2], center?: Vec2, radius?: number}} Geodesic */
export const EPSILON = 1e-10;
/** @type {Vec2} */
export const PLANE_POINT = [-0.22, 0.42];
export const PLANE_LINE_Y = -0.42;
/** @type {Vec2} */
export const DISK_POINT = [0, 0.42];
const VIEW_TILT = 55 * Math.PI / 180;
/** @param {Vec2} a @param {Vec2} b */
export const cross2 = (a, b) => a[0] * b[1] - a[1] * b[0];
/** @param {Vec2} a @param {Vec2} b @returns {Vec2} */
const subtract = (a, b) => [a[0] - b[0], a[1] - b[1]];
/** @param {number} degrees */
export function normalizeAngle(degrees) { return ((degrees + 90) % 180 + 180) % 180 - 90; }
/** @param {number} degrees */
export function snapPlaneAngle(degrees) { const angle = normalizeAngle(degrees); return Math.abs(angle) <= 2 ? 0 : angle; }

/** The intersection is on the complete infinite line, even outside the viewport.
 * @param {number} degrees */
export function planeRelation(degrees) {
  const radians = degrees * Math.PI / 180;
  if (Math.abs(Math.sin(radians)) < 1e-14) return { intersects: false, intersection: null };
  const t = (PLANE_LINE_Y - PLANE_POINT[1]) / Math.sin(radians);
  return { intersects: true, intersection: /** @type {Vec2} */ ([PLANE_POINT[0] + t * Math.cos(radians), PLANE_LINE_Y]) };
}

/** Inverse disk automorphism (p + w) / (1 + conjugate(p) w).
 * @param {Vec2} p @param {Vec2} w @returns {Vec2} */
export function diskAutomorphism(p, w) {
  const real = 1 + p[0] * w[0] + p[1] * w[1];
  const imaginary = p[0] * w[1] - p[1] * w[0];
  const denominator = real * real + imaginary * imaginary;
  const x = p[0] + w[0], y = p[1] + w[1];
  return [(x * real + y * imaginary) / denominator, (y * real - x * imaginary) / denominator];
}

/** Exact circle/diameter determined by an interior point and tangent direction.
 * Orthogonality gives |center|² = radius² + 1.
 * @param {Vec2} point @param {number} degrees @returns {Geodesic} */
export function diskGeodesic(point, degrees) {
  const [x, y] = point;
  if (x * x + y * y >= 1) throw new RangeError('The point must be inside the unit disk.');
  const theta = degrees * Math.PI / 180;
  /** @type {Vec2} */
  const tangent = [Math.cos(theta), Math.sin(theta)];
  /** @type {[Vec2, Vec2]} */
  const endpoints = [diskAutomorphism(point, tangent), diskAutomorphism(point, [-tangent[0], -tangent[1]])];
  const determinant = cross2(point, tangent);
  if (Math.abs(determinant) < 1e-14) return { kind: 'diameter', point, tangent, endpoints };
  const rhs = (1 + x * x + y * y) / 2;
  const dot = x * tangent[0] + y * tangent[1];
  /** @type {Vec2} */
  const center = [(rhs * tangent[1] - y * dot) / determinant, (x * dot - rhs * tangent[0]) / determinant];
  return { kind: 'circle', point, tangent, endpoints, center, radius: Math.hypot(center[0] - x, center[1] - y) };
}

export const DISK_REFERENCE = diskGeodesic([0, 0], 0);

/** A geodesic maps to the chord with the same ideal endpoints in the Klein disk.
 * Strict alternation means intersection inside the disk; shared ideal endpoints
 * are asymptotic and are NOT intersections in the hyperbolic plane.
 * @param {Geodesic} first @param {Geodesic} second */
export function diskRelation(first, second) {
  const [a, b] = first.endpoints, [c, d] = second.endpoints;
  const sameEndpoint = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < EPSILON;
  if ((sameEndpoint(a, c) && sameEndpoint(b, d)) || (sameEndpoint(a, d) && sameEndpoint(b, c))) {
    return { intersects: true, kind: 'coincident', intersection: null };
  }
  if ([a, b].some(p => [c, d].some(q => sameEndpoint(p, q)))) return { intersects: false, kind: 'asymptotic', intersection: null };
  const ab = subtract(b, a), cd = subtract(d, c);
  const sideC = cross2(ab, subtract(c, a)), sideD = cross2(ab, subtract(d, a));
  const sideA = cross2(cd, subtract(a, c)), sideB = cross2(cd, subtract(b, c));
  if (!(sideC * sideD < 0 && sideA * sideB < 0)) return { intersects: false, kind: 'disjoint', intersection: null };
  const t = cross2(subtract(c, a), cd) / cross2(ab, cd);
  const kx = a[0] + t * ab[0], ky = a[1] + t * ab[1];
  const divisor = 1 + Math.sqrt(Math.max(0, 1 - kx * kx - ky * ky));
  return { intersects: true, kind: 'intersecting', intersection: /** @type {Vec2} */ ([kx / divisor, ky / divisor]) };
}

/** Actual SVG circular arc; no Bezier approximation.
 * @param {Geodesic} line */
export function diskPath(line) {
  const [a, b] = line.endpoints;
  if (line.kind === 'diameter') return `M${a.join(',')}L${b.join(',')}`;
  const center = /** @type {Vec2} */ (line.center);
  const start = Math.atan2(a[1] - center[1], a[0] - center[0]);
  const end = Math.atan2(b[1] - center[1], b[0] - center[0]);
  const delta = Math.atan2(Math.sin(end - start), Math.cos(end - start));
  return `M${a.join(',')}A${line.radius},${line.radius} 0 0 ${delta > 0 ? 1 : 0} ${b.join(',')}`;
}

/** Candidate great circle spans the north pole P and u on the equator.
 * @param {number} degrees @param {number} parameter @returns {Vec3} */
export function sphereCandidatePoint(degrees, parameter) {
  const theta = degrees * Math.PI / 180;
  return [Math.sin(parameter) * Math.cos(theta), Math.sin(parameter) * Math.sin(theta), Math.cos(parameter)];
}
/** @param {number} degrees @returns {[Vec3, Vec3]} */
export function sphereIntersections(degrees) {
  const theta = degrees * Math.PI / 180;
  const point = /** @type {Vec3} */ ([Math.cos(theta), Math.sin(theta), 0]);
  return [point, [-point[0], -point[1], 0]];
}
/** @param {Vec3} point */
export function projectSphere(point) {
  const [x, y, z] = point;
  return { x, y: Math.cos(VIEW_TILT) * y + Math.sin(VIEW_TILT) * z,
    depth: -Math.sin(VIEW_TILT) * y + Math.cos(VIEW_TILT) * z };
}
/** @param {Vec2} displacement */
export function sphereDragAngle(displacement) {
  return normalizeAngle(Math.atan2(displacement[1] / Math.cos(VIEW_TILT), displacement[0]) * 180 / Math.PI);
}
