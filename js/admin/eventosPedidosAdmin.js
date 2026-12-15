/**
 * eventosPedidosAdmin.js - Admin · Pedidos
 * Lista todos los pedidos (GET /api/pedidos como admin), cambia su estado
 * (PATCH /api/pedidos/{id}/estado) y los elimina. Las cifras vienen de /api/admin/estadisticas.
 */
import { pedir } from '../api.js';
import {
    ESTADOS_PEDIDO, normalizarEstado, siguientesEstados, fechaDelPedido,
    formatearFecha, formatearPrecio, numeroPedido
} from '../pedidosFormato.js';
import { avisar, confirmarAdmin, mensajeDeError } from './uiAdmin.js';
import { cargarEstadoPedidos } from './estadisticasAdmin.js';

const PEDIDOS_POR_PAGINA = 10;
const ORDEN_FILTROS = ['pendiente', 'confirmado', 'preparando', 'en_camino', 'entregado', 'cancelado'];

function crear(etiqueta, clase, texto) {
    const el = document.createElement(etiqueta);
    if (clase) el.className = clase;
    if (texto !== undefined) el.textContent = texto;
    return el;
}

function normalizarTexto(texto) {
    return String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('es');
}

const idDe = (pedido) => String(pedido.idPedido ?? pedido.id);
const clienteDe = (pedido) => pedido.cliente || `Cliente #${pedido.idUsuario ?? '—'}`;

function ordenarRecientes(lista) {
    return [...lista].sort((a, b) => {
        const fa = new Date(fechaDelPedido(a)).getTime() || 0;
        const fb = new Date(fechaDelPedido(b)).getTime() || 0;
        return fb - fa || Number(b.idPedido) - Number(a.idPedido);
    });
}

