/** The pq/tq insertion, fusion and layout animation. The caller owns cancellation. */
export function animateSymbolFusion({ row, renderResult, isCurrent, schedule }) {
  schedule(() => {
    if (!isCurrent()) return;
    for (const inserted of row.querySelectorAll('.pq-inserted')) {
      const target = inserted.previousElementSibling;
      const from = inserted.getBoundingClientRect();
      const to = target.getBoundingClientRect();
      target.classList.add('pq-merge-target');
      inserted.animate([
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
        { transform: `translate(${to.x + to.width / 2 - from.x - from.width / 2}px, ${to.y + to.height / 2 - from.y - from.height / 2}px) scale(.6)`, opacity: 0 },
      ], { duration: 420, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' });
    }
    schedule(() => {
      if (!isCurrent()) return;
      const positions = new Map([...row.querySelectorAll('[data-slot]')]
        .map(element => [element.dataset.slot, element.getBoundingClientRect()]));
      renderResult();
      row.classList.add('pq-merging');
      for (const element of row.querySelectorAll('[data-slot]')) {
        const before = positions.get(element.dataset.slot);
        if (!before) continue;
        const after = element.getBoundingClientRect();
        element.animate([
          { transform: `translate(${before.x - after.x}px, ${before.y - after.y}px)` },
          { transform: 'translate(0, 0)' },
        ], { duration: 280, easing: 'ease-out' });
      }
      schedule(() => row.classList.remove('pq-merging'), 440);
    }, 420);
  }, 800);
}
