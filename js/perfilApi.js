import { pedir, hayToken } from './api.js';
import { obtenerFavoritos, alternarFavorito } from './favoritosStorage.js';
import { obtenerLibrosApi } from './productosStorage.js';
import { agregarAlCarrito, obtenerCarrito, pintarBotonCarrito, normalizarStock } from './carrito.js';
import { mostrarModalMensaje, actualizarNavegacionAuth } from './auth.js';
import { CONTACTO } from './contactoConfig.js';
import {
    dosDigitos, fechaDelPedido, formatearFecha, formatearPrecio, normalizarEstado, numeroPedido
} from './pedidosFormato.js';

/**
 * Panel de cliente (Mis pedidos, Mi perfil y Mis favoritos) con los datos reales del backend.
 *   GET /api/auth/me                      datos de la cuenta (incluye ciudad, dirección y preferencias)
 *   GET /api/pedidos?idUsuario=<id>       pedidos propios; cada uno trae sus "detalles" (libros)
 *   GET /api/pedidos/{id}/detalles        solo si el servidor aún no devuelve "detalles" dentro del pedido
 *   PUT /api/usuarios/{id}                guarda el perfil
 * Los favoritos viven en localStorage (favoritosStorage.js).
 */

const PESTANAS = ['pedidos', 'perfil', 'favoritos'];
const CLAVE_SESION = 'ratonBiblioteca_sesion';
const CLAVE_FAVORITOS = 'ratonBiblioteca_favoritos';
const NUMEROS = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'];
const CAMPOS_FORMULARIO = ['nombre', 'correo', 'celular', 'ciudad', 'direccion'];

let usuarioActual = null;
let pedidos = [];
let librosCatalogo = [];
let pestanaActiva = 'pedidos';
let filtroEstado = 'todos';
// pedidos con el detalle desplegado; el más reciente se abre la primera vez
let pedidosAbiertos = new Set();
let detalleInicialAplicado = false;
// descarta respuestas de una carga vieja si se vuelve a pedir la cuenta
let cargaVigente = 0;
let eventosGlobalesConectados = false;

function elemento(tag, clase, texto) {
    const nodo = document.createElement(tag);
    if (clase) nodo.className = clase;
    if (texto !== undefined) nodo.textContent = texto;
    return nodo;
}

function icono(clases) {
    const nodo = document.createElement('i');
    nodo.className = clases;
    nodo.setAttribute('aria-hidden', 'true');
    return nodo;
}

function normalizarLista(respuesta) {
    if (Array.isArray(respuesta)) return respuesta;
    if (Array.isArray(respuesta?.content)) return respuesta.content;
    if (Array.isArray(respuesta?.pedidos)) return respuesta.pedidos;
    if (Array.isArray(respuesta?.detalles)) return respuesta.detalles;
    if (Array.isArray(respuesta?.libros)) return respuesta.libros;
    return [];
}

function vistaActiva() {
    return document.querySelector('#perfil');
}

// ---------------------------------------------------------------- mensajes de error

function textoDeError(error) {
    if (!error || error.status === 0) {
        return 'No pudimos conectarnos con el servidor. Revise su conexión e intente de nuevo.';
    }
    if (error.status >= 500) {
        return 'El servidor tuvo un problema. Intente de nuevo en unos minutos.';
    }
    return error.message || 'No se pudo completar la solicitud.';
}

// ---------------------------------------------------------------- sin sesión, sesión vencida, sin permiso

const MENSAJES_SIN_SESION = {
    'sin-sesion': {
        titulo: 'Inicie sesión para ver su cuenta',
        texto: 'Así podemos mostrarle sus pedidos, sus datos y sus libros favoritos.',
        acciones: true
    },
    expirada: {
        titulo: 'Su sesión venció',
        texto: 'Por su seguridad cerramos la sesión. Inicie sesión de nuevo para seguir donde iba.',
        acciones: true
    },
    'sin-permiso': {
        titulo: 'Esta información no está disponible para su cuenta',
        texto: 'Si cree que es un error, escríbanos y lo revisamos con usted.',
        acciones: false
    }
};

function mostrarSinSesion(tipo) {
    const sinSesion = document.querySelector('#perfil-sin-sesion');
    const contenido = document.querySelector('#perfil-contenido');
    if (!sinSesion || !contenido) return;
    const datos = MENSAJES_SIN_SESION[tipo] || MENSAJES_SIN_SESION['sin-sesion'];
    document.querySelector('#perfil-sin-sesion-titulo').textContent = datos.titulo;
    document.querySelector('#perfil-sin-sesion-texto').textContent = datos.texto;
    const acciones = sinSesion.querySelector('.panel-acciones');
    if (acciones) acciones.hidden = !datos.acciones;
    sinSesion.dataset.motivo = tipo;
    sinSesion.hidden = false;
    contenido.hidden = true;
    usuarioActual = null;
    pedidos = [];
}

function mostrarContenido() {
    const sinSesion = document.querySelector('#perfil-sin-sesion');
    const contenido = document.querySelector('#perfil-contenido');
    if (sinSesion) sinSesion.hidden = true;
    if (contenido) contenido.hidden = false;
}

// ---------------------------------------------------------------- pestañas

function activarPestana(nombre, { enfocar = false } = {}) {
    if (!PESTANAS.includes(nombre)) return;
    pestanaActiva = nombre;
    PESTANAS.forEach((pestana) => {
        const boton = document.querySelector(`#pestana-${pestana}`);
        const panel = document.querySelector(`#panel-${pestana}`);
        const activa = pestana === nombre;
        if (boton) {
            boton.setAttribute('aria-selected', String(activa));
            boton.tabIndex = activa ? 0 : -1;
            if (activa && enfocar) boton.focus();
        }
        if (panel) panel.hidden = !activa;
    });
}

