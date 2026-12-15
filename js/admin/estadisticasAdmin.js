/**
 * estadisticasAdmin.js - panel "Estado del Stock" de la barra lateral.
 * Todo sale de GET /api/admin/estadisticas; si el servidor no responde se
 * muestra el error con su botón de reintento, nunca cifras inventadas.
 */
import { pedir } from '../api.js';
import { mensajeDeError } from './uiAdmin.js';
import { ESTADOS_PEDIDO } from '../pedidosFormato.js';

const nf = new Intl.NumberFormat('es-CO');

function crear(etiqueta, clase, texto) {
    const el = document.createElement(etiqueta);
    if (clase) el.className = clase;
    if (texto !== undefined) el.textContent = texto;
    return el;
}

/** Arco de medio círculo: 0 a 100 % de ejemplares disponibles. */
function crearMedidor(porcentaje) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 200 110');
    svg.setAttribute('class', 'admin-medidor-svg');
    svg.setAttribute('aria-hidden', 'true');

    const radio = 80;
    const largo = Math.PI * radio;
    const trazo = (clase, relleno) => {
        const p = document.createElementNS(NS, 'path');
        p.setAttribute('d', `M 20 100 A ${radio} ${radio} 0 0 1 180 100`);
        p.setAttribute('class', clase);
        p.setAttribute('fill', 'none');
        p.setAttribute('stroke-linecap', 'round');
        p.setAttribute('stroke-width', '16');
        if (relleno !== undefined) {
            p.setAttribute('stroke-dasharray', `${largo}`);
            p.setAttribute('stroke-dashoffset', `${largo * (1 - relleno)}`);
        }
        return p;
    };
    svg.append(trazo('admin-medidor-fondo'), trazo('admin-medidor-valor', Math.max(0, Math.min(1, porcentaje / 100))));
    return svg;
}

/** Lista de barras horizontales: [{nombre, valor}] con el mayor valor como 100 %. */
function crearBarras(items) {
    const maximo = Math.max(...items.map((c) => c.valor), 1);
    const lista = crear('ul', 'admin-barras');
    items.forEach(({ nombre, valor }) => {
        const li = crear('li', 'admin-barra');
        const pista = crear('span', 'admin-barra-pista');
        const relleno = crear('span', 'admin-barra-relleno');
        relleno.style.width = `${Math.round((valor / maximo) * 100)}%`;
        pista.appendChild(relleno);
        li.append(crear('span', 'admin-barra-nombre', nombre), pista, crear('span', 'admin-barra-valor', nf.format(valor)));
        lista.appendChild(li);
    });
    return lista;
}

export function pintarCargando(contenedor, titulo = 'Estado del Stock') {
    contenedor.replaceChildren();
    const tarjeta = crear('section', 'admin-tarjeta admin-tarjeta-oscura admin-stock');
    tarjeta.setAttribute('aria-busy', 'true');
    tarjeta.append(crear('h2', 'admin-tarjeta-titulo', titulo), crear('p', 'admin-stock-nota', 'Cargando datos…'));
    contenedor.appendChild(tarjeta);
}

export function pintarError(contenedor, error, reintentar, titulo = 'Estado del Stock') {
    contenedor.replaceChildren();
    const tarjeta = crear('section', 'admin-tarjeta admin-tarjeta-oscura admin-stock');
    const aviso = crear('p', 'admin-stock-nota', mensajeDeError(error, 'ver las estadísticas'));
    aviso.setAttribute('role', 'alert');
    tarjeta.append(crear('h2', 'admin-tarjeta-titulo', titulo), aviso);
    if (Number(error?.status) !== 401 && Number(error?.status) !== 403) {
        const boton = crear('button', 'admin-boton admin-boton-claro admin-boton-chico', 'Reintentar');
        boton.type = 'button';
        boton.addEventListener('click', reintentar);
        tarjeta.appendChild(boton);
    }
    contenedor.appendChild(tarjeta);
}

