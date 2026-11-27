// @ts-check
import score from './bwv772.json';
import { Arrangement } from '../00-intro/bach/model.js';
import { CanonAudio } from '../00-intro/bach/audio.js';
import { audible, prepareNotePiece } from '../00-intro/bach/score.js';

const root = /** @type {HTMLElement} */ (document.querySelector('[data-invention]'));
const playButton = /** @type {HTMLButtonElement} */ (root.querySelector('[data-music-play]'));
const playText = /** @type {HTMLElement} */ (root.querySelector('[data-music-play-text]'));
const playIcon = /** @type {SVGPathElement} */ (root.querySelector('[data-music-play-icon]'));
const scroller = /** @type {HTMLElement} */ (root.querySelector('[data-music-scroll]'));
const timeline = /** @type {HTMLElement} */ (root.querySelector('[data-music-timeline]'));
const playhead = /** @type {HTMLElement} */ (root.querySelector('[data-music-playhead]'));
const positionLabel = /** @type {HTMLElement} */ (root.querySelector('[data-music-position]'));
const status = /** @type {HTMLElement} */ (root.querySelector('[data-music-status]'));
const tracksElement = /** @type {HTMLElement} */ (root.querySelector('[data-music-tracks]'));
const barsElement = /** @type {HTMLElement} */ (root.querySelector('[data-music-bars]'));
const rewindButton = /** @type {HTMLButtonElement} */ (root.querySelector('[data-music-rewind]'));
const loopButton = /** @type {HTMLButtonElement} */ (root.querySelector('[data-music-loop]'));
const zoomOut = /** @type {HTMLButtonElement} */ (root.querySelector('[data-music-zoom-out]'));
const zoomIn = /** @type {HTMLButtonElement} */ (root.querySelector('[data-music-zoom-in]'));
const rateInput = /** @type {HTMLInputElement} */ (root.querySelector('[data-music-rate]'));
const rateValue = /** @type {HTMLOutputElement} */ (root.querySelector('[data-music-rate-value]'));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const voices = score.voices.map(voice => ({ ...prepareNotePiece({ ...score, notes: voice.notes }), notes: voice.notes }));
const piece = { ...voices[0], defaultVoiceDelayBars: 0 };
const model = new Arrangement(piece);
/** @type {{ id: number, start: number, volume: number, muted: boolean, notes: typeof score.voices[0]['notes'] }[]} */
const tracks = model.tracks;
for (const [index, track] of tracks.entries()) {
  track.notes = voices[index].notes;
  track.volume = 75;
}
const colors = ['#b8a4cf', '#98bbb0'];
const zoomLevels = [.5, .75, 1, 1.25, 1.5, 2];
let zoomIndex = zoomLevels.indexOf(1);
let frame = 0;
let attempt = 0;
let loading = false;
let lastPosition = '';

barsElement.innerHTML = Array.from({ length: piece.bars }, (_, index) => `<span>${index + 1}</span>`).join('');
tracksElement.innerHTML = tracks.map((track, index) => {
  const notes = score.voices[index].notes;
  const pitches = notes.map(note => note.midi);
  const lowest = Math.min(...pitches);
  const highest = Math.max(...pitches);
  const rectangles = notes.map(note => `<rect x="${note.startBeat / model.length * 1980}" y="${72 - (note.midi - lowest) / (highest - lowest) * 64}" width="${Math.max(2, note.durationBeats / model.length * 1980 - 1)}" height="4" rx="1" fill="currentColor"/>`).join('');
  return `<div class="canon-track" data-voice="${index}" style="--track-color:${colors[index]}">
    <div class="canon-track-controls">
      <div class="canon-track-name"><span class="canon-track-dot" aria-hidden="true"></span><strong>${score.voices[index].name}</strong></div>
      <div class="canon-mix-controls"><button type="button" data-music-mute aria-label="静音${score.voices[index].name}" aria-pressed="false">静音</button><button type="button" data-music-solo aria-label="独听${score.voices[index].name}" aria-pressed="false">独听</button></div>
      <label class="canon-volume"><span>音量</span><input type="range" min="0" max="100" step="1" value="75" data-music-volume aria-label="${score.voices[index].name}音量"><output>75%</output></label>
    </div>
    <div class="canon-track-lane"><div class="canon-clip" style="--clip-start:0;--clip-bars:22">
      <svg class="canon-clip-art" viewBox="0 0 1980 80" preserveAspectRatio="none" role="img" aria-label="${score.voices[index].name}的音高与时值，22 小节">${rectangles}</svg>
    </div></div>
  </div>`;
}).join('');

