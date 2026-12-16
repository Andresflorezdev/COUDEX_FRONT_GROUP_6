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
  import { inicializarAuth, obtenerSesion, limpiarEstadoAuth } from './auth.js';
  import { pintarRedes } from './contactoConfig.js';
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
    terminos:    'terminos',   // términos y condiciones
    privacidad:  'privacidad', // política de privacidad y tratamiento de datos
    envios:      'envios',     // envíos, cambios y devoluciones
    derechos:    'derechos',   // derechos de autor
  };

  const DEFAULT_PAGE = 'inicio';
  const esAuth = (page) => page === 'login' || page === 'registro';
  // vista que se está mostrando; sirve para animar solo el paso entre login y registro
  let paginaActual = null;

  /**
   * Ejecuta el cambio de vista. Entre iniciar sesión y registrarse usa la API View Transitions:
   * la pestaña activa se desliza y la tarjeta cambia de tamaño con un fundido (con "reducir
   * movimiento" solo queda el fundido, el CSS quita los desplazamientos). Sin soporte del navegador
   * el cambio es directo como siempre.
   */
  async function conTransicion(actualizar, animar) {
    if (!animar || typeof document.startViewTransition !== 'function') {
      await actualizar();
      return;
    }
    const transicion = document.startViewTransition(actualizar);
    try { await transicion.updateCallbackDone; } catch { /* si el cambio falla, el error ya quedó en consola */ }
    // la pestaña nueva es otro elemento: se devuelve el foco ahí para quien navega con teclado
    document.querySelector('.auth-pestanas a.active')?.focus({ preventScroll: true });
  }
  let eventosFotosEquipoConectados = false;

  /** Muestra el reverso (datos) o el frente (foto) de una polaroid del equipo. */
  const girosEnCurso = new WeakMap();
  function voltearFoto(foto, voltear, { enfocar = true } = {}) {
    const frente = foto.querySelector('.nosotros-polaroid-frente');
    const reverso = foto.querySelector('.nosotros-polaroid-reverso');
    // el 3D se enciende solo mientras dura el giro (0,8 s en el CSS)
    foto.classList.add('girando');
    clearTimeout(girosEnCurso.get(foto));
    girosEnCurso.set(foto, setTimeout(() => foto.classList.remove('girando'), 900));
    foto.classList.toggle('volteada', voltear);
    frente.setAttribute('aria-expanded', String(voltear));
    // la cara que no se ve queda fuera del teclado y de los lectores de pantalla
    frente.inert = voltear;
    reverso.inert = !voltear;
    if (!enfocar) return;
    const destino = voltear ? reverso.querySelector('.nosotros-reverso-volver') : frente;
    destino.focus({ preventScroll: true });
  }

  /** En "Equipo de desarrollo" cada foto gira al hacer clic y muestra los datos de la persona. */
  function initFotosEquipo() {
    if (eventosFotosEquipoConectados) return;
    eventosFotosEquipoConectados = true;
    const abierta = () => document.querySelector('.nosotros-polaroid.volteada');

    document.addEventListener('click', (evento) => {
      const foto = evento.target.closest('.nosotros-polaroid');
      const anterior = abierta();
      if (anterior && anterior !== foto) voltearFoto(anterior, false, { enfocar: false });
      // los enlaces del reverso se abren sin devolver la foto
      if (!foto || evento.target.closest('a')) return;
      voltearFoto(foto, !foto.classList.contains('volteada'));
    });

    document.addEventListener('keydown', (evento) => {
      const foto = abierta();
      if (evento.key === 'Escape' && foto) voltearFoto(foto, false);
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
   * Con la sesión iniciada, login y registro no tienen sentido: se va al inicio.
   */
  function paginaPermitida(page) {
    const esAuth = page === 'login' || page === 'registro';
    return esAuth && obtenerSesion() ? DEFAULT_PAGE : page;
  }

  /**
   * Navega a una página SPA:
   *  - Carga el fragmento HTML en #main.
   *  - Actualiza la URL sin recargar.
   *  - Re-inicializa los eventos que dependen del DOM inyectado.
   */
  async function navigateTo(page, productoId = null, categoria = null) {
    if (!PAGES[page]) page = DEFAULT_PAGE;
    let reemplazar = false;
    if (paginaPermitida(page) !== page) {
      // se reemplaza la entrada del historial para que Atrás no vuelva a login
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

      // Re-inicializa eventos que requieren elementos del DOM recién inyectado
      initPageFeatures();
    }, animar);
    paginaActual = page;
  }

  /** Inicializa los eventos de la vista que acaba de insertarse en #main. */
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

  /** ── Arranque ── */
  (async () => {
    // 1. Inyectar componentes compartidos
    await Promise.all([
      loadFragment('components/nav.html',    'header#navbar'),
      loadFragment('components/footer.html', 'footer#footer'),
      loadFragment('components/modalesAuth.html', '#modales-auth'),

    ]);
    pintarRedes();

    // 2. Cargar la página inicial
    let startPage = getRequestedPage();
    if (paginaPermitida(startPage) !== startPage) {
      startPage = DEFAULT_PAGE;
      history.replaceState({ page: startPage }, '', `?page=${startPage}`);
    }
    if (startPage !== 'login' && startPage !== 'registro') limpiarEstadoAuth();
    await loadPage(PAGES[startPage] ?? DEFAULT_PAGE);
    setActiveNav(startPage);
    paginaActual = startPage;

    // 3. Registrar listeners
    initNavLinks();
    initProductNavigation();
    initNavCollapseOnClick();
    initFotosEquipo();
    initPageFeatures();
    mostrarModal();
    initCarrito(navigateTo);
  })();

