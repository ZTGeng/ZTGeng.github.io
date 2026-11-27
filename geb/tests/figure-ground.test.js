import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepareNotePiece, noteEvents } from '../src/chapters/00-intro/bach/score.js';

const score = JSON.parse(readFileSync(new URL('../src/chapters/03-figure-ground/bwv772.json', import.meta.url), 'utf8'));
const voices = score.voices.map(voice => prepareNotePiece({ ...score, notes: voice.notes }));
const tracks = voices.map((voice, index) => ({ id: index + 1, start: 0, notes: voice.notes }));

test('BWV 772 retains both original parts, opening rests, 22 bars and the closing chords', () => {
  assert.equal(voices.length, 2);
  assert.deepEqual(voices.map(voice => voice.notes.length), [240, 218]);
  for (const voice of voices) {
    assert.equal(voice.bars, 22);
    assert.equal(voice.durationBeats, 88);
    assert.equal(Math.max(...voice.notes.map(note => note.startBeat + note.durationBeats)), 88);
  }
  assert.deepEqual(voices[0].notes.slice(0, 3).map(note => [note.midi, note.startBeat]), [[60, .25], [62, .5], [64, .75]]);
  assert.deepEqual(voices[1].notes.slice(0, 3).map(note => [note.midi, note.startBeat]), [[48, 2.25], [50, 2.5], [52, 2.75]]);
  assert.deepEqual(voices.map(voice => voice.notes.filter(note => note.startBeat === 84).map(note => note.midi)), [[64, 67, 72], [36, 48]]);
});

test('independent scores schedule together and preserve rests, resumed notes and loop boundaries', () => {
  assert.deepEqual(noteEvents(voices[0], tracks, 0, .25), []);
  const opening = noteEvents(voices[0], tracks, 0, .5);
  assert.deepEqual(opening.map(note => [note.trackId, note.midi]), [[1, 60]]);
  const bassEntry = noteEvents(voices[0], tracks, 2.25, 2.5);
  assert(bassEntry.some(note => note.trackId === 2 && note.midi === 48));
  assert(bassEntry.some(note => note.trackId === 1 && note.midi === 67));
  const cadence = noteEvents(voices[0], tracks, 86, 88);
  assert.equal(cadence.length, 5);
  assert(cadence.every(note => note.start === 86 && note.end === 88 && note.sourceStart === 84));
  const nextCycle = noteEvents(voices[0], tracks, 88, 88.5, true);
  assert.deepEqual(nextCycle.map(note => [note.trackId, note.sourceStart]), [[1, 88.25]]);
});

function cubicPaths(path) {
  const tokens = path.match(/[MCZ]|-?\d+(?:\.\d+)?/g);
  const curves = [];
  let position;
  let start;
  let index = 0;
  while (index < tokens.length) {
    const command = tokens[index++];
    if (command === 'M') {
      position = [Number(tokens[index++]), Number(tokens[index++])];
      start = position;
    } else if (command === 'C') {
      const curve = [position];
      for (let point = 0; point < 3; point++) curve.push([Number(tokens[index++]), Number(tokens[index++])]);
      curves.push(curve);
      position = curve[3];
    } else {
      assert.equal(command, 'Z');
      assert.deepEqual(position, start, 'Each bird ring closes at a shared vertex');
    }
  }
  return curves;
}

function cubicArea(curve) {
  // Three-point Gaussian quadrature integrates this degree-five expression exactly.
  const samples = [(1 - Math.sqrt(3 / 5)) / 2, .5, (1 + Math.sqrt(3 / 5)) / 2];
  const weights = [5 / 18, 4 / 9, 5 / 18];
  return samples.reduce((area, t, index) => {
    const point = [0, 0];
    const derivative = [0, 0];
    const basis = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t ** 2 * (1 - t), t ** 3];
    const slope = [3 * (1 - t) ** 2, 6 * t * (1 - t), 3 * t ** 2];
    for (let axis = 0; axis < 2; axis++) {
      point[axis] = curve.reduce((sum, p, i) => sum + p[axis] * basis[i], 0);
      derivative[axis] = slope.reduce((sum, weight, i) => sum + weight * (curve[i + 1][axis] - curve[i][axis]), 0);
    }
    return area + weights[index] * (point[0] * derivative[1] - point[1] * derivative[0]) / 2;
  }, 0);
}

test('bird fills share reversed curves and conserve the complete rectangular picture area', () => {
  const artwork = JSON.parse(readFileSync(new URL('../src/chapters/03-figure-ground/birds.json', import.meta.url), 'utf8'));
  const edges = new Map();
  let totalArea = 0;
  for (const bird of artwork.birds) {
    let area = 0;
    for (const curve of cubicPaths(bird.outline)) {
      const forward = curve.flat().join(',');
      const reverse = [...curve].reverse().flat().join(',');
      const key = forward < reverse ? forward : reverse;
      const edge = edges.get(key) ?? { curve, count: 0, direction: 0 };
      edge.count++;
      edge.direction += forward < reverse ? 1 : -1;
      edges.set(key, edge);
      area += cubicArea(curve);
    }
    assert(area > 0, 'Every bird keeps a positive fill area');
    totalArea += area;
  }
  for (const { curve, count, direction } of edges.values()) {
    if (count === 1) {
      const onFrame = [[0, 0], [0, artwork.width], [1, 0], [1, artwork.height]]
        .some(([axis, value]) => curve.every(point => point[axis] === value));
      assert(onFrame, 'Unpaired curves stay on the picture frame');
    } else {
      assert.equal(count, 2, 'Interior boundaries belong to two birds');
      assert.equal(direction, 0, 'Adjacent birds reuse each curve in opposite directions');
    }
  }
  assert(Math.abs(totalArea - artwork.width * artwork.height) < .00001);
});

function containsPoint(curves, [x, y]) {
  let winding = 0;
  for (const curve of curves) {
    let previous = curve[0];
    for (let step = 1; step <= 24; step++) {
      const t = step / 24;
      const basis = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t ** 2 * (1 - t), t ** 3];
      const point = [0, 1].map(axis => curve.reduce((sum, p, index) => sum + p[axis] * basis[index], 0));
      if ((previous[1] > y) !== (point[1] > y)) {
        const crossing = previous[0] + (y - previous[1]) * (point[0] - previous[0]) / (point[1] - previous[1]);
        if (crossing > x) winding += point[1] > previous[1] ? 1 : -1;
      }
      previous = point;
    }
  }
  return winding !== 0;
}

test('wing and tail colors agree with the original pigment at previously misassigned regions', () => {
  const artwork = JSON.parse(readFileSync(new URL('../src/chapters/03-figure-ground/birds.json', import.meta.url), 'utf8'));
  const birds = artwork.birds.map(bird => ({ color: bird.color, curves: cubicPaths(bird.outline) }));
  const originalColors = [
    [408.013, 97.099, 'black'],
    [271.409, 378.208, 'black'],
    [388.241, 381.205, 'black'],
    [405.616, 129.466, 'white'],
    [113.237, 261.329, 'white'],
    [121.026, 269.720, 'white'],
    [221.082, 149.845, 'white'],
    [221.082, 157.037, 'white'],
  ];
  for (const [x, y, expected] of originalColors) {
    const matches = birds.filter(bird => containsPoint(bird.curves, [x, y]));
    assert.deepEqual(matches.map(bird => bird.color), [expected], `Original pigment at ${x}, ${y}`);
  }
});
