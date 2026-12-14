import { pedir, hayToken } from './api.js';
import { obtenerFavoritos, alternarFavorito } from './favoritosStorage.js';
import { obtenerLibrosApi } from './productosStorage.js';
<<<<<<< HEAD
import { pintarBotonCarrito } from './carrito.js';
=======
import { agregarAlCarrito, configurarBotonCarrito } from './carrito.js';
>>>>>>> origin/main

const PESTANAS = ['pedidos', 'perfil', 'favoritos'];
let usuarioActual = null;
let librosCatalogo = [];

function elemento(tag, clase, texto) {
    const nodo = document.createElement(tag);
    if (clase) nodo.className = clase;
    if (texto !== undefined) nodo.textContent = texto;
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

function obtenerLibroCatalogo(detalle) {
    const anidado = detalle.libro || detalle.producto || {};
    const idLibro = detalle.idLibro ?? detalle.id_libro ?? detalle.libroId ?? detalle.libro_id
        ?? anidado.idLibro ?? anidado.id_libro ?? anidado.id;
    return librosCatalogo.find((libro) => String(libro.id) === String(idLibro));
}

function obtenerNombreLibro(detalle, libroCatalogo) {
    const anidado = detalle.libro || detalle.producto || {};
    return detalle.titulo || detalle.nombre || detalle.tituloLibro || detalle.nombreLibro
        || detalle.nombre_libro || detalle.libroTitulo || anidado.titulo || anidado.nombre
        || libroCatalogo?.nombre || 'Libro';
}

function obtenerPrecioUnitario(detalle, libroCatalogo) {
    const anidado = detalle.libro || detalle.producto || {};
    const precio = detalle.precioUnitario ?? detalle.precio_unitario ?? detalle.valorUnitario
        ?? detalle.precioPorUnidad ?? detalle.precio ?? anidado.precio;
    return Number(precio ?? libroCatalogo?.precio) || 0;
}

function mensajeEstado(selector, texto, error = false) {
    const nodo = document.querySelector(selector);
    if (!nodo) return;
    nodo.textContent = texto;
    nodo.hidden = !texto;
    nodo.classList.toggle('text-danger', error);
}

function activarPestanas() {
    const barra = document.querySelector('.panel-pestanas');
    if (!barra || barra.dataset.perfilApiConectado) return;
    barra.dataset.perfilApiConectado = 'true';
    const seccionInicial = new URLSearchParams(window.location.search).get('seccion');
    if (PESTANAS.includes(seccionInicial)) {
        const botonInicial = barra.querySelector(`[data-pestana="${seccionInicial}"]`);
        if (botonInicial) {
            PESTANAS.forEach((nombre) => {
                const seleccionado = nombre === seccionInicial;
                document.querySelector(`#pestana-${nombre}`)?.setAttribute('aria-selected', String(seleccionado));
                const panel = document.querySelector(`#panel-${nombre}`);
                if (panel) panel.hidden = !seleccionado;
                const boton = barra.querySelector(`[data-pestana="${nombre}"]`);
                if (boton) boton.tabIndex = seleccionado ? 0 : -1;
            });
        }
    }
    barra.addEventListener('click', (evento) => {
        const boton = evento.target.closest('[data-pestana]');
        if (!boton || !PESTANAS.includes(boton.dataset.pestana)) return;
        PESTANAS.forEach((nombre) => {
            const seleccionado = nombre === boton.dataset.pestana;
            document.querySelector(`#pestana-${nombre}`)?.setAttribute('aria-selected', String(seleccionado));
            const panel = document.querySelector(`#panel-${nombre}`);
            if (panel) panel.hidden = !seleccionado;
            boton.tabIndex = seleccionado ? 0 : -1;
        });
    });
}

function llenarFormulario(usuario) {
    const form = document.querySelector('#perfil-formulario');
    if (!form || form.dataset.apiConectada) return;
    form.dataset.apiConectada = 'true';
    const nombres = form.elements.nombre;
    const correo = form.elements.correo;
    const telefono = form.elements.celular;
    if (nombres) nombres.value = [usuario.nombres, usuario.apellidos].filter(Boolean).join(' ');
    if (correo) correo.value = usuario.correo || '';
    if (telefono) telefono.value = usuario.telefono || '';

    // El contrato actual del backend no persiste dirección, ciudad ni preferencias.
    ['perfil-campo-ciudad', 'perfil-campo-direccion'].forEach((id) => {
        const campo = document.getElementById(id);
        if (campo) {
            campo.disabled = true;
            campo.required = false;
        }
    });
    document.querySelectorAll('[data-preferencia]').forEach((boton) => { boton.disabled = true; });
    const ayuda = form.querySelector('.panel-formulario-ayuda');
    if (ayuda) ayuda.textContent = 'El backend actualmente permite actualizar nombre, apellido, correo y teléfono.';

    form.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        if (!form.reportValidity()) return;
        const [nombresUsuario, ...apellidosUsuario] = String(nombres.value).trim().split(/\s+/);
        const guardar = form.querySelector('[type="submit"]');
        guardar.disabled = true;
        mensajeEstado('#perfil-mensaje', 'Guardando cambios…');
        try {
            const idUsuario = usuarioActual.idUsuario ?? usuarioActual.id;
            const actualizado = await pedir(`/api/usuarios/${encodeURIComponent(idUsuario)}`, {
                metodo: 'PUT',
                cuerpo: {
                    nombres: nombresUsuario,
                    apellidos: apellidosUsuario.join(' '),
                    correo: correo.value.trim(),
                    telefono: telefono.value.trim()
                }
            });
            usuarioActual = { ...usuarioActual, ...(actualizado || {}) };
            mensajeEstado('#perfil-mensaje', 'Sus datos se actualizaron correctamente.');
        } catch (error) {
            mensajeEstado('#perfil-mensaje', error.message || 'No se pudieron guardar los cambios.', true);
        } finally {
            guardar.disabled = false;
        }
    });
}

