/**
 * appAdmin.js - Punto de entrada del administrador
 *
 * Orden de arranque:
 * 1. Carga el header y el sidebar.
 * 2. Lee la pagina inicial desde la URL.
 * 3. Carga la pagina correspondiente en #main.
 * 4. Registra los eventos de navegacion SPA.
 * 5. Maneja el historial del navegador.
 */

import { loadFragmentAdmin, loadPageAdmin } from './loadContentAdmin.js';
import { inicializarFormularioLibros } from "./eventosAdmin.js";
import { inicializarPedidosAdmin } from "./eventosPedidosAdmin.js";
import { inicializarRegistrosAdmin } from "./eventosRegistrosAdmin.js";
import { esRolAdministrador, cerrarSesion } from '../auth.js';
import { pedir, hayToken } from '../api.js';
import { fechaLarga, mostrarSesionExpirada, fijarAdminActual } from './uiAdmin.js';

/**
 * Guardia de acceso: solo entra quien tenga sesión de administrador.
 * Sin sesión va al login; con sesión de usuario normal va al sitio.
 */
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

/** Muestra el saludo con el nombre del administrador y conecta el cierre de sesión del header. */
function initSesionAdmin(sesion) {
    fijarAdminActual(sesion);
    const nombreCompleto = sesion?.nombre || sesion?.nombres || '';
    const primerNombre = nombreCompleto.trim().split(/\s+/)[0] || 'administrador';
    const nombre = document.querySelector('#admin-nombre');
    if (nombre) nombre.textContent = primerNombre;
    const avatar = document.querySelector('#admin-avatar');
    if (avatar) avatar.textContent = primerNombre.charAt(0).toLocaleUpperCase('es');
    const fecha = document.querySelector('#admin-fecha');
    if (fecha) fecha.textContent = fechaLarga();

    // una respuesta 401 del servidor limpia la sesión: se avisa y se pide volver a entrar
    window.addEventListener('raton:sesion-expirada', mostrarSesionExpirada);

    document.addEventListener('click', (e) => {
        if (!e.target.closest('[data-admin-cerrar]')) return;
        cerrarSesion();
        window.location.replace('index.html?page=login');
    });

    // si la sesión se cierra o cambia en otra pestaña, se vuelve a validar
    window.addEventListener('storage', () => { void validarAcceso(); });
}

/** paginas disponibles */
const PAGES = {
    panelAdmin: 'panelAdmin',
    pedidosAdmin: 'pedidosAdmin',
    registrosAdmin: 'registrosAdmin'
};

/** Lo que se activa al terminar de cargar cada vista (formularios, tablas, paneles). */
const INICIALIZADORES = {
    panelAdmin: inicializarFormularioLibros,
    pedidosAdmin: inicializarPedidosAdmin,
    registrosAdmin: inicializarRegistrosAdmin
};

// carga la vista y arranca su lógica
async function mostrarPagina(page) {
    const nombre = PAGES[page] ? page : DEFAULT_PAGE;
    // el panel lateral es propio de cada vista: se vacía para que no se vea el de la anterior
    const lateral = document.querySelector('#admin-panel-lateral');
    if (lateral) { lateral.replaceChildren(); delete lateral.dataset.panel; }
    await loadPageAdmin(PAGES[nombre]);
    await INICIALIZADORES[nombre]();
    return nombre;
}

const DEFAULT_PAGE = 'panelAdmin';

/**
 * Devuelve el nombre de la pagina solicitada en la URL.
 * Soporta ?page=panelAdmin y el hash #panelAdmin.
 */
// resuelve la vista del panel solicitada desde la url
function getRequestedPage() {
    const params = new URLSearchParams(location.search);
    const fromQuery = params.get('page');
    if (fromQuery && PAGES[fromQuery]) return fromQuery;

    const fromHash = location.hash.replace('#', '');
    if (fromHash && PAGES[fromHash]) return fromHash;

    return DEFAULT_PAGE;
}

/**
 * Navega a una pagina SPA.
 */
// carga la vista administrativa y activa sus controles
async function navigateTo(page) {
    if (!PAGES[page]) page = DEFAULT_PAGE;

    await mostrarPagina(page);
    history.pushState({ page }, '', `?page=${page}`);
}

/**
 * Maneja los clics en los enlaces del sidebar.
 */
// conecta los enlaces del menu con la navegacion del panel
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

/**
 * Maneja los botones atras y adelante del navegador.
 */
// restaura la vista correcta al usar atras o adelante
window.addEventListener('popstate', async (e) => {
    const page = e.state?.page ?? getRequestedPage();
    await mostrarPagina(page);
});

/** inicio del administrador */
// carga componentes compartidos y prepara la pagina inicial
(async () => {
    // 0. validar el rol antes de mostrar nada
    const usuarioAdmin = await validarAcceso();
    if (!usuarioAdmin) return;
    document.body.hidden = false;

    // cargar componentes compartidos
    await Promise.all([
        loadFragmentAdmin('./components/admin/header.html', '#admin-header'),
        loadFragmentAdmin('./components/admin/sidebar.html', '#admin-sidebar'),
    ]);

    // el saludo y el aviso de sesión expirada se activan antes de pedir datos
    initSesionAdmin(usuarioAdmin);

    // cargar pagina inicial
    const startPage = getRequestedPage();
    await mostrarPagina(startPage);

    // registrar eventos de navegacion
    initNavLinks();
})();