function conectarPestanas() {
    const lista = document.querySelector('.panel-pestanas');
    if (!lista || lista.dataset.perfilApiConectado) return;
    lista.dataset.perfilApiConectado = 'true';

    lista.addEventListener('click', (evento) => {
        const boton = evento.target.closest('[data-pestana]');
        if (boton) activarPestana(boton.dataset.pestana);
    });

    // flechas, inicio y fin mueven la selección como en cualquier lista de pestañas
    lista.addEventListener('keydown', (evento) => {
        const indice = PESTANAS.indexOf(pestanaActiva);
        let nuevo = -1;
        if (evento.key === 'ArrowRight') nuevo = (indice + 1) % PESTANAS.length;
        if (evento.key === 'ArrowLeft') nuevo = (indice - 1 + PESTANAS.length) % PESTANAS.length;
        if (evento.key === 'Home') nuevo = 0;
        if (evento.key === 'End') nuevo = PESTANAS.length - 1;
        if (nuevo === -1) return;
        evento.preventDefault();
        activarPestana(PESTANAS[nuevo], { enfocar: true });
    });

    const inicial = new URLSearchParams(window.location.search).get('seccion');
    activarPestana(PESTANAS.includes(inicial) ? inicial : pestanaActiva);
}

// ---------------------------------------------------------------- contacto (solo datos reales de contactoConfig.js)

function enlaceDeContacto(mensaje) {
    if (/^\d{8,15}$/.test(CONTACTO.whatsapp)) {
        return { url: `https://wa.me/${CONTACTO.whatsapp}?text=${encodeURIComponent(mensaje)}`, canal: 'whatsapp' };
    }
    if (CONTACTO.correo) {
        return { url: `mailto:${CONTACTO.correo}?subject=${encodeURIComponent('Consulta sobre mi pedido')}&body=${encodeURIComponent(mensaje)}`, canal: 'correo' };
    }
    return null;
}

function pintarEnlaceAyuda() {
    const enlace = document.querySelector('#panel-ayuda-enlace');
    if (!enlace) return;
    const contacto = enlaceDeContacto('Hola, necesito ayuda con mi pedido.');
    if (!contacto) {
        enlace.hidden = true;
        return;
    }
    enlace.href = contacto.url;
    enlace.hidden = false;
    enlace.setAttribute('aria-label', `Conversemos por ${contacto.canal === 'whatsapp' ? 'WhatsApp' : 'correo'}`);
    enlace.replaceChildren('Conversemos', icono('bi bi-arrow-up-right'));
}

// ---------------------------------------------------------------- libros de un pedido

function obtenerLibroCatalogo(detalle) {
    const anidado = detalle.libro || detalle.producto || {};
    const idLibro = detalle.idLibro ?? detalle.id_libro ?? detalle.libroId ?? detalle.libro_id
        ?? anidado.idLibro ?? anidado.id_libro ?? anidado.id;
    return { idLibro, libro: librosCatalogo.find((item) => String(item.id) === String(idLibro)) };
}

/** Une lo que trae el pedido con lo que se conoce del catálogo para pintar un libro. */
function datosDeLibro(detalle) {
    const anidado = detalle.libro || detalle.producto || {};
    const { idLibro, libro } = obtenerLibroCatalogo(detalle);
    const precio = detalle.precioUnitario ?? detalle.precio_unitario ?? detalle.valorUnitario
        ?? detalle.precioPorUnidad ?? detalle.precio ?? anidado.precio ?? libro?.precio;
    return {
        idLibro,
        enCatalogo: libro,
        nombre: detalle.titulo || detalle.nombre || detalle.tituloLibro || detalle.nombreLibro
            || anidado.titulo || anidado.nombre || libro?.nombre || 'Libro sin título',
        autor: detalle.autor || anidado.autor || libro?.autor || '',
        imagen: detalle.imagenUrl || detalle.imagen || anidado.imagenUrl || libro?.imagen || '',
        cantidad: Math.max(1, Number(detalle.cantidad) || 1),
        precio: Number(precio) || 0
    };
}

function librosDelPedido(pedido) {
    return normalizarLista(pedido.detalles || pedido.productos);
}

function contarUnidades(pedido) {
    return librosDelPedido(pedido).reduce((suma, libro) => suma + (Number(libro.cantidad) || 1), 0);
}

function crearPortada(clase, imagen, titulo) {
    if (imagen) {
        const portada = elemento('img', clase);
        portada.src = imagen;
        portada.alt = `Portada de ${titulo}`;
        portada.loading = 'lazy';
        // una imagen rota se cambia por el recuadro vacío para no dejar el ícono de error
        portada.addEventListener('error', () => {
            const vacia = elemento('span', `${clase} panel-portada-vacia`);
            vacia.setAttribute('role', 'img');
            vacia.setAttribute('aria-label', `Sin portada: ${titulo}`);
            portada.replaceWith(vacia);
        }, { once: true });
        return portada;
    }
    const vacia = elemento('span', `${clase} panel-portada-vacia`);
    vacia.setAttribute('role', 'img');
    vacia.setAttribute('aria-label', `Sin portada: ${titulo}`);
    return vacia;
}

// ---------------------------------------------------------------- resumen y saludo