const rows = [...tracksElement.querySelectorAll('[data-voice]')].map((element, index) => ({
  element, track: tracks[index], notes: [...element.querySelectorAll('rect')], active: new Set(/** @type {number[]} */ ([])),
}));

function syncZoomButtons() {
  zoomOut.disabled = zoomIndex === 0 || timeline.clientWidth <= scroller.clientWidth;
  zoomIn.disabled = zoomIndex === zoomLevels.length - 1;
}

/** @param {number} direction */
function changeZoom(direction) {
  const next = zoomIndex + direction;
  if (next < 0 || next >= zoomLevels.length) return;
  const before = barsElement.clientWidth;
  const scroll = scroller.scrollLeft;
  zoomIndex = next;
  timeline.style.setProperty('--canon-zoom', String(zoomLevels[zoomIndex]));
  if (before) scroller.scrollLeft = scroll * barsElement.clientWidth / before;
  syncZoomButtons();
}

zoomOut.addEventListener('click', () => changeZoom(-1));
zoomIn.addEventListener('click', () => changeZoom(1));
new ResizeObserver(syncZoomButtons).observe(scroller);

function syncTransport() {
  const playing = model.status === 'playing';
  playButton.disabled = loading;
  playText.textContent = loading ? '正在启动…' : playing ? '暂停' : '播放';
  playButton.setAttribute('aria-label', playing ? '暂停音乐' : '播放音乐');
  playIcon.setAttribute('d', playing ? 'M4 2.5h3v11H4z M9 2.5h3v11H9z' : 'M4 2.5v11L13 8z');
}

/** @param {number} beat */
function paint(beat, follow = false) {
  playhead.style.setProperty('--canon-progress', String(beat / model.length));
  const position = beat >= model.length ? '播放结束' : `第 ${Math.floor(beat / piece.beats) + 1} 小节 · 第 ${Math.floor(beat % piece.beats) + 1} 拍`;
  if (position !== lastPosition) {
    positionLabel.textContent = position;
    lastPosition = position;
  }
  for (const row of rows) {
    const active = new Set(/** @type {number[]} */ ([]));
    if (model.status === 'playing' && audible(row.track, model.soloId) && row.track.volume > 0) {
      row.track.notes.forEach((note, index) => {
        if (note.startBeat <= beat && beat < note.startBeat + note.durationBeats) active.add(index);
      });
    }
    for (const index of row.active) if (!active.has(index)) row.notes[index].classList.remove('is-sounding');
    for (const index of active) if (!row.active.has(index)) row.notes[index].classList.add('is-sounding');
    row.active = active;
  }
  if (!follow || reducedMotion.matches) return;
  const controls = Number.parseFloat(getComputedStyle(timeline).getPropertyValue('--canon-control-width'));
  const x = playhead.offsetLeft;
  if (x > scroller.scrollLeft + scroller.clientWidth - 20 || x < scroller.scrollLeft + controls) {
    scroller.scrollLeft = Math.max(0, x - controls - 30);
  }
}

const audio = new CanonAudio({
  onEnded() {
    model.ended();
    cancelAnimationFrame(frame);
    syncTransport();
    paint(model.position);
    status.textContent = '播放结束。';
  },
  /** @param {Error} error */
  onError(error) {
    pause();
    status.textContent = `播放中断。${error.message}`;
  },
});

