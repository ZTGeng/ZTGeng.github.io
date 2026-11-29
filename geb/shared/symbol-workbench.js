/** Shared history rendering and navigation for symbol workbenches. */
export function createHistoryView({ list, reset, tooltip, onSelect, onReset,
  renderValue = (element, value) => { element.textContent = value; } }) {
  function hideTooltip() {
    tooltip.hidden = true;
  }

  function showTooltip(button) {
    const content = button.firstElementChild;
    if (content.scrollWidth <= content.clientWidth) return hideTooltip();
    tooltip.textContent = content.getAttribute('aria-label') || content.textContent;
    tooltip.hidden = false;
    const { width, height } = tooltip.getBoundingClientRect();
    const anchor = button.getBoundingClientRect();
    const gap = 8;
    const viewportWidth = document.documentElement.clientWidth;
    const left = Math.max(gap, Math.min(anchor.left, viewportWidth - width - gap));
    const above = anchor.top - height - gap;
    const top = above >= gap ? above : Math.min(anchor.bottom + gap, window.innerHeight - height - gap);
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${Math.max(gap, top)}px`;
  }

  list.addEventListener('click', event => {
    const button = event.target.closest('[data-node]');
    if (button) {
      hideTooltip();
      onSelect(Number(button.dataset.node));
    }
  });
  reset.addEventListener('click', () => {
    hideTooltip();
    onReset();
  });
  list.addEventListener('pointerover', event => {
    const button = event.target.closest('[data-node]');
    if (button && event.pointerType !== 'touch' && !button.contains(event.relatedTarget)) showTooltip(button);
  });
  list.addEventListener('pointerout', event => {
    const button = event.target.closest('[data-node]');
    if (button && !button.contains(event.relatedTarget)) hideTooltip();
  });
  list.addEventListener('focusin', event => {
    const button = event.target.closest('[data-node]:focus-visible');
    if (button) showTooltip(button);
  });
  list.addEventListener('focusout', hideTooltip);
  window.addEventListener('scroll', hideTooltip, { capture: true, passive: true });
  window.addEventListener('resize', hideTooltip);

  function render(nodes, current) {
    reset.disabled = nodes.length === 1 && current === 0;
    while (list.children.length > nodes.length) list.lastElementChild.remove();
    for (let index = list.children.length; index < nodes.length; index++) {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.node = String(index);
      button.append(document.createElement('code'));
      if (index === 0) {
        const badge = document.createElement('span');
        badge.textContent = '起点';
        button.append(badge);
      }
      row.append(button);
      list.append(row);
    }
    for (let index = 0; index < nodes.length; index++) {
      const button = list.children[index].firstElementChild;
      renderValue(button.firstElementChild, nodes[index].value);
      if (index === current) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    }
    const selected = list.children[current].firstElementChild;
    const top = selected.offsetTop - 4;
    const bottom = top + selected.offsetHeight + 8;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
    return selected;
  }
  return { render, hideTooltip };
}
