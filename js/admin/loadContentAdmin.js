export async function loadFragmentAdmin(url, selector) {
    const el = document.querySelector(selector);
    if (!el) return;

    try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`No se pudo cargar ${url} (${res.status})`);
        el.innerHTML = await res.text();
    } catch (err) {
        console.error('[loadContentAdmin]', err);
    }
}

export async function loadPageAdmin(page) {
    await loadFragmentAdmin(`./pages/admin/${page}.html`, '#main');
    setActiveNavAdmin(page);
}

function setActiveNavAdmin(page) {
    document.querySelectorAll('[data-page]').forEach(link => {
        link.classList.toggle('active', link.dataset.page === page);
    });
}
