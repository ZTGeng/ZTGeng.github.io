import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANE_POINT, PLANE_LINE_Y, DISK_POINT, DISK_REFERENCE, diskAutomorphism,
  diskGeodesic, diskRelation, diskPath, planeRelation, snapPlaneAngle,
  sphereCandidatePoint, sphereIntersections, projectSphere, sphereDragAngle } from '../src/chapters/04-chapter/geometry-model.js';

const near = (a, b, epsilon = 1e-9) => assert.ok(Math.abs(a - b) < epsilon, `${a} ≠ ${b}`);
const norm = point => Math.hypot(...point);

test('Euclidean lines: exactly one unoriented parallel direction, snapping, and offscreen intersections', () => {
  assert.equal(planeRelation(0).intersects, false);
  assert.equal(planeRelation(180).intersects, false);
  for (let degree = -89; degree <= 90; degree++) {
    if (!degree) continue;
    const { intersects, intersection } = planeRelation(degree);
    assert.equal(intersects, true);
    near(intersection[1], PLANE_LINE_Y);
    near((intersection[0] - PLANE_POINT[0]) * Math.sin(degree * Math.PI / 180),
      (intersection[1] - PLANE_POINT[1]) * Math.cos(degree * Math.PI / 180));
  }
  assert.ok(Math.abs(planeRelation(0.001).intersection[0]) > 1000);
  assert.equal(planeRelation(0.001).intersects, true);
  assert.equal(snapPlaneAngle(1.99), 0); assert.equal(snapPlaneAngle(-2), 0); assert.equal(snapPlaneAngle(3), 3);
});

test('spherical great circles contain both P representatives and always meet the equator at an antipodal pair', () => {
  for (let degree = -180; degree <= 180; degree += 0.5) {
    const theta = degree * Math.PI / 180;
    const normal = [-Math.sin(theta), Math.cos(theta), 0];
    const intersections = sphereIntersections(degree);
    for (const point of intersections) { near(norm(point), 1); near(point[2], 0); near(point[0] * normal[0] + point[1] * normal[1], 0); }
    for (let i = 0; i < 3; i++) near(intersections[0][i], -intersections[1][i]);
    for (const t of [0, Math.PI, .3, 1.2, 3.7]) {
      const point = sphereCandidatePoint(degree, t), projected = projectSphere(point);
      near(norm(point), 1); near(point[0] * normal[0] + point[1] * normal[1], 0);
      near(projected.x ** 2 + projected.y ** 2 + projected.depth ** 2, 1);
    }
    const north = sphereCandidatePoint(degree, 0), south = sphereCandidatePoint(degree, Math.PI);
    near(north[2], 1); near(south[2], -1);
  }
  assert.ok(projectSphere([0, 0, 1]).depth > 0 && projectSphere([0, 0, -1]).depth < 0);
});

test('sphere drag direction inverts the projected local tangent', () => {
  for (let degree = -89; degree <= 89; degree++) {
    const theta = degree * Math.PI / 180;
    const direction = projectSphere([Math.cos(theta), Math.sin(theta), 0]);
    near(sphereDragAngle([direction.x, direction.y]), degree);
  }
});

test('disk lines are exact diameters or boundary-orthogonal circles through P', () => {
  const points = [[0, 0], DISK_POINT, [.23, -.32], [-.61, .48]];
  for (const point of points) for (let degree = -90; degree <= 90; degree += .75) {
    const line = diskGeodesic(point, degree);
    for (const end of line.endpoints) near(norm(end), 1);
    for (const t of [-.99, -.8, 0, .3, .9, .999]) {
      const w = [t * line.tangent[0], t * line.tangent[1]];
      const onLine = diskAutomorphism(point, w);
      assert.ok(norm(onLine) < 1);
      if (line.kind === 'circle') {
        near(norm(line.center) ** 2 - line.radius ** 2, 1, 1e-7);
        near(Math.hypot(onLine[0] - line.center[0], onLine[1] - line.center[1]), line.radius, 1e-8);
      } else near(onLine[0] * line.tangent[1] - onLine[1] * line.tangent[0], 0);
    }
    assert.match(diskPath(line), line.kind === 'circle' ? /A/ : /L/);
  }
  assert.equal(diskGeodesic([0, 0], 37).kind, 'diameter');
  assert.equal(diskGeodesic(DISK_POINT, 90).kind, 'diameter');
  assert.throws(() => diskGeodesic([1, 0], 0), RangeError);
});

