import { loadFragment, loadPage, setActiveNav } from './loadContent.js';
import { initFormContacto, initNavCollapseOnClick } from './eventos.js';
import { initCatalogo } from './catalogo.js';
import { initInicio } from './inicio.js';
import { initInfoCompra } from './infoCompra.js';
import { initPerfilApi } from './perfilApi.js';
import { inicializarAuth, obtenerSesion, limpiarEstadoAuth } from './auth.js';
import { pintarRedes } from './contactoConfig.js';
import { mostrarModal,
  actualizarVistaCarrito,initCarrito} from './carrito.js';

const PAGES = {
  inicio:      'inicio',
  catalogo:    'catalogo',
  nosotros:    'nosotros',
  contactanos: 'contactanos',
  registro:    'registro',
  login:       'login',
  infoCompra:  'infoCompra',
  perfil:      'perfil',
  terminos:    'terminos',
  privacidad:  'privacidad',
  envios:      'envios',
  derechos:    'derechos',
};

const DEFAULT_PAGE = 'inicio';
const esAuth = (page) => page === 'login' || page === 'registro';
let paginaActual = null;

async function conTransicion(actualizar, animar) {
  if (!animar || typeof document.startViewTransition !== 'function') {
    await actualizar();
    return;
  }
  const transicion = document.startViewTransition(actualizar);
  try { await transicion.updateCallbackDone; } catch { }
  document.querySelector('.auth-pestanas a.active')?.focus({ preventScroll: true });
}
let eventosFotosEquipoConectados = false;

const girosEnCurso = new WeakMap();
function voltearFoto(foto, voltear, { enfocar = true } = {}) {
  const frente = foto.querySelector('.nosotros-polaroid-frente');
  const reverso = foto.querySelector('.nosotros-polaroid-reverso');
  foto.classList.add('girando');
  clearTimeout(girosEnCurso.get(foto));
  girosEnCurso.set(foto, setTimeout(() => foto.classList.remove('girando'), 900));
  foto.classList.toggle('volteada', voltear);
  frente.setAttribute('aria-expanded', String(voltear));
  frente.inert = voltear;
  reverso.inert = !voltear;
  if (!enfocar) return;
  const destino = voltear ? reverso.querySelector('.nosotros-reverso-volver') : frente;
  destino.focus({ preventScroll: true });
}

function initFotosEquipo() {
  if (eventosFotosEquipoConectados) return;
  eventosFotosEquipoConectados = true;
  const abierta = () => document.querySelector('.nosotros-polaroid.volteada');

  document.addEventListener('click', (evento) => {
    const foto = evento.target.closest('.nosotros-polaroid');
    const anterior = abierta();
    if (anterior && anterior !== foto) voltearFoto(anterior, false, { enfocar: false });
    if (!foto || evento.target.closest('a')) return;
    voltearFoto(foto, !foto.classList.contains('volteada'));
  });

  document.addEventListener('keydown', (evento) => {
    const foto = abierta();
    if (evento.key === 'Escape' && foto) voltearFoto(foto, false);
  });
}

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

function getRequestedPage() {
  const params = new URLSearchParams(location.search);
  const fromQuery = params.get('page');
  if (fromQuery && PAGES[fromQuery]) return fromQuery;

  const fromHash = location.hash.replace('#', '');
  if (fromHash && PAGES[fromHash]) return fromHash;

  return DEFAULT_PAGE;
}

function paginaPermitida(page) {
  const esAuth = page === 'login' || page === 'registro';
  return esAuth && obtenerSesion() ? DEFAULT_PAGE : page;
}

async function navigateTo(page, productoId = null, categoria = null) {
  if (!PAGES[page]) page = DEFAULT_PAGE;
  let reemplazar = false;
  if (paginaPermitida(page) !== page) {
    page = DEFAULT_PAGE;
    productoId = null;
    categoria = null;
    reemplazar = true;
  }
  if (page !== 'login' && page !== 'registro') limpiarEstadoAuth();
  const file = PAGES[page];
  const animar = esAuth(paginaActual) && esAuth(page) && paginaActual !== page;
  await conTransicion(async () => {
    await loadPage(file);
    const parametros = new URLSearchParams({ page });
    if (productoId) parametros.set('producto', productoId);
    if (categoria) parametros.set('categoria', categoria);
    const estado = { page, productoId, categoria };
    if (reemplazar) {
      history.replaceState(estado, '', `?${parametros.toString()}`);
    } else {
      history.pushState(estado, '', `?${parametros.toString()}`);
    }

    initPageFeatures();
  }, animar);
  paginaActual = page;
}

function initPageFeatures() {
  inicializarAuth(navigateTo);
  initFormContacto();
  pintarRedes();
  initCatalogo();
  initInicio();
  initInfoCompra();
  initPerfilApi();
  actualizarVistaCarrito();
}

function initNavLinks() {
  document.addEventListener('click', async (e) => {
    const link = e.target.closest('[data-page]');
    if (!link) return;
    const page = link.dataset.page;
    if (!page) return;
    e.preventDefault();
    await navigateTo(page, null, link.dataset.filterCategory || null);
    const scrollTarget = link.dataset.scrollTarget;
    if (scrollTarget) {
      requestAnimationFrame(() => {
        const destino = document.getElementById(scrollTarget);
        if (!destino) return;
        const margenSuperior = Number(link.dataset.scrollOffset) || 0;
        const posicion = destino.getBoundingClientRect().top + window.scrollY - margenSuperior;
        window.scrollTo({ top: posicion, behavior: 'smooth' });
      });
    }
  });
}

function initProductNavigation() {
  document.addEventListener('click', (evento) => {
    const tarjeta = evento.target.closest(
      '.catalogo-producto-card[data-id], .inicio-popular[data-id], .catalogo-mas-pedidos-libro[data-id]'
    );
    if (!tarjeta || evento.target.closest('button, a, input, select, textarea')) return;
    navigateTo('infoCompra', tarjeta.dataset.id);
  });
}

window.addEventListener('popstate', async (e) => {
  let page = e.state?.page ?? getRequestedPage();
  if (paginaPermitida(page) !== page) {
    page = DEFAULT_PAGE;
    history.replaceState({ page }, '', `?page=${page}`);
  }
  if (page !== 'login' && page !== 'registro') limpiarEstadoAuth();
  const file = PAGES[page] ?? DEFAULT_PAGE;
  await conTransicion(async () => {
    await loadPage(file);
    initPageFeatures();
  }, esAuth(paginaActual) && esAuth(page) && paginaActual !== page);
  paginaActual = page;
});

(async () => {
  await Promise.all([
    loadFragment('components/nav.html',    'header#navbar'),
    loadFragment('components/footer.html', 'footer#footer'),
    loadFragment('components/modalesAuth.html', '#modales-auth'),
  ]);
  pintarRedes();

  let startPage = getRequestedPage();
  if (paginaPermitida(startPage) !== startPage) {
    startPage = DEFAULT_PAGE;
    history.replaceState({ page: startPage }, '', `?page=${startPage}`);
  }
  if (startPage !== 'login' && startPage !== 'registro') limpiarEstadoAuth();
  await loadPage(PAGES[startPage] ?? DEFAULT_PAGE);
  setActiveNav(startPage);
  paginaActual = startPage;

  initNavLinks();
  initProductNavigation();
  initNavCollapseOnClick();
  initFotosEquipo();
  initPageFeatures();
  mostrarModal();
  initCarrito(navigateTo);
})();