function mostrarPedidos(pedidos) {
    const lista = document.querySelector('#panel-pedidos-lista');
    const tabla = document.querySelector('#panel-pedidos-tabla');
    const pie = document.querySelector('#panel-pedidos-pie');
    const vacio = document.querySelector('#panel-pedidos-vacio');
    const filtro = document.querySelector('#panel-filtro');
    if (!lista) return;

    const ordenados = [...pedidos].sort((a, b) => new Date(b.fecha || b.fechaCreacion || 0) - new Date(a.fecha || a.fechaCreacion || 0));
    const enCamino = ordenados.filter((pedido) => /env[ií]o|camino|despach/i.test(pedido.estado || '')).length;
    const unidades = ordenados.reduce((total, pedido) => total + normalizarLista(pedido.detalles || pedido.productos).reduce((suma, libro) => suma + (Number(libro.cantidad) || 1), 0), 0);
    document.querySelector('#panel-total-pedidos').textContent = String(ordenados.length).padStart(2, '0');
    document.querySelector('#panel-en-camino').textContent = String(enCamino).padStart(2, '0');
    document.querySelector('#panel-libros').textContent = String(unidades).padStart(2, '0');
    const saludo = document.querySelector('#panel-saludo');
    if (saludo) saludo.textContent = `${usuarioActual?.nombres || 'Lector'}, aquí están sus pedidos.`;

    lista.replaceChildren(...ordenados.map((pedido) => {
        const fila = elemento('li', 'panel-pedido');
        const datos = elemento('div', 'panel-pedido-fila');
        const id = pedido.idPedido ?? pedido.id ?? '—';
        const fecha = pedido.fecha ?? pedido.fechaCreacion ?? pedido.fechaPedido;
        const partes = [
            ['N.º pedido', `#${id}`],
            ['Fecha', fecha ? new Date(fecha).toLocaleDateString('es-CO') : '—'],
            ['Estado', pedido.estado || 'Pendiente'],
            ['Libros', String(normalizarLista(pedido.detalles || pedido.productos).reduce((suma, libro) => suma + (Number(libro.cantidad) || 1), 0))],
            ['Total COP', `$${(Number(pedido.total) || 0).toLocaleString('es-CO')}`]
        ];
        partes.forEach(([label, value]) => {
            const celda = elemento('div', 'panel-celda');
            celda.append(elemento('span', 'panel-etiqueta', label), elemento('strong', '', value));
            datos.append(celda);
        });
        const libros = normalizarLista(pedido.detalles || pedido.productos);
        fila.append(datos);
        if (libros.length) {
            const detalle = elemento('div', 'panel-detalle-libros');
            detalle.append(elemento('strong', '', 'Libros del pedido'));
            const listaLibros = elemento('ul', 'panel-detalle-lista');
            libros.forEach((libro) => {
                const datosCatalogo = obtenerLibroCatalogo(libro);
                const nombre = obtenerNombreLibro(libro, datosCatalogo);
                const cantidad = Number(libro.cantidad) || 1;
                const precio = obtenerPrecioUnitario(libro, datosCatalogo);
                const entrada = elemento('li', 'panel-detalle-libro');
                const imagenUrl = libro.imagenUrl || libro.imagen || libro.libro?.imagenUrl || datosCatalogo?.imagen;
                if (imagenUrl) {
                    const portada = elemento('img', 'panel-detalle-portada');
                    portada.src = imagenUrl;
                    portada.alt = `Portada de ${nombre}`;
                    portada.loading = 'lazy';
                    entrada.append(portada);
                }
                entrada.append(elemento('span', '', `${nombre} · ${cantidad} × $${precio.toLocaleString('es-CO')}`));
                listaLibros.append(entrada);
            });
            detalle.append(listaLibros);
            fila.append(detalle);
        }
        return fila;
    }));
    const hayPedidos = ordenados.length > 0;
    if (tabla) tabla.hidden = !hayPedidos;
    if (pie) pie.hidden = !hayPedidos;
    if (filtro) filtro.hidden = !hayPedidos;
    if (vacio) vacio.hidden = hayPedidos;
    const conteo = document.querySelector('#panel-pedidos-conteo');
    if (conteo) conteo.textContent = hayPedidos ? `Mostrando ${ordenados.length} pedido(s)` : '';
}