function pintarStock(contenedor, datos) {
    const libros = datos?.libros || {};
    const activos = Number(libros.activos) || 0;
    const agotados = Number(libros.agotados) || 0;
    const bajo = Number(libros.stockBajo) || 0;
    const unidades = Number(libros.unidadesEnStock) || 0;
    const umbral = Number(libros.umbralStockBajo) || 5;
    const conStock = Math.max(0, activos - agotados);
    const porcentaje = activos > 0 ? Math.round((conStock / activos) * 100) : 0;

    const tarjeta = crear('section', 'admin-tarjeta admin-tarjeta-oscura admin-stock');
    tarjeta.setAttribute('aria-labelledby', 'admin-stock-titulo');
    const titulo = crear('h2', 'admin-tarjeta-titulo', 'Estado del Stock');
    titulo.id = 'admin-stock-titulo';

    const total = crear('p', 'admin-stock-total');
    total.append(crear('strong', '', nf.format(unidades)), ' ejemplares en stock');

    const medidor = crear('div', 'admin-medidor');
    medidor.setAttribute('role', 'img');
    medidor.setAttribute('aria-label', activos > 0
        ? `${porcentaje} % de los títulos activos tienen ejemplares disponibles`
        : 'Aún no hay títulos activos');
    medidor.appendChild(crearMedidor(porcentaje));
    const centro = crear('div', 'admin-medidor-centro');
    centro.append(crear('strong', '', activos > 0 ? `${porcentaje}%` : '—'), crear('span', '', 'Títulos con stock'));
    medidor.appendChild(centro);

    const leyenda = crear('ul', 'admin-stock-leyenda');
    const item = (clase, texto) => { const li = crear('li', clase, texto); return li; };
    leyenda.append(
        item('admin-leyenda-con', `Con stock · ${nf.format(conStock)}`),
        item('admin-leyenda-sin', `Agotados · ${nf.format(agotados)}`)
    );

    tarjeta.append(titulo, total, medidor, leyenda);

    if (bajo > 0) {
        tarjeta.appendChild(crear('p', 'admin-stock-bajo',
            `${nf.format(bajo)} ${bajo === 1 ? 'título tiene' : 'títulos tienen'} ${umbral} ejemplares o menos.`));
    }

    const categorias = Array.isArray(libros.stockPorCategoria) ? libros.stockPorCategoria : [];
    const sub = crear('h3', 'admin-stock-subtitulo', 'Stock por Categoría');
    tarjeta.appendChild(sub);
    if (categorias.length === 0) {
        tarjeta.appendChild(crear('p', 'admin-stock-nota', 'Todavía no hay libros con stock por categoría.'));
    } else {
        tarjeta.appendChild(crearBarras(categorias.map((c) => ({ nombre: nombreCategoria(c.categoria), valor: Number(c.unidades) || 0 }))));
    }

    contenedor.replaceChildren(tarjeta);
}

const NOMBRES_CATEGORIA = {
    literatura_colombiana: 'Literatura colombiana',
    'poesía_colombiana': 'Poesía colombiana',
    historia_y_crónicas_de_colombia: 'Historia y crónicas',
    literatura_infantil_y_juvenil_colombiana: 'Infantil y juvenil',
    'literatura_contemporánea': 'Contemporánea',
    'realismo_mágico': 'Realismo mágico'
};

export function nombreCategoria(valor = '') {
    const clave = String(valor).toLocaleLowerCase('es');
    return NOMBRES_CATEGORIA[clave] || String(valor).replaceAll('_', ' ');
}

/** Panel "Estado de Pedidos": avance de entregas y pedidos por estado, con las cifras del backend. */
function pintarPedidos(contenedor, datos) {
    const pedidos = datos?.pedidos || {};
    const porEstado = pedidos.porEstado || {};
    const cuenta = (clave) => Number(porEstado[clave]) || 0;
    const total = Number(pedidos.total) || 0;
    const entregados = cuenta('entregado');
    const enProceso = cuenta('pendiente') + cuenta('confirmado') + cuenta('preparando') + cuenta('en_camino');
    const porcentaje = total > 0 ? Math.round((entregados / total) * 100) : 0;

    const tarjeta = crear('section', 'admin-tarjeta admin-tarjeta-oscura admin-stock');
    tarjeta.setAttribute('aria-labelledby', 'admin-stock-titulo');
    const titulo = crear('h2', 'admin-tarjeta-titulo', 'Estado de Pedidos');
    titulo.id = 'admin-stock-titulo';

    const totalTexto = crear('p', 'admin-stock-total');
    totalTexto.append(crear('strong', '', nf.format(total)), total === 1 ? ' pedido en total' : ' pedidos en total');

    const medidor = crear('div', 'admin-medidor');
    medidor.setAttribute('role', 'img');
    medidor.setAttribute('aria-label', total > 0 ? `${porcentaje} % de los pedidos ya fueron entregados` : 'Aún no hay pedidos');
    medidor.appendChild(crearMedidor(porcentaje));
    const centro = crear('div', 'admin-medidor-centro');
    centro.append(crear('strong', '', total > 0 ? `${porcentaje}%` : '—'), crear('span', '', 'Entregados'));
    medidor.appendChild(centro);

    const leyenda = crear('ul', 'admin-stock-leyenda');
    leyenda.append(
        crear('li', 'admin-leyenda-con', `Entregados · ${nf.format(entregados)}`),
        crear('li', 'admin-leyenda-sin', `En proceso · ${nf.format(enProceso)}`)
    );

    tarjeta.append(titulo, totalTexto, medidor, leyenda, crear('h3', 'admin-stock-subtitulo', 'Pedidos por Estado'));
    if (total === 0) tarjeta.appendChild(crear('p', 'admin-stock-nota', 'Todavía no hay pedidos.'));
    else {
        tarjeta.appendChild(crearBarras(['entregado', 'en_camino', 'preparando', 'confirmado', 'pendiente', 'cancelado']
            .map((clave) => ({ nombre: ESTADOS_PEDIDO[clave].texto, valor: cuenta(clave) }))));
    }
    contenedor.replaceChildren(tarjeta);
}

