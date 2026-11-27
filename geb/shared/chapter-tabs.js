for (const tablist of document.querySelectorAll('.chapter-tabs')) {
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  const collapsible = tablist.hasAttribute('data-collapsible');

  function selectTab(selectedIndex) {
    for (const [index, tab] of tabs.entries()) {
      const selected = index === selectedIndex;
      tab.setAttribute('aria-selected', String(selected));
      if (collapsible) tab.setAttribute('aria-expanded', String(selected));
      tab.tabIndex = selected || (selectedIndex === -1 && index === 0) ? 0 : -1;
      const panel = panels[index];
      if (panel) panel.hidden = !selected;
    }
  }

  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('click', () => {
      const collapse = collapsible && tab.getAttribute('aria-selected') === 'true';
      selectTab(collapse ? -1 : index);
    });
    tab.addEventListener('keydown', (event) => {
      let nextIndex;
      switch (event.key) {
        case 'ArrowRight': nextIndex = (index + 1) % tabs.length; break;
        case 'ArrowLeft': nextIndex = (index - 1 + tabs.length) % tabs.length; break;
        case 'Home': nextIndex = 0; break;
        case 'End': nextIndex = tabs.length - 1; break;
        default: return;
      }
      event.preventDefault();
      selectTab(nextIndex);
      tabs[nextIndex].focus();
    });
  }
}