/** Reparte la cifra entre las dos páginas del libro: un dígito a la izquierda y el resto a la derecha. */
function pintarCifra(selector, cifra) {
    const nodo = document.querySelector(selector);
    if (!nodo) return;
    const mitad = Math.floor(cifra.length / 2);
    nodo.replaceChildren(elemento('span', '', cifra.slice(0, mitad)), elemento('span', '', cifra.slice(mitad)));
}

function pintarResumen() {
    const vigentes = pedidos.filter((pedido) => normalizarEstado(pedido.estado).valor !== 'cancelado');
    const enCamino = pedidos.filter((pedido) => normalizarEstado(pedido.estado).valor === 'en_camino').length;
    const libros = vigentes.reduce((suma, pedido) => suma + contarUnidades(pedido), 0);
    pintarCifra('#panel-total-pedidos', dosDigitos(pedidos.length));
    pintarCifra('#panel-en-camino', dosDigitos(enCamino));
    pintarCifra('#panel-libros', dosDigitos(libros));
}

function pintarSaludo(texto) {
    const saludo = document.querySelector('#panel-saludo');
    if (saludo) saludo.replaceChildren(...[].concat(texto));
}

function saludoDeLaCuenta() {
    const nombre = usuarioActual?.nombres || 'Lector';
    return [elemento('strong', '', nombre), ', aquí están sus historias: las que ya llegaron y las que vienen en camino.'];
}

// ---------------------------------------------------------------- Mis pedidos

function crearCelda(etiqueta, clase) {
    const celda = elemento('div', `panel-celda ${clase || ''}`.trim());
    celda.append(elemento('span', 'panel-etiqueta', etiqueta));
    return celda;
}

function crearDetalle(pedido, estado) {
    const detalle = elemento('div', 'panel-detalle');
    detalle.id = `panel-detalle-${pedido.idPedido}`;
    detalle.hidden = !pedidosAbiertos.has(String(pedido.idPedido));

    // libros del pedido
    const libros = elemento('div', 'panel-detalle-libros');
    const unidades = contarUnidades(pedido);
    const cantidadTexto = unidades === 1 ? 'una historia' : `${NUMEROS[unidades] || unidades} historias`;
    const frase = unidades === 1 ? estado.detalleUno : estado.detalle;
    libros.append(elemento('p', 'panel-detalle-titulo', `${cantidadTexto.charAt(0).toUpperCase()}${cantidadTexto.slice(1)} ${frase}`));

    const lista = elemento('ul', 'panel-detalle-lista');
    librosDelPedido(pedido).forEach((detalleLibro) => {
        const libro = datosDeLibro(detalleLibro);
        const item = elemento('li', 'panel-detalle-libro');
        const datos = elemento('div', 'panel-detalle-datos');
        datos.append(elemento('strong', '', libro.nombre), elemento('span', '', libro.autor));
        item.append(
            crearPortada('panel-detalle-portada', libro.imagen, libro.nombre),
            datos,
            elemento('span', 'panel-detalle-cantidad', `${libro.cantidad} × ${formatearPrecio(libro.precio)}`)
        );
        lista.append(item);
    });
    libros.append(lista);

    // entrega: datos de la cuenta (el pedido no guarda una copia de la dirección)
    const entrega = elemento('div', 'panel-detalle-entrega');
    entrega.append(elemento('p', 'panel-detalle-titulo', 'Dirección de entrega'));
    if (usuarioActual?.direccion) {
        entrega.append(elemento('p', 'panel-detalle-nombre', [usuarioActual.nombres, usuarioActual.apellidos].filter(Boolean).join(' ')));
        const lineas = elemento('p', 'panel-detalle-direccion');
        const ciudadTelefono = [usuarioActual.ciudad, usuarioActual.telefono ? `+57 ${usuarioActual.telefono}` : ''].filter(Boolean).join(' · ');
        lineas.append(usuarioActual.direccion, document.createElement('br'), ciudadTelefono);
        entrega.append(lineas);
        entrega.append(elemento('p', 'panel-detalle-nota', 'Según los datos actuales de su cuenta.'));
    } else {
        const aviso = elemento('p', 'panel-detalle-direccion', 'Aún no tiene una dirección de envío guardada. ');
        const enlace = elemento('button', 'panel-enlace-boton', 'Agréguela en Mi perfil');
        enlace.type = 'button';
        enlace.dataset.irPerfil = 'true';
        aviso.append(enlace);
        entrega.append(aviso);
    }
    const envio = Number(pedido.costoEnvio) > 0 ? `Envío: ${formatearPrecio(pedido.costoEnvio)} · ` : '';
    entrega.append(elemento('p', 'panel-detalle-fecha', `${envio}Pedido realizado el ${formatearFecha(fechaDelPedido(pedido))}`));

    const acciones = elemento('div', 'panel-detalle-acciones');
    const enCurso = ['pendiente', 'confirmado', 'preparando', 'en_camino'].includes(estado.valor);
    const contacto = enCurso
        ? enlaceDeContacto(`Hola, quisiera saber el estado de mi pedido ${numeroPedido(pedido)}.`)
        : null;
    if (contacto) {
        const seguimiento = elemento('a', 'panel-boton panel-boton-chico');
        seguimiento.href = contacto.url;
        seguimiento.target = '_blank';
        seguimiento.rel = 'noopener noreferrer';
        seguimiento.title = `Consultar el estado por ${contacto.canal === 'whatsapp' ? 'WhatsApp' : 'correo'}`;
        seguimiento.append('Ver seguimiento ', icono('bi bi-arrow-up-right'));
        acciones.append(seguimiento);
    }
    const repetir = elemento('button', 'panel-boton panel-boton-borde panel-boton-chico', 'Repetir pedido');
    repetir.type = 'button';
    repetir.dataset.repetir = String(pedido.idPedido);
    acciones.append(repetir);
    entrega.append(acciones);

    detalle.append(libros, entrega);
    return detalle;
}