function paintFrame() {
  if (!audio.running) return;
  paint(audio.position(), true);
  frame = requestAnimationFrame(paintFrame);
}

function pause() {
  attempt++;
  loading = false;
  model.pause(audio.running ? audio.position() : model.position);
  audio.stop();
  cancelAnimationFrame(frame);
  syncTransport();
  paint(model.position);
}

async function play() {
  if (document.hidden) return;
  if (model.position >= model.length) model.rewind();
  const currentAttempt = ++attempt;
  loading = true;
  syncTransport();
  try {
    const started = await audio.play(model);
    if (currentAttempt !== attempt) return;
    loading = false;
    if (started) {
      model.status = 'playing';
      updateMixStatus();
      paintFrame();
    }
  } catch (error) {
    if (currentAttempt !== attempt) return;
    loading = false;
    audio.stop();
    model.pause(model.position);
    status.textContent = error instanceof Error ? error.message : '声音启动失败，请再次点击播放。';
  }
  syncTransport();
}

function updateMixStatus() {
  const voices = tracks.map((track, index) => audible(track, model.soloId) && track.volume > 0 ? score.voices[index].name : '').filter(Boolean);
  const description = voices.length === 2 ? '两个声部同时播放。' : voices.length === 1 ? `当前仅${voices[0]}发声。` : '两个声部均已静音。';
  status.textContent = description;
}

function syncMix() {
  for (const row of rows) {
    row.element.classList.toggle('is-muted', row.track.muted);
    row.element.classList.toggle('is-excluded', model.soloId !== null && model.soloId !== row.track.id);
    row.element.querySelector('[data-music-mute]')?.setAttribute('aria-pressed', String(row.track.muted));
    row.element.querySelector('[data-music-solo]')?.setAttribute('aria-pressed', String(model.soloId === row.track.id));
  }
  audio.updateMix();
  paint(audio.running ? audio.position() : model.position);
  updateMixStatus();
}

playButton.addEventListener('click', () => {
  if (audio.running || loading) {
    pause();
    status.textContent = '已暂停。';
  } else void play();
});
rewindButton.addEventListener('click', () => {
  pause();
  model.rewind();
  scroller.scrollLeft = 0;
  paint(0);
  status.textContent = '已回到开头。';
});
loopButton.addEventListener('click', event => {
  const resume = audio.running || loading;
  pause();
  model.loop = !model.loop;
  /** @type {HTMLElement} */ (event.currentTarget).setAttribute('aria-pressed', String(model.loop));
  if (resume) void play();
});
rateInput.addEventListener('input', () => {
  const value = Number(rateInput.value).toFixed(2);
  rateValue.value = `${value}×`;
  rateInput.setAttribute('aria-valuetext', `${value}倍`);
});
rateInput.addEventListener('change', () => {
  const resume = audio.running || loading;
  pause();
  model.setRate(Number(rateInput.value));
  if (resume) void play();
});
for (const row of rows) {
  const mute = /** @type {HTMLButtonElement} */ (row.element.querySelector('[data-music-mute]'));
  mute.addEventListener('click', () => {
    row.track.muted = !row.track.muted;
    syncMix();
  });
  const solo = /** @type {HTMLButtonElement} */ (row.element.querySelector('[data-music-solo]'));
  solo.addEventListener('click', () => {
    model.soloId = model.soloId === row.track.id ? null : row.track.id;
    syncMix();
  });
  const volume = /** @type {HTMLInputElement} */ (row.element.querySelector('[data-music-volume]'));
  volume.addEventListener('input', () => {
    row.track.volume = Number(volume.value);
    const output = /** @type {HTMLOutputElement} */ (row.element.querySelector('output'));
    output.value = `${volume.value}%`;
    syncMix();
  });
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (audio.running || loading)) {
    pause();
    status.textContent = '已暂停。';
  }
});
window.addEventListener('pagehide', event => {
  pause();
  if (!event.persisted) void audio.dispose();
});
syncTransport();
paint(0);
