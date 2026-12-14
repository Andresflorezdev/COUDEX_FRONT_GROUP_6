import { obtenerLibrosApi } from './productosStorage.js';
import { alternarFavorito, obtenerFavoritos } from './favoritosStorage.js';
<<<<<<< HEAD
import { pintarBotonCarrito } from './carrito.js';
=======
import { configurarBotonCarrito } from './carrito.js';
>>>>>>> origin/main

// cantidad de libros que se muestran en cada pagina del catalogo
const LIBROS_POR_PAGINA = 8;

// prepara texto para comparar busquedas sin distinguir tildes ni mayusculas
function normalizarTexto(texto = '') {
    return String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

// asigna una categoria compatible con los filtros del catalogo
function normalizarCategoria(categoria = '') {
    const valor = normalizarTexto(categoria);
    if (valor.includes('poesia')) return 'poesia';
    if (valor.includes('historia') || valor.includes('cronica')) return 'historia';
    if (valor.includes('infantil') || valor.includes('juvenil')) return 'infantil';
    if (valor.includes('clasica') || valor.includes('novela')) return 'clasica';
    if (valor.includes('realismo')) return 'realismo-magico';
    return 'contemporanea';
}

function actualizarBotonFavorito(boton, esFavorito, nombreProducto) {
    const icono = boton.querySelector('i');
    boton.classList.toggle('activo', esFavorito);
    boton.setAttribute('aria-pressed', String(esFavorito));
    boton.setAttribute(
        'aria-label',
        esFavorito
            ? `Quitar ${nombreProducto} de favoritos`
            : `Guardar ${nombreProducto} en favoritos`
    );

    if (icono) {
        icono.classList.toggle('bi-heart', !esFavorito);
        icono.classList.toggle('bi-heart-fill', esFavorito);
    }
}

// construye la tarjeta de un producto guardado desde el administrador
function crearTarjetaProducto(producto, indice) {
    const tarjeta = document.createElement('article');
    tarjeta.className = 'catalogo-producto-card';
    tarjeta.dataset.id = producto.id ?? `guardado-${indice}`;
    tarjeta.dataset.categorias = normalizarCategoria(producto.categoria);
    tarjeta.dataset.region = normalizarTexto(producto.region ?? '');
    tarjeta.dataset.precio = String(Number(producto.precio) || 0);
<<<<<<< HEAD
    tarjeta.dataset.stock = String(Number(producto.stock) > 0);
    tarjeta.dataset.stockUnidades = String(Math.max(0, Math.floor(Number(producto.stock) || 0)));
=======
    tarjeta.dataset.stock = String(Number(producto.stock) || 0);
>>>>>>> origin/main
    tarjeta.dataset.nombre = producto.nombre ?? 'Producto sin nombre';
    tarjeta.dataset.autor = producto.autor ?? '';

    const visual = document.createElement('div');
    visual.className = 'catalogo-producto-visual';
    const portada = producto.imagen ? document.createElement('img') : document.createElement('div');
    portada.className = producto.imagen ? 'catalogo-producto-portada' : 'catalogo-producto-portada-vacia';
    if (producto.imagen) {
        portada.src = producto.imagen;
        portada.alt = `Portada de ${producto.nombre}`;
        portada.loading = 'lazy';
    } else {
        portada.setAttribute('aria-label', 'Espacio reservado para la portada');
    }
    visual.appendChild(portada);
    const favorito = document.createElement('button');
    favorito.type = 'button';
    favorito.className = 'catalogo-producto-favorito';
    favorito.setAttribute('aria-label', `Guardar ${producto.nombre} en favoritos`);
    favorito.innerHTML = '<i class="bi bi-heart" aria-hidden="true"></i>';
    visual.append(favorito, Object.assign(document.createElement('div'), { className: 'catalogo-producto-base' }));

    const info = document.createElement('div');
    info.className = 'catalogo-producto-info';
    const titulo = document.createElement('h2');
    titulo.textContent = producto.nombre ?? 'Producto sin nombre';
    const autor = document.createElement('p');
    autor.className = 'catalogo-producto-autor';
    autor.textContent = producto.autor || producto.categoria || 'Ratón de Biblioteca';
    const valoracion = document.createElement('div');
    valoracion.className = 'catalogo-producto-valoracion';
    valoracion.innerHTML = '<span class="catalogo-estrellas">★★★★★</span><small>Nuevo</small>';
    const compra = document.createElement('div');
    compra.className = 'catalogo-producto-compra';
    const precio = document.createElement('strong');
    precio.textContent = `$${(Number(producto.precio) || 0).toLocaleString('es-CO')}`;
    const boton = document.createElement('button');
    boton.type = 'button';
<<<<<<< HEAD
    pintarBotonCarrito(boton, producto.stock);
=======
    configurarBotonCarrito(boton, producto.stock);
>>>>>>> origin/main
    compra.append(precio, boton);
    info.append(titulo, autor, valoracion, compra);
    tarjeta.append(visual, info);
    return tarjeta;
}

function crearTarjetaCarrusel(libro) {
    const tarjeta = document.createElement('article');
    tarjeta.className = 'catalogo-mas-pedidos-libro';
    tarjeta.dataset.id = libro.id;
    tarjeta.dataset.nombre = libro.nombre;
    tarjeta.dataset.autor = libro.autor || '';
    tarjeta.dataset.precio = String(Number(libro.precio) || 0);
    tarjeta.dataset.stock = String(Number(libro.stock) || 0);
    tarjeta.dataset.categorias = libro.categoria || '';
    tarjeta.dataset.region = normalizarTexto(libro.region || '');
    tarjeta.dataset.stockUnidades = String(Math.max(0, Math.floor(Number(libro.stock) || 0)));

    const portada = document.createElement('img');
    portada.className = 'catalogo-mas-pedidos-portada';
    portada.src = libro.imagen || 'img/libro.svg';
    portada.alt = `Portada de ${libro.nombre}`;
    portada.loading = 'lazy';
    portada.decoding = 'async';

    const datos = document.createElement('div');
    datos.className = 'catalogo-mas-pedidos-datos';
    const titulo = document.createElement('h3');
    titulo.textContent = libro.nombre || 'Libro sin título';
    const precio = document.createElement('strong');
    precio.textContent = `$${(Number(libro.precio) || 0).toLocaleString('es-CO')}`;
    datos.append(titulo, precio);

    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'catalogo-mas-pedidos-carrito';
<<<<<<< HEAD
    pintarBotonCarrito(boton, libro.stock);
=======
    configurarBotonCarrito(boton, libro.stock);
>>>>>>> origin/main
    tarjeta.append(portada, datos, boton);
    return tarjeta;
}

// conecta carrusel, formulario de suscripcion, filtros y paginacion
async function inicializarCatalogo() {
    const grid = document.querySelector('#catalogo-libros-grid');
    if (!grid) return;

    try {
        const libros = await obtenerLibrosApi();
        if (!grid.isConnected) return;
        grid.querySelectorAll('.catalogo-producto-card[data-id]').forEach((tarjeta) => tarjeta.remove());
        const carrusel = document.querySelector('#carrusel-mas-pedidos');
        if (carrusel) {
            carrusel.replaceChildren();
            libros.slice(0, 8).forEach((libro) => carrusel.appendChild(crearTarjetaCarrusel(libro)));
        }
        libros.forEach((libro, indice) => {
            const tarjeta = crearTarjetaProducto(libro, indice);
            tarjeta.dataset.nombre = libro.nombre;
            tarjeta.dataset.autor = libro.autor || '';
            tarjeta.dataset.editorial = libro.editorial || '';
            tarjeta.dataset.anio = libro.anio || '';
            tarjeta.dataset.formato = libro.formato || '';
            tarjeta.dataset.paginas = libro.paginas || '';
            tarjeta.dataset.idioma = libro.idioma || '';
            tarjeta.dataset.descripcion = libro.descripcion || '';
            tarjeta.dataset.stock = String(Number(libro.stock) || 0);
            tarjeta.dataset.categorias = libro.categoria;
            tarjeta.dataset.region = normalizarTexto(libro.region || '');
            tarjeta.dataset.precio = String(libro.precio || 0);
            tarjeta.querySelector('.catalogo-producto-portada')?.setAttribute('src', libro.imagen || 'img/libro.svg');
            grid.appendChild(tarjeta);
        });
    } catch (error) {
        console.error('No se pudo cargar el catálogo del servidor:', error);
        const estado = document.createElement('p');
        estado.className = 'catalogo-sin-resultados';
        estado.textContent = error.message;
        grid.replaceChildren(estado);
        return;
    }

    grid.addEventListener('click', (evento) => {
        const boton = evento.target.closest('.catalogo-producto-favorito');
        if (!boton || !grid.contains(boton)) return;

        const tarjeta = boton.closest('.catalogo-producto-card[data-id]');
        if (!tarjeta) return;

        mostrarVistaPreviaFavorito(boton, false);

        const resultado = alternarFavorito({
            id: tarjeta.dataset.id,
            nombre: tarjeta.dataset.nombre,
            autor: tarjeta.dataset.autor,
            precio: tarjeta.dataset.precio
        });
        if (resultado.correcto) {
            actualizarBotonFavorito(boton, resultado.guardado, tarjeta.dataset.nombre);
        }
    });

    function mostrarVistaPreviaFavorito(boton, mostrar) {
        if (boton.classList.contains('activo')) return;
        const icono = boton.querySelector('i');
        if (!icono) return;
        boton.classList.toggle('vista-previa', mostrar);
        icono.classList.toggle('bi-heart-fill', mostrar);
        icono.classList.toggle('bi-heart', !mostrar);
    }

    grid.addEventListener('pointerover', (evento) => {
        const boton = evento.target.closest('.catalogo-producto-favorito');
        if (!boton || boton.contains(evento.relatedTarget)) return;
        mostrarVistaPreviaFavorito(boton, true);
    });
    grid.addEventListener('pointerout', (evento) => {
        const boton = evento.target.closest('.catalogo-producto-favorito');
        if (!boton || boton.contains(evento.relatedTarget)) return;
        mostrarVistaPreviaFavorito(boton, false);
    });
    grid.addEventListener('focusin', (evento) => {
        const boton = evento.target.closest('.catalogo-producto-favorito');
        if (boton) mostrarVistaPreviaFavorito(boton, true);
    });
    grid.addEventListener('focusout', (evento) => {
        const boton = evento.target.closest('.catalogo-producto-favorito');
        if (boton) mostrarVistaPreviaFavorito(boton, false);
    });
    // desplaza el carrusel una tarjeta por cada clic en sus flechas
    const carruselMasPedidos = document.querySelector('#carrusel-mas-pedidos');
    carruselMasPedidos?.addEventListener('pointerover', (evento) => {
        const tarjeta = evento.target.closest('.catalogo-mas-pedidos-libro');
        if (!tarjeta || !carruselMasPedidos.contains(tarjeta)) return;

        const limitesCarrusel = carruselMasPedidos.getBoundingClientRect();
        const limitesTarjeta = tarjeta.getBoundingClientRect();
        let origenHorizontal = 'center';

        if (limitesTarjeta.left < limitesCarrusel.left + 12) {
            origenHorizontal = 'left';
        } else if (limitesTarjeta.right > limitesCarrusel.right - 12) {
            origenHorizontal = 'right';
        }

        tarjeta.style.transformOrigin = `${origenHorizontal} center`;
    });
    document.querySelectorAll('[data-carrusel-direccion]').forEach((boton) => {
        boton.addEventListener('click', () => {
            if (!carruselMasPedidos) return;
            const direccion = boton.dataset.carruselDireccion === 'siguiente' ? 1 : -1;
            const tarjeta = carruselMasPedidos.querySelector('.catalogo-mas-pedidos-libro');
            const espacio = parseFloat(getComputedStyle(carruselMasPedidos).columnGap) || 0;
            carruselMasPedidos.scrollBy({ left: direccion * ((tarjeta?.getBoundingClientRect().width || 240) + espacio), behavior: 'smooth' });
        });
    });

    // envia el correo de suscripcion sin salir de la pagina
    const formularioParche = document.querySelector('.catalogo-unirse-formulario');
    if (formularioParche) {
        const campoCorreo = formularioParche.querySelector('#correo-parche');
        const avisoParche = formularioParche.querySelector('#aviso-parche');
        const botonEnvio = formularioParche.querySelector('[type="submit"]');
        let temporizadorAviso;
        formularioParche.addEventListener('submit', async (evento) => {
            evento.preventDefault();
            campoCorreo.value = campoCorreo.value.trim();
            if (!formularioParche.reportValidity()) return;

            botonEnvio.disabled = true;
            avisoParche.classList.add('d-none');
            try {
                const respuesta = await fetch(formularioParche.action, {
                    method: formularioParche.method || 'POST',
                    body: new FormData(formularioParche),
                    headers: { Accept: 'application/json' }
                });
                if (!respuesta.ok) throw new Error(`Formspree respondió con el estado ${respuesta.status}`);
                formularioParche.reset();
                avisoParche.textContent = '¡Gracias por unirte al parche lector!';
                avisoParche.classList.remove('d-none', 'text-danger');
                avisoParche.classList.add('text-success');
                clearTimeout(temporizadorAviso);
                temporizadorAviso = setTimeout(() => avisoParche.classList.add('d-none'), 5000);
            } catch (error) {
                avisoParche.textContent = 'No se pudo enviar el correo. Inténtalo de nuevo.';
                avisoParche.classList.remove('d-none', 'text-success');
                avisoParche.classList.add('text-danger');
                console.error('Error al enviar la suscripción:', error);
            } finally {
                botonEnvio.disabled = false;
            }
        });
    }

    function sincronizarEstadoFavoritos() {
        const favoritosActuales = obtenerFavoritos();
        grid.querySelectorAll('.catalogo-producto-card[data-id]').forEach((tarjeta) => {
            const boton = tarjeta.querySelector('.catalogo-producto-favorito');
            if (!boton) return;
            actualizarBotonFavorito(
                boton,
                favoritosActuales.some((favorito) => favorito.id === tarjeta.dataset.id),
                tarjeta.dataset.nombre
            );
        });
    }

    sincronizarEstadoFavoritos();

    let tarjetas = [...grid.querySelectorAll('.catalogo-producto-card')];
    const conteo = document.querySelector('#conteo-libros');
    const paginas = document.querySelector('#catalogo-paginas');
    const estadoPagina = document.querySelector('#catalogo-pagina-estado');
    const paginacion = document.querySelector('.catalogo-paginacion');
    const buscar = document.querySelector('#busqueda-catalogo');
    const categoriaSelect = document.querySelector('#categoria-catalogo');
    const botonBuscar = document.querySelector('.catalogo-busqueda-boton');
    const minimo = document.querySelector('#precio-minimo');
    const maximo = document.querySelector('#precio-maximo');
    const minimoTexto = document.querySelector('#precio-minimo-valor');
    const maximoTexto = document.querySelector('#precio-maximo-valor');
    let paginaActual = 1;

    // permite abrir el catalogo con una categoria elegida desde otra vista
    const categoriaInicial = new URLSearchParams(window.location.search).get('categoria');
    if (categoriaInicial && [...categoriaSelect.options].some((opcion) => opcion.value === categoriaInicial)) {
        categoriaSelect.value = categoriaInicial;
    }

    const parches = [...document.querySelectorAll('.catalogo-parche[data-categoria]')];
    const nombresCategorias = {};
    [...categoriaSelect.options].forEach((opcion) => {
        if (opcion.value) nombresCategorias[opcion.value] = opcion.textContent.trim();
    });

    // muestra cuantos libros hay en cada categoria segun lo que existe en el catalogo
    function actualizarConteoCategorias() {
        [...categoriaSelect.options].forEach((opcion) => {
            if (!opcion.value) return;
            const total = tarjetas.filter((tarjeta) => tarjeta.dataset.categorias.split(/\s+/).includes(opcion.value)).length;
            opcion.textContent = `${nombresCategorias[opcion.value]} (${total})`;
        });
    }

    // resalta el parche que coincide con la categoria elegida
    function marcarParche() {
        parches.forEach((parche) => {
            const activo = parche.dataset.categoria === categoriaSelect.value;
            parche.classList.toggle('activo', activo);
            parche.setAttribute('aria-pressed', String(activo));
        });
    }

    // al pulsar un parche se filtra por su categoria; pulsarlo de nuevo la quita
    function elegirParche(parche) {
        const categoria = parche.dataset.categoria;
        categoriaSelect.value = categoriaSelect.value === categoria ? '' : categoria;
        aplicarFiltros();
        const buscador = document.querySelector('#catalogo-busqueda-wrap');
        if (buscador) {
            const posicion = buscador.getBoundingClientRect().top + window.scrollY - 120;
            window.scrollTo({ top: posicion, behavior: 'smooth' });
        }
    }

    parches.forEach((parche) => {
        parche.tabIndex = 0;
        parche.setAttribute('role', 'button');
        parche.addEventListener('click', () => elegirParche(parche));
        parche.addEventListener('keydown', (evento) => {
            if (evento.key !== 'Enter' && evento.key !== ' ') return;
            evento.preventDefault();
            elegirParche(parche);
        });
    });

    // ajusta el rango para incluir todos los libros, también los agregados desde admin
    function ajustarRangoPrecios() {
        const precios = tarjetas
            .map((tarjeta) => Number(tarjeta.dataset.precio))
            .filter((precio) => Number.isFinite(precio));
        if (!precios.length) return;

        const paso = Number(minimo.step) || 1000;
        const limiteMinimo = Math.max(0, Math.floor(Math.min(...precios) / paso) * paso);
        const limiteMaximo = Math.max(limiteMinimo + paso, Math.ceil(Math.max(...precios) / paso) * paso);
        minimo.min = String(limiteMinimo);
        minimo.max = String(limiteMaximo);
        maximo.min = String(limiteMinimo);
        maximo.max = String(limiteMaximo);
        minimo.value = String(limiteMinimo);
        maximo.value = String(limiteMaximo);
        actualizarTextoPrecio();
        actualizarConteoCategorias();
    }

    // filtra libros por titulo, autor, editorial, categoria y precio
    function obtenerFiltradas() {
        const consulta = normalizarTexto(buscar.value);
        const categoriaSeleccionada = categoriaSelect.value;
        const precioMinimo = Number(minimo.value);
        const precioMaximo = Number(maximo.value);

        return tarjetas.filter((tarjeta) => {
            const texto = normalizarTexto(`${tarjeta.dataset.nombre} ${tarjeta.dataset.autor} ${tarjeta.dataset.editorial ?? ''}`);
            const categoriasLibro = tarjeta.dataset.categorias.split(/\s+/).filter(Boolean);
            const precio = Number(tarjeta.dataset.precio);
            return (!consulta || texto.includes(consulta))
                && (!categoriaSeleccionada || categoriasLibro.includes(categoriaSeleccionada))
                && precio >= precioMinimo && precio <= precioMaximo;
        });
    }

    // actualiza los valores visibles del rango de precio
    function actualizarTextoPrecio() {
        const pista = document.querySelector('.catalogo-rango-pista');
        const limite = Number(maximo.max) - Number(minimo.min) || 1;
        pista?.style.setProperty('--rango-inicio', `${((Number(minimo.value) - Number(minimo.min)) / limite) * 100}%`);
        pista?.style.setProperty('--rango-fin', `${((Number(maximo.value) - Number(minimo.min)) / limite) * 100}%`);
        minimoTexto.textContent = `$${Number(minimo.value).toLocaleString('es-CO')}`;
        maximoTexto.textContent = `$${Number(maximo.value).toLocaleString('es-CO')}`;
    }

    // crea los botones de navegacion segun el total de paginas
    function dibujarPaginacion(totalPaginas) {
        paginas.replaceChildren();
        for (let numero = 1; numero <= totalPaginas; numero += 1) {
            const boton = document.createElement('button');
            boton.type = 'button';
            boton.className = `catalogo-pagina-numero${numero === paginaActual ? ' activa' : ''}`;
            boton.textContent = numero;
            boton.dataset.numeroPagina = numero;
            if (numero === paginaActual) boton.setAttribute('aria-current', 'page');
            paginas.appendChild(boton);
        }
        paginacion.querySelector('[data-pagina="anterior"]').disabled = paginaActual <= 1;
        paginacion.querySelector('[data-pagina="siguiente"]').disabled = paginaActual >= totalPaginas;
        estadoPagina.textContent = `Página ${paginaActual} de ${totalPaginas}`;
        paginacion.classList.remove('d-none');
    }

    // actualiza tarjetas visibles, conteo de resultados y paginacion
    function renderizar() {
        const filtradas = obtenerFiltradas();
        const totalPaginas = Math.max(1, Math.ceil(filtradas.length / LIBROS_POR_PAGINA));
        paginaActual = Math.min(paginaActual, totalPaginas);
        grid.querySelector('.catalogo-sin-resultados')?.remove();
        tarjetas.forEach((tarjeta) => tarjeta.classList.add('d-none'));
        const inicio = (paginaActual - 1) * LIBROS_POR_PAGINA;
        filtradas.slice(inicio, inicio + LIBROS_POR_PAGINA).forEach((tarjeta) => tarjeta.classList.remove('d-none'));
        const desde = filtradas.length ? inicio + 1 : 0;
        const hasta = Math.min(inicio + LIBROS_POR_PAGINA, filtradas.length);
        conteo.textContent = `Mostrando ${desde}–${hasta} de ${filtradas.length} libros`;
        if (filtradas.length === 0) {
            const mensaje = document.createElement('p');
            mensaje.className = 'catalogo-sin-resultados';
            const categoriaVacia = categoriaSelect.value
                && !tarjetas.some((tarjeta) => tarjeta.dataset.categorias.split(/\s+/).includes(categoriaSelect.value));
            mensaje.textContent = categoriaVacia
                ? `Aún no tenemos libros en «${nombresCategorias[categoriaSelect.value]}». ¡Pronto llegarán nuevos títulos a este parche!`
                : 'No se encontraron libros con esos filtros.';
            grid.appendChild(mensaje);
        }
        dibujarPaginacion(totalPaginas);
        marcarParche();
    }

    // vuelve a la primera pagina despues de cambiar un filtro
    function aplicarFiltros() {
        paginaActual = 1;
        renderizar();
    }

    buscar.addEventListener('input', aplicarFiltros);
    categoriaSelect.addEventListener('change', aplicarFiltros);
    botonBuscar.addEventListener('click', aplicarFiltros);
    [minimo, maximo].forEach((control) => control.addEventListener('input', () => {
        if (Number(minimo.value) >= Number(maximo.value)) {
            if (control === minimo) minimo.value = Number(maximo.value) - Number(minimo.step);
            else maximo.value = Number(minimo.value) + Number(maximo.step);
        }
        actualizarTextoPrecio();
        aplicarFiltros();
    }));
    paginacion.addEventListener('click', (evento) => {
        const numero = evento.target.closest('[data-numero-pagina]');
        if (numero) paginaActual = Number(numero.dataset.numeroPagina);
        const flecha = evento.target.closest('[data-pagina]');
        if (flecha?.dataset.pagina === 'anterior') paginaActual -= 1;
        if (flecha?.dataset.pagina === 'siguiente') paginaActual += 1;
        renderizar();
        const buscador = document.querySelector('#catalogo-busqueda-wrap');
        if (buscador) {
            const posicion = buscador.getBoundingClientRect().top + window.scrollY - 120;
            window.scrollTo({ top: posicion, behavior: 'smooth' });
        }
    });

    // sincroniza los productos cuando otra pestana los guarda en localstorage
    ajustarRangoPrecios();
    renderizar();
}

// inicializa el catalogo despues de cargar su fragmento html
export function initCatalogo() {
    return inicializarCatalogo();
}