function crearPedido(pedido) {
    const estado = normalizarEstado(pedido.estado);
    const id = String(pedido.idPedido);
    const abierto = pedidosAbiertos.has(id);
    const numero = numeroPedido(pedido);

    const item = elemento('li', 'panel-pedido');
    item.dataset.id = id;
    if (abierto) item.classList.add('panel-pedido-abierto');

    const fila = elemento('div', 'panel-pedido-fila');

    const celdaNumero = crearCelda('N.º pedido', 'panel-celda-numero');
    celdaNumero.append(elemento('strong', '', numero));

    const celdaFecha = crearCelda('Fecha');
    celdaFecha.append(formatearFecha(fechaDelPedido(pedido)));

    const celdaEstado = crearCelda('Estado');
    const pastilla = elemento('span', `panel-estado panel-estado-${estado.clave}`);
    const punto = elemento('i', 'panel-estado-punto');
    punto.setAttribute('aria-hidden', 'true');
    pastilla.append(punto, estado.texto);
    celdaEstado.append(pastilla);

    const celdaLibros = crearCelda('Libros', 'panel-celda-libros');
    const portadas = elemento('span', 'panel-portadas');
    const libros = librosDelPedido(pedido);
    libros.slice(0, 4).forEach((detalleLibro) => {
        const libro = datosDeLibro(detalleLibro);
        portadas.append(crearPortada('panel-portada', libro.imagen, libro.nombre));
    });
    if (libros.length > 4) portadas.append(elemento('span', 'panel-portadas-mas', `+${libros.length - 4}`));
    celdaLibros.append(portadas);

    const celdaTotal = crearCelda('Total COP', 'panel-celda-total');
    celdaTotal.append(elemento('strong', '', formatearPrecio(pedido.total)));

    const celdaDetalle = crearCelda('Detalle', 'panel-celda-detalle');
    const boton = elemento('button', 'panel-detalle-boton');
    boton.type = 'button';
    boton.dataset.detalle = id;
    boton.setAttribute('aria-expanded', String(abierto));
    boton.setAttribute('aria-controls', `panel-detalle-${id}`);
    boton.setAttribute('aria-label', `${abierto ? 'Ocultar' : 'Ver'} el detalle del pedido ${numero}`);
    boton.append(elemento('span', '', abierto ? 'Ocultar' : 'Ver detalle'), icono(`bi ${abierto ? 'bi-chevron-up' : 'bi-chevron-down'}`));
    celdaDetalle.append(boton);

    fila.append(celdaNumero, celdaFecha, celdaEstado, celdaLibros, celdaTotal, celdaDetalle);
    item.append(fila, crearDetalle(pedido, estado));
    return item;
}

/** Muestra carga, error o nada en el bloque de estado de Mis pedidos y oculta lo demás cuando hace falta. */
function estadoPedidos(tipo, error) {
    const bloque = document.querySelector('#panel-pedidos-estado');
    if (!bloque) return;
    const titulo = document.querySelector('#panel-pedidos-estado-titulo');
    const texto = document.querySelector('#panel-pedidos-estado-texto');
    const reintentar = document.querySelector('#panel-pedidos-reintentar');
    const ocultarTodo = tipo !== 'listo';

    bloque.hidden = tipo === 'listo';
    bloque.dataset.tipo = tipo;
    bloque.setAttribute('aria-busy', String(tipo === 'cargando'));
    if (tipo === 'cargando') {
        titulo.textContent = 'Buscando sus pedidos…';
        texto.textContent = 'Un momento, estamos abriendo su estantería.';
        reintentar.hidden = true;
    } else if (tipo === 'error') {
        titulo.textContent = 'No pudimos traer sus pedidos';
        texto.textContent = textoDeError(error);
        reintentar.hidden = false;
    }
    if (ocultarTodo) {
        ['#panel-pedidos-tabla', '#panel-pedidos-pie', '#panel-pedidos-vacio', '#panel-filtro'].forEach((selector) => {
            const nodo = document.querySelector(selector);
            if (nodo) nodo.hidden = true;
        });
    }
}

function dibujarPedidos() {
    const lista = document.querySelector('#panel-pedidos-lista');
    const tabla = document.querySelector('#panel-pedidos-tabla');
    const pie = document.querySelector('#panel-pedidos-pie');
    const vacio = document.querySelector('#panel-pedidos-vacio');
    const filtro = document.querySelector('#panel-filtro');
    const conteo = document.querySelector('#panel-pedidos-conteo');
    if (!lista || !tabla || !pie || !vacio || !filtro || !conteo) return;

    estadoPedidos('listo');
    pintarResumen();
    pintarSaludo(saludoDeLaCuenta());

    if (!detalleInicialAplicado && pedidos.length > 0) {
        pedidosAbiertos.add(String(pedidos[0].idPedido));
        detalleInicialAplicado = true;
    }

    const visibles = pedidos.filter((pedido) => filtroEstado === 'todos' || normalizarEstado(pedido.estado).valor === filtroEstado);

    filtro.hidden = pedidos.length === 0;
    tabla.hidden = visibles.length === 0;
    pie.hidden = pedidos.length === 0;
    vacio.hidden = visibles.length > 0;

    if (pedidos.length === 0) {
        document.querySelector('#panel-pedidos-vacio-titulo').textContent = 'Aún no tiene pedidos';
        document.querySelector('#panel-pedidos-vacio-texto').textContent =
            'Cuando haga su primera compra, su historia empieza a contarse aquí.';
        document.querySelector('#panel-pedidos-vacio-boton').hidden = false;
    } else if (visibles.length === 0) {
        document.querySelector('#panel-pedidos-vacio-titulo').textContent = 'Ningún pedido con ese estado';
        document.querySelector('#panel-pedidos-vacio-texto').textContent =
            'Pruebe con otro estado o vea todos sus pedidos.';
        document.querySelector('#panel-pedidos-vacio-boton').hidden = true;
    }

    lista.replaceChildren(...visibles.map(crearPedido));
    conteo.textContent = visibles.length === pedidos.length
        ? (pedidos.length === 1 ? 'Mostrando su único pedido' : `Mostrando sus ${pedidos.length} pedidos`)
        : `Mostrando ${visibles.length} de ${pedidos.length} pedidos`;
}

