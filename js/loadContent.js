export async function loadFragment(url, selector) {
  const el = document.querySelector(selector);
  if (!el) return;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`No se pudo cargar ${url} (${res.status})`);
    el.innerHTML = await res.text();
  } catch (err) {
    console.error('[loadContent]', err);
  }
}

export async function loadPage(page) {
  await loadFragment(`pages/${page}.html`, '#main');
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  setActiveNav(page);
}

export function setActiveNav(page) {
  document.querySelectorAll('[data-page]').forEach(link => {
    link.classList.toggle('active', link.dataset.page === page);
  });
}
