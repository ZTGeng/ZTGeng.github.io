import '../../../shared/geb.css';
import '../../../shared/chapter.css';
import '../../../shared/copyright.js';
import './style.css';
import './pq.js';

const extension = document.getElementById('assembly-extension');
let assembly;
extension.addEventListener('toggle', () => {
  if (extension.open) assembly ??= import('./assembly.js');
});