export async function inicializarPedidosAdmin() {
    const tbody = document.querySelector('#tabla-pedidos');
    const formulario = document.querySelector('#form-estado');
    if (!tbody || !formulario) return;

    const selPedido = document.querySelector('#estado-pedido-id');
    const selEstado = document.querySelector('#estado-pedido-nuevo');
    const ayuda = document.querySelector('#estado-ayuda');
    const errorFormulario = document.querySelector('#form-estado-error');
    const botonGuardar = document.querySelector('#boton-guardar-estado');
    const botonLimpiar = document.querySelector('#boton-limpiar-estado');
    const buscador = document.querySelector('#buscar-pedido');
    const botonActualizar = document.querySelector('#boton-actualizar-pedidos');
    const contador = document.querySelector('#contador-pedidos');
    const filtros = document.querySelector('#filtros-pedidos');
    const paginacion = document.querySelector('#admin-paginas');

    let pedidos = [];
    let estadoLista = 'cargando'; // cargando | listo | error
    let errorLista = null;
    let filtro = 'todos';
    let busqueda = '';
    let pagina = 1;
    let guardando = false;
    const abiertos = new Set();

    /* ----- resumen y panel lateral ----- */

    async function actualizarCifras() {
        const datos = await cargarEstadoPedidos();
        const ventasDia = document.querySelector('#metrica-ventas-dia');
        const pendientes = document.querySelector('#metrica-pendientes');
        const ventasMes = document.querySelector('#metrica-ventas-mes');
        if (!datos) {
            [ventasDia, pendientes, ventasMes].forEach((el) => { el.textContent = '—'; });
            return;
        }
        const p = datos.pedidos || {};
        const cuenta = (k) => Number(p.porEstado?.[k]) || 0;
        ventasDia.textContent = formatearPrecio(p.ventasHoy);
        ventasMes.textContent = formatearPrecio(p.ventasMes);
        pendientes.textContent = String(cuenta('pendiente') + cuenta('confirmado') + cuenta('preparando'));
    }

    /* ----- formulario de estado ----- */

    function limpiarErrores() {
        errorFormulario.hidden = true;
        errorFormulario.textContent = '';
        formulario.querySelectorAll('[data-error-de]').forEach((p) => { p.hidden = true; p.textContent = ''; });
        formulario.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
    }

    function errorDeCampo(nombre, mensaje) {
        formulario.elements[nombre]?.setAttribute('aria-invalid', 'true');
        const aviso = formulario.querySelector(`[data-error-de="${nombre}"]`);
        if (aviso) { aviso.textContent = mensaje; aviso.hidden = false; }
    }

    /** Pedidos a los que todavía se les puede cambiar el estado. */
    function pedidosEditables() {
        return ordenarRecientes(pedidos).filter((p) => siguientesEstados(p.estado).length > 0);
    }

    function pintarOpcionesPedido(seleccionar = '') {
        selPedido.replaceChildren();
        const base = crear('option', '', pedidosEditables().length ? 'Seleccionar pedido' : 'No hay pedidos para actualizar');
        base.value = '';
        base.disabled = true;
        base.selected = true;
        selPedido.appendChild(base);
        pedidosEditables().forEach((p) => {
            const op = crear('option', '', `${numeroPedido(p)} · ${clienteDe(p)} · ${normalizarEstado(p.estado).texto}`);
            op.value = idDe(p);
            selPedido.appendChild(op);
        });
        if (seleccionar && [...selPedido.options].some((o) => o.value === String(seleccionar))) selPedido.value = String(seleccionar);
        pintarOpcionesEstado();
    }

    function pintarOpcionesEstado() {
        selEstado.replaceChildren();
        const pedido = pedidos.find((p) => idDe(p) === selPedido.value);
        const base = crear('option', '', 'Seleccionar estado');
        base.value = '';
        base.disabled = true;
        base.selected = true;
        selEstado.appendChild(base);
        if (!pedido) {
            selEstado.disabled = true;
            ayuda.textContent = 'Selecciona un pedido y el estado que quieres asignarle.';
            return;
        }
        const permitidos = siguientesEstados(pedido.estado);
        permitidos.forEach((clave) => {
            const op = crear('option', '', ESTADOS_PEDIDO[clave].texto);
            op.value = clave;
            selEstado.appendChild(op);
        });
        selEstado.disabled = false;
        const actual = normalizarEstado(pedido.estado).texto;
        ayuda.textContent = `Ahora está «${actual}». Solo puede pasar a: ${permitidos.map((c) => ESTADOS_PEDIDO[c].texto).join(' o ')}.`;
    }

    function actualizarAyudaCancelar() {
        if (selEstado.value === 'cancelado') {
            ayuda.textContent = 'Al cancelar, los libros del pedido vuelven al inventario. Esta acción no se puede deshacer.';
        } else if (selPedido.value) {
            const pedido = pedidos.find((p) => idDe(p) === selPedido.value);
            if (pedido) {
                const permitidos = siguientesEstados(pedido.estado);
                ayuda.textContent = `Ahora está «${normalizarEstado(pedido.estado).texto}». Solo puede pasar a: ${permitidos.map((c) => ESTADOS_PEDIDO[c].texto).join(' o ')}.`;
            }
        }
    }

    function seleccionarParaActualizar(pedido) {
        limpiarErrores();
        pintarOpcionesPedido(idDe(pedido));
        formulario.scrollIntoView({ behavior: 'smooth', block: 'center' });
        selEstado.focus({ preventScroll: true });
    }

    function bloquear(bloqueado) {
        guardando = bloqueado;
        botonGuardar.disabled = bloqueado;
        botonLimpiar.disabled = bloqueado;
        botonGuardar.textContent = bloqueado ? 'Actualizando…' : 'Actualizar estado';
        formulario.setAttribute('aria-busy', String(bloqueado));
    }

    selPedido.addEventListener('change', () => { limpiarErrores(); pintarOpcionesEstado(); });
    selEstado.addEventListener('change', () => { limpiarErrores(); actualizarAyudaCancelar(); });
    formulario.addEventListener('reset', () => {
        limpiarErrores();
        setTimeout(() => pintarOpcionesPedido(), 0);
    });

    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        if (guardando) return;
        limpiarErrores();
        if (!selPedido.value) { errorDeCampo('pedido', 'Elige el pedido.'); selPedido.focus(); return; }
        if (!selEstado.value) { errorDeCampo('estado', 'Elige el nuevo estado.'); selEstado.focus(); return; }

        const pedido = pedidos.find((p) => idDe(p) === selPedido.value);
        const nuevo = selEstado.value;
        if (nuevo === 'cancelado') {
            const ok = await confirmarAdmin({
                titulo: 'Cancelar pedido',
                mensaje: `Vas a cancelar ${numeroPedido(pedido)} de ${clienteDe(pedido)}. Los libros vuelven al inventario y el pedido ya no podrá cambiar de estado.`,
                textoConfirmar: 'Cancelar pedido',
                peligro: true
            });
            if (!ok) return;
        }

        bloquear(true);
        try {
            const actualizado = await pedir(`/api/pedidos/${encodeURIComponent(idDe(pedido))}/estado`, { metodo: 'PATCH', cuerpo: { estado: nuevo } });
            const i = pedidos.findIndex((p) => idDe(p) === idDe(pedido));
            if (i >= 0) pedidos[i] = { ...pedidos[i], ...(actualizado || {}), estado: actualizado?.estado ?? nuevo };
            bloquear(false);
            avisar(`${numeroPedido(pedido)} ahora está «${ESTADOS_PEDIDO[nuevo].texto}».`, 'exito');
            formulario.reset();
            pintarOpcionesPedido();
            renderizar();
            void actualizarCifras();
        } catch (error) {
            console.error('No se pudo cambiar el estado:', error);
            bloquear(false);
            if (error?.status === 401) return;
            errorFormulario.textContent = mensajeDeError(error, 'cambiar el estado de pedidos');
            errorFormulario.hidden = false;
            // si el pedido cambió o ya no existe, la lista local quedó vieja: se vuelve a pedir
            if (error?.status === 400 || error?.status === 404) await cargarPedidos({ conservarSeleccion: false });
        }
    });

    /* ----- tabla ----- */

    async function cargarPedidos() {
        estadoLista = 'cargando';
        errorLista = null;
        botonActualizar.disabled = true;
        renderizar();
        try {
            const respuesta = await pedir('/api/pedidos');
            pedidos = ordenarRecientes(Array.isArray(respuesta) ? respuesta : (respuesta?.content || []));
            estadoLista = 'listo';
        } catch (error) {
            console.error('No se pudieron cargar los pedidos:', error);
            estadoLista = 'error';
            errorLista = error;
        } finally {
            botonActualizar.disabled = false;
        }
        pintarOpcionesPedido(selPedido.value);
        renderizar();
    }

    function filtrados() {
        const consulta = normalizarTexto(busqueda.trim()).replace(/^#/, '');
        return pedidos.filter((p) => {
            if (filtro !== 'todos' && normalizarEstado(p.estado).valor !== filtro) return false;
            if (!consulta) return true;
            return [numeroPedido(p), idDe(p), p.cliente, p.correoCliente, p.ciudadCliente]
                .some((campo) => normalizarTexto(campo).includes(consulta));
        });
    }

    function pintarFiltros() {
        filtros.replaceChildren();
        const cuentas = { todos: pedidos.length };
        ORDEN_FILTROS.forEach((k) => { cuentas[k] = pedidos.filter((p) => normalizarEstado(p.estado).valor === k).length; });
        [['todos', 'Todos'], ...ORDEN_FILTROS.map((k) => [k, ESTADOS_PEDIDO[k].texto])].forEach(([clave, texto]) => {
            const boton = crear('button', `admin-filtro${filtro === clave ? ' admin-filtro-activo' : ''}`);
            boton.type = 'button';
            boton.dataset.filtroEstado = clave;
            boton.setAttribute('aria-pressed', String(filtro === clave));
            boton.append(texto, crear('span', 'admin-filtro-cuenta', String(cuentas[clave])));
            filtros.appendChild(boton);
        });
    }

    function filaMensaje(contenido, clase) {
        const fila = crear('tr', 'admin-fila-mensaje');
        const celda = crear('td', clase);
        celda.colSpan = 7;
        if (typeof contenido === 'string') celda.textContent = contenido; else celda.append(...contenido);
        fila.appendChild(celda);
        return fila;
    }

    function botonAccion(texto, icono, accion, pedido, { clase = '', deshabilitado = false, titulo = '' } = {}) {
        const b = crear('button', `admin-accion ${clase}`.trim());
        b.type = 'button';
        b.dataset.accionPedido = accion;
        b.dataset.idPedido = idDe(pedido);
        const i = crear('i', `bi ${icono}`);
        i.setAttribute('aria-hidden', 'true');
        b.append(i, ` ${texto}`);
        b.setAttribute('aria-label', `${texto}: ${numeroPedido(pedido)}`);
        if (accion === 'ver') {
            b.setAttribute('aria-expanded', String(abiertos.has(idDe(pedido))));
            b.setAttribute('aria-controls', `pedido-detalle-${idDe(pedido)}`);
        }
        if (accion === 'eliminar') { b.replaceChildren(i); b.title = `Eliminar ${numeroPedido(pedido)}`; }
        b.disabled = deshabilitado;
        if (titulo) b.title = titulo;
        return b;
    }

    function miniaturas(pedido) {
        const celda = crear('td');
        const items = Array.isArray(pedido.detalles) ? pedido.detalles : [];
        if (items.length === 0) { celda.appendChild(crear('span', 'admin-sin-dato', '—')); return celda; }
        const grupo = crear('div', 'admin-miniaturas');
        items.slice(0, 3).forEach((it) => {
            if (it.imagenUrl) {
                const img = document.createElement('img');
                img.className = 'admin-miniatura admin-miniatura-chica';
                img.src = it.imagenUrl;
                img.alt = it.titulo || 'Libro del pedido';
                img.title = `${it.titulo || 'Libro'} × ${it.cantidad}`;
                img.loading = 'lazy';
                grupo.appendChild(img);
            } else {
                const vacio = crear('span', 'admin-miniatura admin-miniatura-chica admin-miniatura-vacia');
                vacio.innerHTML = '<i class="bi bi-book" aria-hidden="true"></i>';
                vacio.title = it.titulo || 'Libro';
                grupo.appendChild(vacio);
            }
        });
        if (items.length > 3) grupo.appendChild(crear('span', 'admin-mas-libros', `+${items.length - 3}`));
        celda.appendChild(grupo);
        return celda;
    }

    function filaDetalle(pedido) {
        const fila = crear('tr', 'admin-fila-detalle');
        fila.id = `pedido-detalle-${idDe(pedido)}`;
        const celda = crear('td');
        celda.colSpan = 7;
        const items = Array.isArray(pedido.detalles) ? pedido.detalles : [];

        const datos = crear('dl', 'admin-detalle-datos');
        [['Cliente', clienteDe(pedido)], ['Correo', pedido.correoCliente || '—'], ['Ciudad', pedido.ciudadCliente || '—']].forEach(([k, v]) => {
            const grupo = crear('div');
            grupo.append(crear('dt', '', k), crear('dd', '', v));
            datos.appendChild(grupo);
        });
        celda.appendChild(datos);

        if (items.length === 0) {
            celda.appendChild(crear('p', 'admin-sin-dato', 'Este pedido no trae el detalle de libros.'));
        } else {
            const tabla = crear('table', 'admin-detalle-tabla');
            const cabeza = crear('thead');
            const fh = crear('tr');
            ['Libro', 'Cant.', 'Precio', 'Subtotal'].forEach((t) => { const th = crear('th', '', t); th.scope = 'col'; fh.appendChild(th); });
            cabeza.appendChild(fh);
            const cuerpo = crear('tbody');
            items.forEach((it) => {
                const f = crear('tr');
                const c1 = crear('td');
                c1.append(crear('strong', '', it.titulo || it.idLibro), crear('span', '', it.autor || ''));
                f.append(c1, crear('td', '', String(it.cantidad)), crear('td', '', formatearPrecio(it.precioUnitario)),
                    crear('td', '', formatearPrecio(Number(it.precioUnitario) * Number(it.cantidad))));
                cuerpo.appendChild(f);
            });
            tabla.append(cabeza, cuerpo);
            celda.appendChild(tabla);
        }

        const totales = crear('dl', 'admin-detalle-totales');
        [['Subtotal', pedido.subtotal], ['Envío', pedido.costoEnvio], ['Total', pedido.total]].forEach(([k, v]) => {
            const grupo = crear('div', k === 'Total' ? 'admin-detalle-total' : '');
            grupo.append(crear('dt', '', k), crear('dd', '', Number(v) === 0 && k === 'Envío' ? 'Gratis' : formatearPrecio(v)));
            totales.appendChild(grupo);
        });
        celda.appendChild(totales);
        fila.appendChild(celda);
        return fila;
    }

    function filaDePedido(pedido) {
        const estado = normalizarEstado(pedido.estado);
        const fila = crear('tr');
        fila.appendChild(crear('td', 'admin-celda-id', numeroPedido(pedido)));

        const cCliente = crear('td', 'admin-celda-nombre');
        cCliente.append(crear('strong', '', clienteDe(pedido)), crear('span', '', pedido.ciudadCliente || ''));
        fila.appendChild(cCliente);

        fila.appendChild(crear('td', 'admin-celda-fecha', formatearFecha(fechaDelPedido(pedido))));

        const cEstado = crear('td');
        cEstado.appendChild(crear('span', `admin-pastilla admin-estado-${estado.clave}`, estado.texto));
        fila.appendChild(cEstado);

        fila.appendChild(miniaturas(pedido));
        fila.appendChild(crear('td', 'admin-celda-precio', formatearPrecio(pedido.total)));

        const cAcc = crear('td');
        const grupo = crear('div', 'admin-acciones');
        const terminado = siguientesEstados(pedido.estado).length === 0;
        grupo.append(
            botonAccion('Ver detalle', abiertos.has(idDe(pedido)) ? 'bi-eye-slash' : 'bi-eye', 'ver', pedido),
            botonAccion('Actualizar', 'bi-arrow-repeat', 'actualizar', pedido, {
                deshabilitado: terminado,
                titulo: terminado ? `Un pedido ${estado.texto.toLowerCase()} ya no admite cambios.` : ''
            }),
            botonAccion('Eliminar', 'bi-trash3', 'eliminar', pedido, { clase: 'admin-accion-peligro' })
        );
        cAcc.appendChild(grupo);
        fila.appendChild(cAcc);
        return fila;
    }

    function pintarPaginacion(total) {
        paginacion.replaceChildren();
        if (total <= 1) return;
        const agregar = (texto, destino, { activo = false, desactivado = false, etiqueta = '' } = {}) => {
            const li = crear('li');
            const b = crear('button', `admin-pagina${activo ? ' admin-pagina-activa' : ''}`, texto);
            b.type = 'button';
            b.dataset.paginaAdmin = destino;
            b.disabled = desactivado;
            if (etiqueta) b.setAttribute('aria-label', etiqueta);
            if (activo) b.setAttribute('aria-current', 'page');
            li.appendChild(b);
            paginacion.appendChild(li);
        };
        agregar('Anterior', pagina - 1, { desactivado: pagina === 1 });
        for (let n = 1; n <= total; n += 1) agregar(String(n), n, { activo: n === pagina, etiqueta: `Página ${n}` });
        agregar('Siguiente', pagina + 1, { desactivado: pagina === total });
    }

    function renderizar() {
        tbody.replaceChildren();
        tbody.closest('table').setAttribute('aria-busy', String(estadoLista === 'cargando'));

        if (estadoLista === 'cargando') {
            contador.textContent = '…';
            filtros.replaceChildren();
            tbody.appendChild(filaMensaje('Cargando pedidos…', 'admin-mensaje-carga'));
            pintarPaginacion(0);
            return;
        }
        if (estadoLista === 'error') {
            contador.textContent = '—';
            filtros.replaceChildren();
            const texto = crear('span', '', mensajeDeError(errorLista, 'ver los pedidos'));
            texto.setAttribute('role', 'alert');
            const contenido = [texto];
            if (![401, 403].includes(Number(errorLista?.status))) {
                const r = crear('button', 'admin-boton admin-boton-dorado admin-boton-chico', 'Reintentar');
                r.type = 'button';
                r.dataset.reintentar = 'pedidos';
                contenido.push(r);
            }
            tbody.appendChild(filaMensaje(contenido, 'admin-mensaje-error'));
            pintarPaginacion(0);
            return;
        }

        contador.textContent = `${pedidos.length} ${pedidos.length === 1 ? 'pedido' : 'pedidos'}`;
        pintarFiltros();
        const lista = filtrados();
        if (lista.length === 0) {
            tbody.appendChild(filaMensaje(
                pedidos.length === 0 ? 'Todavía no hay pedidos. Aparecerán aquí cuando los clientes compren.' : 'Ningún pedido coincide con tu búsqueda o filtro.',
                'admin-mensaje-vacio'
            ));
            pintarPaginacion(0);
            return;
        }
        const total = Math.max(1, Math.ceil(lista.length / PEDIDOS_POR_PAGINA));
        pagina = Math.min(Math.max(1, pagina), total);
        const inicio = (pagina - 1) * PEDIDOS_POR_PAGINA;
        lista.slice(inicio, inicio + PEDIDOS_POR_PAGINA).forEach((p) => {
            tbody.appendChild(filaDePedido(p));
            if (abiertos.has(idDe(p))) tbody.appendChild(filaDetalle(p));
        });
        pintarPaginacion(total);
    }

    /* ----- acciones ----- */

    async function eliminar(pedido) {
        const ok = await confirmarAdmin({
            titulo: 'Eliminar pedido',
            mensaje: `Vas a eliminar ${numeroPedido(pedido)} de ${clienteDe(pedido)}. Si aún no estaba entregado ni cancelado, los libros vuelven al inventario. No se puede deshacer.`,
            textoConfirmar: 'Eliminar pedido',
            peligro: true
        });
        if (!ok) return;
        try {
            await pedir(`/api/pedidos/${encodeURIComponent(idDe(pedido))}`, { metodo: 'DELETE' });
        } catch (error) {
            console.error('No se pudo eliminar el pedido:', error);
            if (error?.status === 404) { avisar('Ese pedido ya no existe. Actualicé la lista.', 'info'); await cargarPedidos(); return; }
            if (error?.status !== 401) avisar(mensajeDeError(error, 'eliminar el pedido'), 'error');
            return;
        }
        pedidos = pedidos.filter((p) => idDe(p) !== idDe(pedido));
        abiertos.delete(idDe(pedido));
        avisar(`Eliminaste ${numeroPedido(pedido)}.`, 'exito');
        pintarOpcionesPedido(selPedido.value);
        renderizar();
        void actualizarCifras();
    }

    /* ----- eventos ----- */

    buscador?.addEventListener('input', (e) => { busqueda = e.target.value; pagina = 1; renderizar(); });

    filtros.addEventListener('click', (e) => {
        const b = e.target.closest('[data-filtro-estado]');
        if (!b) return;
        filtro = b.dataset.filtroEstado;
        pagina = 1;
        renderizar();
        filtros.querySelector('[aria-pressed="true"]')?.focus();
    });

    paginacion.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pagina-admin]');
        if (!b || b.disabled) return;
        pagina = Number(b.dataset.paginaAdmin);
        renderizar();
        document.querySelector('#admin-lista-titulo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    botonActualizar.addEventListener('click', () => { void Promise.all([cargarPedidos(), actualizarCifras()]); });

    tbody.addEventListener('click', (e) => {
        if (e.target.closest('[data-reintentar]')) { void cargarPedidos(); return; }
        const b = e.target.closest('[data-accion-pedido]');
        if (!b || b.disabled) return;
        const pedido = pedidos.find((p) => idDe(p) === b.dataset.idPedido);
        if (!pedido) return;
        const accion = b.dataset.accionPedido;
        if (accion === 'ver') {
            if (abiertos.has(idDe(pedido))) abiertos.delete(idDe(pedido)); else abiertos.add(idDe(pedido));
            renderizar();
            tbody.querySelector(`[data-accion-pedido="ver"][data-id-pedido="${CSS.escape(idDe(pedido))}"]`)?.focus();
        } else if (accion === 'actualizar') seleccionarParaActualizar(pedido);
        else if (accion === 'eliminar') void eliminar(pedido);
    });

    pintarOpcionesPedido();
    await Promise.all([cargarPedidos(), actualizarCifras()]);
}