function alternarDetalle(boton) {
    const id = boton.dataset.detalle;
    const item = boton.closest('.panel-pedido');
    const detalle = item?.querySelector('.panel-detalle');
    if (!id || !item || !detalle) return;

    const abrir = detalle.hidden;
    detalle.hidden = !abrir;
    item.classList.toggle('panel-pedido-abierto', abrir);
    if (abrir) pedidosAbiertos.add(id); else pedidosAbiertos.delete(id);

    const numero = boton.getAttribute('aria-label').replace(/^(Ver|Ocultar) el detalle del pedido /, '');
    boton.setAttribute('aria-expanded', String(abrir));
    boton.setAttribute('aria-label', `${abrir ? 'Ocultar' : 'Ver'} el detalle del pedido ${numero}`);
    boton.querySelector('span').textContent = abrir ? 'Ocultar' : 'Ver detalle';
    boton.querySelector('i').className = `bi ${abrir ? 'bi-chevron-up' : 'bi-chevron-down'}`;
}

/** Vuelve a poner en el carrito los libros de un pedido anterior, respetando el stock actual. */
function repetirPedido(id) {
    const pedido = pedidos.find((item) => String(item.idPedido) === String(id));
    if (!pedido) return;

    const enCarrito = new Map(obtenerCarrito().map((item) => [String(item.id), Number(item.cantidad) || 0]));
    let agregados = 0;
    const agotados = [];
    const faltantes = [];
    librosDelPedido(pedido).forEach((detalleLibro) => {
        const libro = datosDeLibro(detalleLibro);
        const actual = libro.enCatalogo;
        if (!actual) {
            faltantes.push(libro.nombre);
            return;
        }
        const stock = normalizarStock(actual.stock);
        const yaEnCarrito = enCarrito.get(String(actual.id)) || 0;
        const hueco = stock === null ? Infinity : stock - yaEnCarrito;
        const cantidad = Math.min(libro.cantidad, hueco);
        if (cantidad <= 0) {
            agotados.push(libro.nombre);
            return;
        }
        const puestos = agregarAlCarrito({
            id: String(actual.id),
            nombre: actual.nombre,
            autor: actual.autor,
            precio: Number(actual.precio),
            stock,
            categoria: actual.categorias || actual.categoria || '',
            region: actual.region || '',
            imagen: actual.imagen || libro.imagen || ''
        }, cantidad);
        enCarrito.set(String(actual.id), yaEnCarrito + puestos);
        agregados += puestos;
        if (puestos < libro.cantidad) agotados.push(libro.nombre);
    });

    const numero = numeroPedido(pedido);
    if (agregados === 0) {
        mostrarModalMensaje(
            'No pudimos repetir el pedido',
            'Los libros de este pedido ya no tienen existencias o ya no están en el catálogo.',
            'error'
        );
        return;
    }
    let mensaje = `Agregamos ${agregados === 1 ? '1 libro' : `${agregados} libros`} del pedido ${numero} a su carrito.`;
    if (agotados.length > 0) mensaje += ` Sin existencias suficientes: ${agotados.join(', ')}.`;
    if (faltantes.length > 0) mensaje += ` Ya no está en el catálogo: ${faltantes.join(', ')}.`;
    mostrarModalMensaje('Pedido agregado al carrito', mensaje, 'success');
}

function conectarPedidos() {
    const panel = document.querySelector('#panel-pedidos');
    if (!panel || panel.dataset.perfilApiConectado) return;
    panel.dataset.perfilApiConectado = 'true';

    panel.addEventListener('click', (evento) => {
        const detalle = evento.target.closest('[data-detalle]');
        if (detalle) {
            alternarDetalle(detalle);
            return;
        }
        const repetir = evento.target.closest('[data-repetir]');
        if (repetir) {
            repetirPedido(repetir.dataset.repetir);
            return;
        }
        if (evento.target.closest('[data-ir-perfil]')) {
            activarPestana('perfil');
            document.querySelector('#perfil-campo-direccion')?.focus();
            return;
        }
        if (evento.target.closest('#panel-pedidos-reintentar')) {
            void cargarCuenta();
        }
    });

    document.querySelector('#panel-filtro-estado')?.addEventListener('change', (evento) => {
        filtroEstado = evento.target.value;
        dibujarPedidos();
    });
}

// ---------------------------------------------------------------- Mi perfil (formulario)

function mostrarError(campo, mensaje) {
    const entrada = document.querySelector(`#perfil-campo-${campo}`);
    const error = document.querySelector(`#perfil-error-${campo}`);
    if (!entrada || !error) return;
    error.textContent = mensaje;
    error.hidden = !mensaje;
    if (mensaje) entrada.setAttribute('aria-invalid', 'true'); else entrada.removeAttribute('aria-invalid');
}

