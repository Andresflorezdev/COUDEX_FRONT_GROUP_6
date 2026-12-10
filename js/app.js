  /**
   * app.js — Punto de entrada (ES Module)
   *
   * Orden de arranque:
   *  1. Carga el navbar y el footer desde components/.
   *  2. Lee la página inicial desde la URL (hash o parámetro ?page=).
   *  3. Carga la página correspondiente en #main.
   *  4. Registra los listeners de navegación SPA.
   *  5. Inicializa eventos de formulario / UI.
   */

  import { loadFragment, loadPage, setActiveNav } from './loadContent.js';
  import { initFormContacto, initNavCollapseOnClick } from './eventos.js';
  import { initCatalogo } from './catalogo.js';
  import { initInicio } from './inicio.js';
  import { initInfoCompra } from './infoCompra.js';
  import { initPerfilApi } from './perfilApi.js';
  import { inicializarAuth } from './auth.js';
  import { mostrarModal,
    actualizarVistaCarrito,initCarrito} from './carrito.js';

  /** Páginas disponibles → archivo en pages/ */
  const PAGES = {
    inicio:      'inicio',      // página principal de bienvenida con imagen de biblioteca
    catalogo:    'catalogo',    // listado de productos
    nosotros:    'nosotros',    // propuesta, historia, equipo y preguntas frecuentes
    contactanos: 'contactanos', // formulario y canales de atención
    registro:    'registro',    // vista de creación de cuenta
    login:       'login',       // vista de inicio de sesión
    infoCompra:  'infoCompra', // detalle de producto antes de comprar
    perfil:      'perfil',     // datos de la cuenta y libros favoritos
  };

  const DEFAULT_PAGE = 'inicio';
  let eventosFichasEquipoConectados = false;

  function initFichasEquipo() {
    if (eventosFichasEquipoConectados) return;
    eventosFichasEquipoConectados = true;
    document.addEventListener('click', (evento) => {
      const control = evento.target.closest('[popovertarget]');
      if (!control) return;
      const ficha = document.getElementById(control.getAttribute('popovertarget'));
      if (!ficha) return;

      evento.preventDefault();
      const accion = control.getAttribute('popovertargetaction');
      if (accion === 'hide') {
        if (ficha.matches(':popover-open')) ficha.hidePopover();
      } else if (!ficha.matches(':popover-open')) {
        ficha.showPopover();
      }
    });
  }

  // el scroll lo controla la app: cada sección empieza arriba, también con Atrás/Adelante
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  /**
   * Devuelve el nombre de la página solicitada en la URL.
   * Soporta ?page=contactanos y el hash #contactanos.
   */
  function getRequestedPage() {
    const params = new URLSearchParams(location.search);
    const fromQuery = params.get('page');
    if (fromQuery && PAGES[fromQuery]) return fromQuery;

    // También acepta el anchor hash: index.html#contactanos
    const fromHash = location.hash.replace('#', '');
    if (fromHash && PAGES[fromHash]) return fromHash;

    return DEFAULT_PAGE;
  }

  /**
   * Navega a una página SPA:
   *  - Carga el fragmento HTML en #main.
   *  - Actualiza la URL sin recargar.
   *  - Re-inicializa los eventos que dependen del DOM inyectado.
   */
  async function navigateTo(page, productoId = null, categoria = null) {
    if (!PAGES[page]) page = DEFAULT_PAGE;
    const file = PAGES[page];
    await loadPage(file);
    const parametros = new URLSearchParams({ page });
    if (productoId) parametros.set('producto', productoId);
    if (categoria) parametros.set('categoria', categoria);
    history.pushState({ page, productoId, categoria }, '', `?${parametros.toString()}`);

    // Re-inicializa eventos que requieren elementos del DOM recién inyectado
    initPageFeatures();
  }

  /** Inicializa los eventos de la vista que acaba de insertarse en #main. */
  function initPageFeatures() {
    inicializarAuth(navigateTo);
    initFormContacto();
    initCatalogo();
    initInicio();
    initInfoCompra();
    initPerfilApi();
    actualizarVistaCarrito();
  }

  /** Delegación de eventos en los enlaces de navegación [data-page] */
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

  /** Abre la ficha del libro cuando se pulsa una tarjeta, sin interferir con sus botones. */
  function initProductNavigation() {
    document.addEventListener('click', (evento) => {
      const tarjeta = evento.target.closest(
        '.catalogo-producto-card[data-id], .inicio-popular[data-id], .catalogo-mas-pedidos-libro[data-id]'
      );
      if (!tarjeta || evento.target.closest('button, a, input, select, textarea')) return;
      navigateTo('infoCompra', tarjeta.dataset.id);
    });
  }

  /** Manejo del botón Atrás / Adelante del navegador */
  window.addEventListener('popstate', async (e) => {
    const page = e.state?.page ?? getRequestedPage();
    const file = PAGES[page] ?? DEFAULT_PAGE;
    await loadPage(file);
    initPageFeatures();
  });

  /** ── Arranque ── */
  (async () => {
    // 1. Inyectar componentes compartidos
    await Promise.all([
      loadFragment('components/nav.html',    'header#navbar'),
      loadFragment('components/footer.html', 'footer#footer'),
      loadFragment('components/modalesAuth.html', '#modales-auth'),

    ]);

    // 2. Cargar la página inicial
    const startPage = getRequestedPage();
    await loadPage(PAGES[startPage] ?? DEFAULT_PAGE);
    setActiveNav(startPage);

    // 3. Registrar listeners
    initNavLinks();
    initProductNavigation();
    initNavCollapseOnClick();
    initFichasEquipo();
    initPageFeatures();
    mostrarModal();
    initCarrito(navigateTo);
  })();

