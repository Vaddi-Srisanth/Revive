export function initNavigation({onReset} = {}) {
  window.addEventListener('pageshow', (event) => { if (event.persisted) location.reload(); });
  const toggle = document.querySelector('[data-nav-toggle]');
  const navigation = document.querySelector('[data-workspace-navigation]');
  const close = () => { toggle?.setAttribute('aria-expanded', 'false'); navigation?.removeAttribute('data-open'); };
  toggle?.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    if (open) navigation?.setAttribute('data-open', 'true'); else navigation?.removeAttribute('data-open');
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle?.getAttribute('aria-expanded') === 'true') { close(); toggle.focus(); }
  });
  for (const link of document.querySelectorAll('[data-page-link]')) {
    const current = location.pathname.split('/').pop() || 'index.html';
    if (new URL(link.href).pathname.split('/').pop() === current) link.setAttribute('aria-current', 'page');
    link.addEventListener('click', close);
  }
  document.getElementById('clear-workspace')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try { await onReset?.(); } finally { button.disabled = false; }
  });
}