function mostrarMensajeFormulario(texto, tipo) {
    const mensaje = document.querySelector('#perfil-mensaje');
    if (!mensaje) return;
    mensaje.hidden = !texto;
    mensaje.dataset.tipo = tipo || '';
    mensaje.replaceChildren();
    if (!texto) return;
    const iconos = { error: 'bi-exclamation-circle', info: 'bi-hourglass-split' };
    mensaje.append(icono(`bi ${iconos[tipo] || 'bi-check2'}`), ` ${texto}`);
}

function marcarChip(chip, activo) {
    chip.setAttribute('aria-pressed', String(activo));
    chip.querySelector('i').className = `bi ${activo ? 'bi-check2' : 'bi-plus'}`;
}

function crearChip(preferencia) {
    const chip = elemento('button', 'panel-chip');
    chip.type = 'button';
    chip.setAttribute('aria-pressed', 'false');
    chip.dataset.preferencia = preferencia;
    chip.append(icono('bi bi-plus'), elemento('span', '', preferencia));
    return chip;
}

function bloquearFormulario(bloqueado) {
    const formulario = document.querySelector('#perfil-formulario');
    if (!formulario) return;
    formulario.setAttribute('aria-busy', String(bloqueado));
    formulario.querySelectorAll('input, select, button').forEach((control) => { control.disabled = bloqueado; });
}

function llenarFormulario(usuario) {
    const formulario = document.querySelector('#perfil-formulario');
    if (!formulario || !usuario) return;

    formulario.elements.nombre.value = [usuario.nombres, usuario.apellidos].filter(Boolean).join(' ');
    formulario.elements.correo.value = usuario.correo || '';
    formulario.elements.celular.value = usuario.telefono || '';
    formulario.elements.direccion.value = usuario.direccion || '';

    // una ciudad guardada que no esté en la lista se agrega para no perderla
    const ciudad = usuario.ciudad || '';
    const selector = formulario.elements.ciudad;
    if (ciudad && ![...selector.options].some((opcion) => opcion.value === ciudad)) {
        selector.add(new Option(ciudad, ciudad));
    }
    selector.value = ciudad;

    // las preferencias guardadas que no tengan botón también se muestran, para no borrarlas al guardar
    const preferencias = Array.isArray(usuario.preferenciasLectoras) ? usuario.preferenciasLectoras : [];
    const contenedor = formulario.querySelector('.panel-chips');
    preferencias.forEach((preferencia) => {
        const existe = [...contenedor.querySelectorAll('.panel-chip')].some((chip) => chip.dataset.preferencia === preferencia);
        if (!existe) contenedor.append(crearChip(preferencia));
    });
    formulario.querySelectorAll('.panel-chip').forEach((chip) => {
        marcarChip(chip, preferencias.includes(chip.dataset.preferencia));
    });

    CAMPOS_FORMULARIO.forEach((campo) => mostrarError(campo, ''));
}

/** Conserva nombres y apellidos guardados si el texto no cambió; si cambió, parte las palabras por la mitad. */
function separarNombre(completo) {
    const anterior = [usuarioActual?.nombres, usuarioActual?.apellidos].filter(Boolean).join(' ');
    if (completo === anterior) return { nombres: usuarioActual.nombres, apellidos: usuarioActual.apellidos };
    const palabras = completo.split(/\s+/);
    const corte = Math.max(1, Math.floor(palabras.length / 2));
    return { nombres: palabras.slice(0, corte).join(' '), apellidos: palabras.slice(corte).join(' ') };
}

function validarFormulario(formulario) {
    const errores = {};
    const nombre = formulario.elements.nombre.value.trim().replace(/\s+/g, ' ');
    const correo = formulario.elements.correo.value.trim();
    const celular = formulario.elements.celular.value.trim();
    const ciudad = formulario.elements.ciudad.value;
    const direccion = formulario.elements.direccion.value.trim();

    if (nombre.split(' ').filter(Boolean).length < 2) errores.nombre = 'Escriba su nombre y su apellido.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) errores.correo = 'Escriba un correo electrónico válido.';
    if (!/^[0-9]{10}$/.test(celular)) errores.celular = 'Escriba los 10 números de su celular.';
    if (!ciudad) errores.ciudad = 'Elija su ciudad.';
    if (direccion.length < 5) errores.direccion = 'Escriba su dirección de envío.';

    return { errores, valores: { nombre, correo, celular, ciudad, direccion } };
}

/** Deja la sesión guardada y el menú de la cuenta con los datos nuevos. */
function sincronizarSesion(usuario) {
    try {
        const sesion = JSON.parse(localStorage.getItem(CLAVE_SESION));
        if (sesion && typeof sesion === 'object') {
            localStorage.setItem(CLAVE_SESION, JSON.stringify({
                ...sesion,
                nombre: usuario.nombres,
                apellido: usuario.apellidos,
                correo: usuario.correo,
                celular: usuario.telefono
            }));
        }
    } catch {
        // si la sesión guardada no se puede leer, el menú se actualizará en el próximo inicio de sesión
    }
    actualizarNavegacionAuth();
}

