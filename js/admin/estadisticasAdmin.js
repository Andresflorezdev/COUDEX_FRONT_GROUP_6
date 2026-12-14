/**
 * estadisticasAdmin.js - panel "Estado del Stock" de la barra lateral.
 * Todo sale de GET /api/admin/estadisticas; si el servidor no responde se
 * muestra el error con su botón de reintento, nunca cifras inventadas.
 */
import { pedir } from '../api.js';
import { mensajeDeError } from './uiAdmin.js';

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

function pintarCargando(contenedor) {
    contenedor.replaceChildren();
    const tarjeta = crear('section', 'admin-tarjeta admin-tarjeta-oscura admin-stock');
    tarjeta.setAttribute('aria-busy', 'true');
    tarjeta.append(crear('h2', 'admin-tarjeta-titulo', 'Estado del Stock'), crear('p', 'admin-stock-nota', 'Cargando el estado del stock…'));
    contenedor.appendChild(tarjeta);
}

function pintarError(contenedor, error, reintentar) {
    contenedor.replaceChildren();
    const tarjeta = crear('section', 'admin-tarjeta admin-tarjeta-oscura admin-stock');
    const aviso = crear('p', 'admin-stock-nota', mensajeDeError(error, 'ver el estado del stock'));
    aviso.setAttribute('role', 'alert');
    tarjeta.append(crear('h2', 'admin-tarjeta-titulo', 'Estado del Stock'), aviso);
    if (Number(error?.status) !== 401 && Number(error?.status) !== 403) {
        const boton = crear('button', 'admin-boton admin-boton-claro admin-boton-chico', 'Reintentar');
        boton.type = 'button';
        boton.addEventListener('click', reintentar);
        tarjeta.appendChild(boton);
    }
    contenedor.appendChild(tarjeta);
}

function pintar(contenedor, datos) {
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
        const maximo = Math.max(...categorias.map((c) => Number(c.unidades) || 0), 1);
        const lista = crear('ul', 'admin-barras');
        categorias.forEach((c) => {
            const li = crear('li', 'admin-barra');
            const nombre = crear('span', 'admin-barra-nombre', nombreCategoria(c.categoria));
            const pista = crear('span', 'admin-barra-pista');
            const relleno = crear('span', 'admin-barra-relleno');
            relleno.style.width = `${Math.round(((Number(c.unidades) || 0) / maximo) * 100)}%`;
            pista.appendChild(relleno);
            const valor = crear('span', 'admin-barra-valor', nf.format(Number(c.unidades) || 0));
            li.append(nombre, pista, valor);
            lista.appendChild(li);
        });
        tarjeta.appendChild(lista);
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

/** Pide las estadísticas y dibuja la tarjeta. Se puede llamar de nuevo para refrescar. */
export async function cargarEstadoStock() {
    const contenedor = document.querySelector('#admin-panel-lateral');
    if (!contenedor) return null;
    if (!contenedor.firstElementChild) pintarCargando(contenedor);
    try {
        const datos = await pedir('/api/admin/estadisticas');
        pintar(contenedor, datos);
        return datos;
    } catch (error) {
        console.error('No se pudieron cargar las estadísticas:', error);
        pintarError(contenedor, error, () => { pintarCargando(contenedor); void cargarEstadoStock(); });
        return null;
    }
}
