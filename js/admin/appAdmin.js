import { loadFragmentAdmin, loadPageAdmin } from './loadContentAdmin.js';
import { inicializarFormularioLibros } from "./eventosAdmin.js";
import { inicializarPedidosAdmin } from "./eventosPedidosAdmin.js";
import { inicializarRegistrosAdmin } from "./eventosRegistrosAdmin.js";
import { inicializarPerfilAdmin } from "./eventosPerfilAdmin.js";
import { esRolAdministrador, cerrarSesion } from '../auth.js';
import { pedir, hayToken } from '../api.js';
import { fechaLarga, mostrarSesionExpirada, fijarAdminActual, actualizarSaludoAdmin } from './uiAdmin.js';

async function validarAcceso() {
    if (!hayToken()) {
        window.location.replace('index.html?page=login');
        return null;
    }

    try {
        const usuario = await pedir('/api/auth/me');
        if (esRolAdministrador(usuario?.rol)) return usuario;
        window.location.replace('index.html');
        return null;
    } catch (error) {
        console.error('No se pudo validar el acceso al panel:', error);
        window.location.replace('index.html?page=login');
        return null;
    }
}

function initSesionAdmin(sesion) {
    fijarAdminActual(sesion);
    actualizarSaludoAdmin(sesion);
    const fecha = document.querySelector('#admin-fecha');
    if (fecha) fecha.textContent = fechaLarga();

    window.addEventListener('raton:sesion-expirada', mostrarSesionExpirada);

    document.addEventListener('click', (e) => {
        if (!e.target.closest('[data-admin-cerrar]')) return;
        cerrarSesion();
        window.location.replace('index.html?page=login');
    });

    window.addEventListener('storage', () => { void validarAcceso(); });
}

const PAGES = {
    panelAdmin: 'panelAdmin',
    pedidosAdmin: 'pedidosAdmin',
    registrosAdmin: 'registrosAdmin',
    perfilAdmin: 'perfilAdmin'
};

const INICIALIZADORES = {
    panelAdmin: inicializarFormularioLibros,
    pedidosAdmin: inicializarPedidosAdmin,
    registrosAdmin: inicializarRegistrosAdmin,
    perfilAdmin: inicializarPerfilAdmin
};

async function mostrarPagina(page) {
    const nombre = PAGES[page] ? page : DEFAULT_PAGE;
    const lateral = document.querySelector('#admin-panel-lateral');
    if (lateral) { lateral.replaceChildren(); delete lateral.dataset.panel; }
    await loadPageAdmin(PAGES[nombre]);
    await INICIALIZADORES[nombre]();
    return nombre;
}

const DEFAULT_PAGE = 'panelAdmin';

function getRequestedPage() {
    const params = new URLSearchParams(location.search);
    const fromQuery = params.get('page');
    if (fromQuery && PAGES[fromQuery]) return fromQuery;

    const fromHash = location.hash.replace('#', '');
    if (fromHash && PAGES[fromHash]) return fromHash;

    return DEFAULT_PAGE;
}

async function navigateTo(page) {
    if (!PAGES[page]) page = DEFAULT_PAGE;

    await mostrarPagina(page);
    history.pushState({ page }, '', `?page=${page}`);
}

function initNavLinks() {
    document.addEventListener('click', async (e) => {
        const link = e.target.closest('[data-page]');
        if (!link) return;

        const page = link.dataset.page;
        if (!page || !PAGES[page]) return;

        e.preventDefault();
        await navigateTo(page);
    });
}

window.addEventListener('popstate', async (e) => {
    const page = e.state?.page ?? getRequestedPage();
    await mostrarPagina(page);
});

(async () => {
    const usuarioAdmin = await validarAcceso();
    if (!usuarioAdmin) return;
    document.body.hidden = false;

    await Promise.all([
        loadFragmentAdmin('./components/admin/header.html', '#admin-header'),
        loadFragmentAdmin('./components/admin/sidebar.html', '#admin-sidebar'),
    ]);

    initSesionAdmin(usuarioAdmin);

    const startPage = getRequestedPage();
    await mostrarPagina(startPage);

    initNavLinks();
})();