test('disk intersections agree with independent analytic circle/diameter intersection equations', () => {
  let disjointDirections = 0;
  for (let degree = -90; degree <= 90; degree += .2) {
    const line = diskGeodesic(DISK_POINT, degree);
    const result = diskRelation(DISK_REFERENCE, line);
    const expected = line.kind === 'diameter' || Math.abs(line.center[0]) > 1;
    assert.equal(result.intersects, expected, `${degree}°`);
    assert.equal(diskRelation(line, DISK_REFERENCE).intersects, expected);
    if (expected) {
      near(result.intersection[1], 0); assert.ok(norm(result.intersection) < 1);
      if (line.kind === 'circle') near(Math.hypot(result.intersection[0] - line.center[0], line.center[1]), line.radius);
    } else disjointDirections++;
  }
  assert.ok(disjointDirections > 400);
  // This entire OPEN interval of directions is disjoint: a continuum, not a
  // few hard-coded sample lines. Critical endpoints are asymptotic parallels.
  const critical = Math.atan2(2 * DISK_POINT[1], 1 - DISK_POINT[1] ** 2) * 180 / Math.PI;
  for (const sign of [-1, 1]) {
    const limiting = diskRelation(DISK_REFERENCE, diskGeodesic(DISK_POINT, sign * critical));
    assert.equal(limiting.kind, 'asymptotic'); assert.equal(limiting.intersects, false);
    assert.equal(diskRelation(DISK_REFERENCE, diskGeodesic(DISK_POINT, sign * (critical - .001))).intersects, false);
    assert.equal(diskRelation(DISK_REFERENCE, diskGeodesic(DISK_POINT, sign * (critical + .001))).intersects, true);
  }
});

test('SVG chooses the inside circular arc and the P point lies on that arc', () => {
  for (let degree = -89; degree <= 89; degree += .5) {
    const line = diskGeodesic(DISK_POINT, degree);
    assert.equal(line.kind, 'circle');
    const path = diskPath(line);
    const sweep = Number(path.match(/ 0 0 ([01]) /)[1]);
    const start = Math.atan2(line.endpoints[0][1] - line.center[1], line.endpoints[0][0] - line.center[0]);
    const end = Math.atan2(line.endpoints[1][1] - line.center[1], line.endpoints[1][0] - line.center[0]);
    let delta = end - start;
    if (sweep) delta = (delta + 2 * Math.PI) % (2 * Math.PI);
    else delta = -((start - end + 2 * Math.PI) % (2 * Math.PI));
    assert.ok(Math.abs(delta) < Math.PI);
    const midpoint = [line.center[0] + line.radius * Math.cos(start + delta / 2), line.center[1] + line.radius * Math.sin(start + delta / 2)];
    assert.ok(norm(midpoint) < 1, `arc at ${degree}° must be inside the disk`);
    const pAngle = Math.atan2(DISK_POINT[1] - line.center[1], DISK_POINT[0] - line.center[0]);
    const pDelta = sweep ? (pAngle - start + 2 * Math.PI) % (2 * Math.PI) : -((start - pAngle + 2 * Math.PI) % (2 * Math.PI));
    assert.ok(Math.abs(pDelta) <= Math.abs(delta) + 1e-10);
  }
});

test('general disk intersection uses ideal endpoint alternation, not the displayed viewport', () => {
  for (const point of [[.2, .1], [-.3, .25]]) for (const direction of [-50, 0, 20, 87]) {
    const a = diskGeodesic(point, direction), b = diskGeodesic(point, direction + 30);
    const relation = diskRelation(a, b);
    assert.equal(relation.intersects, true);
    near(relation.intersection[0], point[0]); near(relation.intersection[1], point[1]);
    assert.equal(diskRelation(a, a).kind, 'coincident');
  }
  const p = [.23, -.36], direction = [.34, -.17];
  const mapped = diskAutomorphism(p, direction), back = diskAutomorphism([-p[0], -p[1]], mapped);
  near(back[0], direction[0]); near(back[1], direction[1]);
});
