/**
 * Shared navigation for all six pages: mobile menu, current-page marking and workspace reset.
 * These handlers change navigation state only; applicant data remains in the separate volatile workspace.
 */
// In plain English: Wire page navigation and workspace clearing using accessible native controls.
export function initNavigation({onReset} = {}) {
  // A browser back/forward cache entry must not resurrect an old financial display.
  window.addEventListener('pageshow', (event) => { if (event.persisted) location.reload(); });
  const toggle = document.querySelector('[data-nav-toggle]');
  const navigation = document.querySelector('[data-workspace-navigation]');
  const close = () => { toggle?.setAttribute('aria-expanded', 'false'); navigation?.removeAttribute('data-open'); };
  toggle?.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    if (open) navigation?.setAttribute('data-open', 'true'); else navigation?.removeAttribute('data-open');
  });
  // Escape closes the mobile menu and returns keyboard focus to its toggle.
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle?.getAttribute('aria-expanded') === 'true') { close(); toggle.focus(); }
  });
  for (const link of document.querySelectorAll('[data-page-link]')) {
    const current = location.pathname.split('/').pop() || 'index.html';
    if (new URL(link.href).pathname.split('/').pop() === current) link.setAttribute('aria-current', 'page');
    link.addEventListener('click', close);
  }
  // The opt-in review server is separate from the public inference origin.
  if (navigation) {
    const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
    const link = document.createElement('a');
    link.className = 'nav-link';
    link.href = local ? 'http://127.0.0.1:8001/review-records.html' : '/index.html#review-records';
    link.textContent = local ? 'Review Records' : 'Review Records overview';
    link.addEventListener('click', close);
    navigation.insertBefore(link, navigation.querySelector('.rail-workspace'));
  }

  // Each page supplies its own reset so its inputs, request and volatile outputs clear together.
  document.getElementById('clear-workspace')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try { await onReset?.(); } finally { button.disabled = false; }
  });
}