async function guardarFormulario(evento) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    if (!usuarioActual) return;

    const { errores, valores } = validarFormulario(formulario);
    CAMPOS_FORMULARIO.forEach((campo) => mostrarError(campo, errores[campo] || ''));
    mostrarMensajeFormulario('', '');

    const primerError = CAMPOS_FORMULARIO.find((campo) => errores[campo]);
    if (primerError) {
        mostrarMensajeFormulario('Revise los campos marcados para guardar.', 'error');
        document.querySelector(`#perfil-campo-${primerError}`)?.focus();
        return;
    }

    const preferenciasLectoras = [...formulario.querySelectorAll('.panel-chip[aria-pressed="true"]')]
        .map((chip) => chip.dataset.preferencia);
    const guardar = formulario.querySelector('[type="submit"]');
    guardar.disabled = true;
    mostrarMensajeFormulario('Guardando cambios…', 'info');
    try {
        const idUsuario = usuarioActual.idUsuario ?? usuarioActual.id;
        const actualizado = await pedir(`/api/usuarios/${encodeURIComponent(idUsuario)}`, {
            metodo: 'PUT',
            cuerpo: {
                ...separarNombre(valores.nombre),
                correo: valores.correo,
                telefono: valores.celular,
                ciudad: valores.ciudad,
                direccion: valores.direccion,
                preferenciasLectoras
            }
        });
        usuarioActual = { ...usuarioActual, ...(actualizado || {}) };
        sincronizarSesion(usuarioActual);
        llenarFormulario(usuarioActual);
        dibujarPedidos();
        mostrarMensajeFormulario('Cambios guardados. Su perfil está al día.', 'exito');
    } catch (error) {
        if (error.status === 401) return; // la vista ya cambió a "sesión vencida"
        if (error.status === 409) {
            mostrarError('correo', 'Ese correo ya está registrado con otra cuenta.');
            document.querySelector('#perfil-campo-correo')?.focus();
            mostrarMensajeFormulario('Revise los campos marcados para guardar.', 'error');
        } else if (error.status === 403) {
            mostrarMensajeFormulario('Su cuenta no tiene permiso para cambiar estos datos.', 'error');
        } else {
            mostrarMensajeFormulario(textoDeError(error), 'error');
        }
    } finally {
        guardar.disabled = false;
    }
}

function conectarFormulario() {
    const formulario = document.querySelector('#perfil-formulario');
    if (!formulario || formulario.dataset.perfilApiConectado) return;
    formulario.dataset.perfilApiConectado = 'true';

    formulario.addEventListener('submit', guardarFormulario);

    // al editar se limpia el aviso de guardado y el error del campo
    formulario.addEventListener('input', (evento) => {
        if (evento.target.name === 'celular') {
            evento.target.value = evento.target.value.replace(/\D/g, '').slice(0, 10);
        }
        if (evento.target.name) mostrarError(evento.target.name, '');
        mostrarMensajeFormulario('', '');
    });
    formulario.addEventListener('change', (evento) => {
        if (evento.target.name) mostrarError(evento.target.name, '');
    });

    formulario.querySelector('.panel-chips')?.addEventListener('click', (evento) => {
        const chip = evento.target.closest('.panel-chip');
        if (!chip) return;
        marcarChip(chip, chip.getAttribute('aria-pressed') !== 'true');
        mostrarMensajeFormulario('', '');
    });
}

// ---------------------------------------------------------------- Mis favoritos

function crearTarjetaFavorito(favorito) {
    const libro = librosCatalogo.find((item) => String(item.id) === String(favorito.id));
    const datos = libro || favorito;
    const nombre = datos.nombre || 'Libro sin título';
    const tarjeta = elemento('article', 'catalogo-producto-card');
    tarjeta.dataset.id = String(favorito.id);
    tarjeta.dataset.nombre = nombre;
    tarjeta.dataset.autor = datos.autor || '';
    tarjeta.dataset.precio = String(Number(datos.precio) || 0);
    tarjeta.dataset.stock = String(Number(datos.stock) || 0);
    // El stock real solo se conoce si el libro sigue en el catálogo del servidor.
    if (libro) {
        tarjeta.dataset.stock = String(Math.max(0, Math.floor(Number(libro.stock) || 0)));
        tarjeta.dataset.stockUnidades = tarjeta.dataset.stock;
    }

    const visual = elemento('div', 'catalogo-producto-visual');
    const portada = datos.imagen
        ? elemento('img', 'catalogo-producto-portada')
        : elemento('div', 'catalogo-producto-portada-vacia');
    if (datos.imagen) {
        portada.src = datos.imagen;
        portada.alt = `Portada de ${nombre}`;
        portada.loading = 'lazy';
    }
    const quitar = elemento('button', 'catalogo-producto-favorito activo');
    quitar.type = 'button';
    quitar.setAttribute('aria-pressed', 'true');
    quitar.setAttribute('aria-label', `Quitar ${nombre} de favoritos`);
    quitar.innerHTML = '<i class="bi bi-heart-fill" aria-hidden="true"></i>';
    visual.append(portada, quitar, elemento('div', 'catalogo-producto-base'));

    const informacion = elemento('div', 'catalogo-producto-info');
    informacion.append(
        elemento('h2', '', nombre),
        elemento('p', 'catalogo-producto-autor', datos.autor || '')
    );
    const compra = elemento('div', 'catalogo-producto-compra');
    compra.append(elemento('strong', '', `$${(Number(datos.precio) || 0).toLocaleString('es-CO')}`));
    const agregar = elemento('button', '');
    agregar.type = 'button';
    pintarBotonCarrito(agregar, libro ? libro.stock : undefined);
    compra.append(agregar);
    informacion.append(compra);
    tarjeta.append(visual, informacion);
    return tarjeta;
}

