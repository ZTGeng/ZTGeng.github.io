// @ts-check
import artwork from './birds.json';

const stage = /** @type {HTMLElement} */ (document.querySelector('[data-bird-stage]'));
const art = /** @type {HTMLElement} */ (stage.querySelector('[data-bird-art]'));
const tablist = /** @type {HTMLElement} */ (document.querySelector('.bird-tabs'));
const tabs = [...tablist.querySelectorAll('[role="tab"]')];
const reset = /** @type {HTMLButtonElement} */ (document.querySelector('[data-bird-reset]'));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
/** @type {Animation[]} */
let animations = [];
let visible = false;

art.innerHTML = `<svg viewBox="0 0 ${artwork.width} ${artwork.height}" role="img" aria-labelledby="bird-art-title bird-art-description">
  <title id="bird-art-title">彼此嵌合的黑鸟与白鸟</title>
  <desc id="bird-art-description">大小和方向不同的鸟铺满图面，黑鸟与白鸟共用边界。下方分页分别演示描画黑鸟、显露白鸟与高亮部分白鸟。</desc>
  <defs>
    <path id="bird-source-lines" d="${artwork.linework}" fill-rule="evenodd"/>
  </defs>
  ${artwork.birds.map(bird => `<g class="bird bird-${bird.color}"><path class="bird-shape" d="${bird.outline}"/></g>`).join('')}
  <use class="bird-linework" href="#bird-source-lines" aria-hidden="true"/>
</svg>`;

const blackBirds = [...art.querySelectorAll('.bird-black')];
const whiteBirds = [...art.querySelectorAll('.bird-white')];

function syncVisibility() {
  for (const animation of animations) {
    if (animation.playState === 'finished') continue;
    if (document.hidden || !visible) animation.pause();
    else animation.play();
  }
}

function animateBirds() {
  for (const animation of animations) animation.cancel();
  animations = [];
  const selected = tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true');
  stage.dataset.mode = ['black', 'white', 'generate'][selected] ?? 'initial';
  for (const bird of blackBirds) bird.classList.remove('is-drawn');
  for (const bird of whiteBirds) bird.classList.remove('is-highlighted');

  if (selected === 0) {
    // A fixed permutation scatters successive birds across the whole composition.
    for (const [index, bird] of blackBirds.entries()) {
      bird.classList.add('is-drawn');
      if (reducedMotion.matches) continue;
      const order = index * 13 % blackBirds.length;
      const shape = /** @type {SVGPathElement} */ (bird.querySelector('.bird-shape'));
      animations.push(shape.animate([
        { fill: '#deded7' },
        { fill: '#565b58' },
      ], { duration: 180, delay: order * 40, fill: 'backwards', easing: 'ease-out' }));
    }
  } else if (selected === 1 && !reducedMotion.matches) {
    // All of the negative space is revealed together, without enumerating birds.
    for (const bird of whiteBirds) {
      const shape = /** @type {SVGPathElement} */ (bird.querySelector('.bird-shape'));
      animations.push(shape.animate([
        { fill: '#deded7' },
        { fill: '#ffffff', offset: .6 },
        { fill: '#fffdf2' },
      ], { duration: 650, easing: 'ease-in-out' }));
    }
  } else if (selected === 2) {
    for (const birdIndex of [7, 12, 18]) {
      const bird = whiteBirds[birdIndex];
      bird.classList.add('is-highlighted');
      if (reducedMotion.matches) continue;
      const shape = /** @type {SVGPathElement} */ (bird.querySelector('.bird-shape'));
      animations.push(shape.animate([
        { fill: '#deded7', stroke: '#719889', strokeOpacity: 0, strokeWidth: '2' },
        { fill: '#fffdf2', stroke: '#719889', strokeOpacity: 1, strokeWidth: '2' },
      ], { duration: 500, easing: 'ease-out' }));
    }
  }
  syncVisibility();
}

// The shared chapter tab controller handles selection, panels and keyboard focus.
new MutationObserver(animateBirds).observe(tablist, {
  subtree: true, attributes: true, attributeFilter: ['aria-selected'],
});
reset.addEventListener('click', () => {
  for (const [index, tab] of tabs.entries()) {
    tab.setAttribute('aria-selected', 'false');
    tab.setAttribute('aria-expanded', 'false');
    /** @type {HTMLElement} */ (tab).tabIndex = index === 0 ? 0 : -1;
    const panel = document.getElementById(tab.getAttribute('aria-controls') ?? '');
    if (panel) panel.hidden = true;
  }
  animateBirds();
});
new IntersectionObserver(entries => {
  visible = entries[0].isIntersecting;
  syncVisibility();
}).observe(stage);
document.addEventListener('visibilitychange', syncVisibility);
reducedMotion.addEventListener('change', animateBirds);
window.addEventListener('pagehide', () => {
  for (const animation of animations) animation.cancel();
});
window.addEventListener('pageshow', animateBirds);
animateBirds();