function crearTarjetaFavorito(favorito) {
    const libro = librosCatalogo.find((item) => String(item.id) === String(favorito.id));
    const datos = libro || favorito;
    const nombre = datos.nombre || 'Libro sin título';
    const tarjeta = elemento('article', 'catalogo-producto-card');
    tarjeta.dataset.id = String(favorito.id);
    tarjeta.dataset.nombre = nombre;
    tarjeta.dataset.autor = datos.autor || '';
    tarjeta.dataset.precio = String(Number(datos.precio) || 0);
<<<<<<< HEAD
    // El stock solo se conoce si el libro sigue en el catálogo del servidor.
    if (libro) tarjeta.dataset.stockUnidades = String(Math.max(0, Math.floor(Number(libro.stock) || 0)));
=======
    tarjeta.dataset.stock = String(Number(datos.stock) || 0);
>>>>>>> origin/main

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
<<<<<<< HEAD
    pintarBotonCarrito(agregar, libro ? libro.stock : undefined);
=======
    configurarBotonCarrito(agregar, datos.stock);
>>>>>>> origin/main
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
    vacio.querySelector('h3').textContent = 'Aún no tiene libros favoritos';
    vacio.querySelector('p').textContent = 'Toque el corazón en cualquier libro del catálogo y aparecerá aquí.';
    const irCatalogo = vacio.querySelector('a');
    if (irCatalogo) irCatalogo.hidden = false;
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

async function cargarFavoritos() {
    try {
        librosCatalogo = await obtenerLibrosApi();
    } catch (error) {
        console.warn('Se mostrarán los favoritos sin datos del catálogo:', error);
        librosCatalogo = [];
    }
    dibujarFavoritos();
}

async function cargarCuenta() {
    const sinSesion = document.querySelector('#perfil-sin-sesion');
    const contenido = document.querySelector('#perfil-contenido');
    if (!sinSesion || !contenido) return;
    if (!hayToken()) {
        sinSesion.hidden = false;
        contenido.hidden = true;
        return;
    }

    sinSesion.hidden = true;
    contenido.hidden = false;
    await cargarFavoritos();
    const saludo = document.querySelector('#panel-saludo');
    if (saludo) saludo.textContent = 'Cargando la información de su cuenta…';
    try {
        usuarioActual = await pedir('/api/auth/me');
        llenarFormulario(usuarioActual);
        const pedidosBase = normalizarLista(await pedir('/api/pedidos'));
        const pedidos = await Promise.all(pedidosBase.map(async (pedido) => {
            if (pedido.detalles || pedido.productos) return pedido;
            const id = pedido.idPedido ?? pedido.id;
            if (id === undefined || id === null) return pedido;
            try {
                const detalles = await pedir(`/api/pedidos/${encodeURIComponent(id)}/detalles`);
                return { ...pedido, detalles: normalizarLista(detalles) };
            } catch {
                return pedido;
            }
        }));
        mostrarPedidos(pedidos);
    } catch (error) {
        if (saludo) saludo.textContent = error.message || 'No se pudo cargar su cuenta desde la API.';
        console.error('No se pudo cargar la cuenta desde la API:', error);
    }
}

export function initPerfilApi() {
    const vista = document.querySelector('#perfil');
    if (!vista) return;
    activarPestanas();
    void cargarCuenta();
}