function dibujarFavoritos() {
    const grid = document.querySelector('#perfil-favoritos-grid');
    const vacio = document.querySelector('#perfil-favoritos-vacio');
    const conteo = document.querySelector('#perfil-favoritos-conteo');
    if (!grid || !vacio || !conteo) return;
    const favoritos = obtenerFavoritos();
    grid.replaceChildren(...favoritos.map(crearTarjetaFavorito));
    grid.hidden = favoritos.length === 0;
    vacio.hidden = favoritos.length > 0;
    conteo.textContent = favoritos.length ? `${favoritos.length} libro(s) guardado(s)` : '';

    if (!grid.dataset.favoritosConectados) {
        grid.dataset.favoritosConectados = 'true';
        grid.addEventListener('click', (evento) => {
            const tarjeta = evento.target.closest('.catalogo-producto-card[data-id]');
            if (!tarjeta) return;
            if (evento.target.closest('.catalogo-producto-favorito')) {
                alternarFavorito({
                    id: tarjeta.dataset.id,
                    nombre: tarjeta.dataset.nombre,
                    autor: tarjeta.dataset.autor,
                    precio: tarjeta.dataset.precio
                });
                dibujarFavoritos();
            }
            // El botón de carrito lo atiende el manejador único de carrito.js.
        });
    }
}

async function cargarCatalogo() {
    try {
        librosCatalogo = await obtenerLibrosApi();
    } catch (error) {
        console.warn('Se mostrarán los favoritos y los pedidos sin datos del catálogo:', error);
        librosCatalogo = [];
    }
}

// ---------------------------------------------------------------- carga de la cuenta

/** Si el servidor aún no manda los libros dentro del pedido, se piden aparte (servidores anteriores). */
async function completarDetalles(lista) {
    return Promise.all(lista.map(async (pedido) => {
        if (Array.isArray(pedido.detalles) || Array.isArray(pedido.productos)) return pedido;
        const id = pedido.idPedido ?? pedido.id;
        if (id === undefined || id === null) return { ...pedido, detalles: [] };
        try {
            return { ...pedido, detalles: normalizarLista(await pedir(`/api/pedidos/${encodeURIComponent(id)}/detalles`)) };
        } catch {
            return { ...pedido, detalles: [] };
        }
    }));
}

function ordenarPedidos(lista) {
    return lista
        .map((pedido) => ({ ...pedido, idPedido: pedido.idPedido ?? pedido.id }))
        .sort((a, b) => (new Date(fechaDelPedido(b)) - new Date(fechaDelPedido(a))) || (Number(b.idPedido) - Number(a.idPedido)));
}

/** Una respuesta 401 o 403 cambia toda la vista; cualquier otro error se muestra en su sección. */
function esErrorDeAcceso(error) {
    if (error?.status === 401) {
        mostrarSinSesion('expirada');
        return true;
    }
    if (error?.status === 403) {
        mostrarSinSesion('sin-permiso');
        return true;
    }
    return false;
}

async function cargarCuenta() {
    if (!vistaActiva()) return;
    if (!hayToken()) {
        mostrarSinSesion('sin-sesion');
        return;
    }
    const carga = ++cargaVigente;
    const vigente = () => carga === cargaVigente && Boolean(vistaActiva());

    mostrarContenido();
    estadoPedidos('cargando');
    pintarSaludo('Cargando la información de su cuenta…');
    mostrarMensajeFormulario('', '');
    bloquearFormulario(true);
    const catalogo = cargarCatalogo();

    try {
        usuarioActual = await pedir('/api/auth/me');
    } catch (error) {
        if (!vigente() || esErrorDeAcceso(error)) return;
        pintarSaludo('No pudimos cargar su cuenta.');
        estadoPedidos('error', error);
        await catalogo;
        if (vigente()) dibujarFavoritos();
        return;
    }
    if (!vigente()) return;
    llenarFormulario(usuarioActual);
    bloquearFormulario(false);
    pintarSaludo(saludoDeLaCuenta());

    try {
        const idUsuario = usuarioActual.idUsuario ?? usuarioActual.id;
        const lista = normalizarLista(await pedir(`/api/pedidos?idUsuario=${encodeURIComponent(idUsuario)}`));
        const conDetalles = await completarDetalles(lista);
        await catalogo;
        if (!vigente()) return;
        pedidos = ordenarPedidos(conDetalles);
    } catch (error) {
        if (!vigente() || esErrorDeAcceso(error)) return;
        pedidos = [];
        pintarResumen();
        estadoPedidos('error', error);
        await catalogo;
        if (vigente()) dibujarFavoritos();
        return;
    }
    dibujarPedidos();
    dibujarFavoritos();
}

// ---------------------------------------------------------------- arranque

function conectarEventosGlobales() {
    if (eventosGlobalesConectados) return;
    eventosGlobalesConectados = true;

    // api.js avisa cuando el servidor rechaza el token; auth.js ya borró la sesión
    window.addEventListener('raton:sesion-expirada', () => {
        if (vistaActiva()) {
            cargaVigente += 1;
            mostrarSinSesion('expirada');
        }
    });

    // mantiene los favoritos al día si cambian en otra pestaña del navegador
    window.addEventListener('storage', (evento) => {
        if (evento.key?.startsWith(CLAVE_FAVORITOS) && vistaActiva() && usuarioActual) dibujarFavoritos();
    });
}

export function initPerfilApi() {
    if (!vistaActiva()) return;
    conectarEventosGlobales();
    // al volver a la página se parte de la primera pestaña y del filtro por defecto
    pestanaActiva = 'pedidos';
    filtroEstado = 'todos';
    pedidosAbiertos = new Set();
    detalleInicialAplicado = false;
    pedidos = [];
    usuarioActual = null;
    conectarPestanas();
    conectarPedidos();
    conectarFormulario();
    pintarEnlaceAyuda();
    void cargarCuenta();
}