/**
 * Panel "Comunidad Lectora" de la vista de registros. Se calcula con la lista de usuarios que
 * ya trajo la vista (GET /api/usuarios), así las cifras siempre coinciden con la tabla.
 */
export function pintarComunidad(contenedor, usuarios) {
    const total = usuarios.length;
    const activos = usuarios.filter((u) => u.activo !== false).length;
    const inactivos = total - activos;
    const porcentaje = total > 0 ? Math.round((activos / total) * 100) : 0;

    const tarjeta = crear('section', 'admin-tarjeta admin-tarjeta-oscura admin-stock');
    tarjeta.setAttribute('aria-labelledby', 'admin-stock-titulo');
    const titulo = crear('h2', 'admin-tarjeta-titulo', 'Comunidad Lectora');
    titulo.id = 'admin-stock-titulo';
    const totalTexto = crear('p', 'admin-stock-total');
    totalTexto.append(crear('strong', '', nf.format(total)), total === 1 ? ' usuario' : ' usuarios');

    const medidor = crear('div', 'admin-medidor');
    medidor.setAttribute('role', 'img');
    medidor.setAttribute('aria-label', total > 0 ? `${porcentaje} % de las cuentas están activas` : 'Aún no hay usuarios');
    medidor.appendChild(crearMedidor(porcentaje));
    const centro = crear('div', 'admin-medidor-centro');
    centro.append(crear('strong', '', total > 0 ? `${porcentaje}%` : '—'), crear('span', '', 'Activos'));
    medidor.appendChild(centro);

    const leyenda = crear('ul', 'admin-stock-leyenda');
    leyenda.append(
        crear('li', 'admin-leyenda-con', `Activos · ${nf.format(activos)}`),
        crear('li', 'admin-leyenda-sin', `Inactivos · ${nf.format(inactivos)}`)
    );
    tarjeta.append(titulo, totalTexto, medidor, leyenda);

    const administradores = usuarios.filter((u) => String(u.rol).toLowerCase() === 'admin' && u.activo !== false).length;
    tarjeta.appendChild(crear('p', 'admin-stock-bajo', `${nf.format(administradores)} ${administradores === 1 ? 'administrador activo' : 'administradores activos'}.`));

    // registros por ciudad: las 4 ciudades con más usuarios; el resto se agrupa
    const porCiudad = new Map();
    usuarios.forEach((u) => {
        const ciudad = (u.ciudad || '').trim() || 'Sin ciudad';
        porCiudad.set(ciudad, (porCiudad.get(ciudad) || 0) + 1);
    });
    const ordenadas = [...porCiudad.entries()].sort((a, b) => b[1] - a[1]);
    const principales = ordenadas.slice(0, 4).map(([nombre, valor]) => ({ nombre, valor }));
    const resto = ordenadas.slice(4).reduce((suma, [, valor]) => suma + valor, 0);
    if (resto > 0) principales.push({ nombre: 'Otras', valor: resto });

    tarjeta.appendChild(crear('h3', 'admin-stock-subtitulo', 'Registros por Ciudad'));
    if (principales.length === 0) tarjeta.appendChild(crear('p', 'admin-stock-nota', 'Todavía no hay registros.'));
    else tarjeta.appendChild(crearBarras(principales));
    contenedor.dataset.panel = 'usuarios';
    contenedor.replaceChildren(tarjeta);
}

const PANELES = {
    stock: { titulo: 'Estado del Stock', pintar: pintarStock },
    pedidos: { titulo: 'Estado de Pedidos', pintar: pintarPedidos }
};

/**
 * Pide las estadísticas y dibuja el panel lateral de la vista actual ('stock' o 'pedidos').
 * Devuelve los datos (o null si falló) para que la vista pueda usarlos también.
 */
export async function cargarPanelLateral(tipo) {
    const panel = PANELES[tipo];
    const contenedor = document.querySelector('#admin-panel-lateral');
    if (!panel || !contenedor) return null;
    if (!contenedor.firstElementChild || contenedor.dataset.panel !== tipo) {
        contenedor.dataset.panel = tipo;
        pintarCargando(contenedor, panel.titulo);
    }
    try {
        const datos = await pedir('/api/admin/estadisticas');
        // si mientras tanto se abrió otra vista, no se pinta el panel viejo
        if (contenedor.dataset.panel === tipo && contenedor.isConnected) panel.pintar(contenedor, datos);
        return datos;
    } catch (error) {
        console.error('No se pudieron cargar las estadísticas:', error);
        pintarError(contenedor, error, () => { pintarCargando(contenedor, panel.titulo); void cargarPanelLateral(tipo); }, panel.titulo);
        return null;
    }
}

export const cargarEstadoStock = () => cargarPanelLateral('stock');
export const cargarEstadoPedidos = () => cargarPanelLateral('pedidos');
