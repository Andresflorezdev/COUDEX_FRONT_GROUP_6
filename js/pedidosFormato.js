/**
 * pedidosFormato.js
 * Formato compartido de pedidos (vista del cliente y panel de administración):
 * estados, número visible, fechas y precios. No toca el DOM ni llama al backend.
 */

export const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/**
 * Estados que maneja el backend (enum estado_pedido). "clave" es el sufijo de la clase CSS
 * .panel-estado-<clave>; "detalle" y "detalleUno" completan la frase "Dos historias <detalle>"
 * (plural) o "Una historia <detalleUno>" (singular).
 */
export const ESTADOS_PEDIDO = {
    pendiente: { valor: 'pendiente', clave: 'pendiente', texto: 'Pendiente', detalle: 'que esperan confirmación', detalleUno: 'que espera confirmación' },
    confirmado: { valor: 'confirmado', clave: 'confirmado', texto: 'Confirmado', detalle: 'que ya confirmamos', detalleUno: 'que ya confirmamos' },
    preparando: { valor: 'preparando', clave: 'preparando', texto: 'Preparando', detalle: 'que estamos preparando para usted', detalleUno: 'que estamos preparando para usted' },
    en_camino: { valor: 'en_camino', clave: 'en-camino', texto: 'En camino', detalle: 'que ya van para su casa', detalleUno: 'que ya va para su casa' },
    entregado: { valor: 'entregado', clave: 'entregado', texto: 'Entregado', detalle: 'que ya llegaron a su casa', detalleUno: 'que ya llegó a su casa' },
    cancelado: { valor: 'cancelado', clave: 'cancelado', texto: 'Cancelado', detalle: 'de un pedido que se canceló', detalleUno: 'de un pedido que se canceló' }
};

/**
 * Flujo permitido por el backend (PedidoUsuarioService.TRANSICIONES). Sirve para ofrecer solo
 * cambios válidos; el servidor sigue siendo quien decide y vuelve a validar.
 */
export const TRANSICIONES_PEDIDO = {
    pendiente: ['confirmado', 'cancelado'],
    confirmado: ['preparando', 'cancelado'],
    preparando: ['en_camino', 'cancelado'],
    en_camino: ['entregado'],
    entregado: [],
    cancelado: []
};

/** Estados a los que puede pasar un pedido desde `estado` (lista vacía si ya terminó). */
export function siguientesEstados(estado) {
    return TRANSICIONES_PEDIDO[normalizarEstado(estado).valor] || [];
}

const ALIAS_ESTADOS = {
    enviado: 'en_camino',
    'en-ruta': 'en_camino',
    despachado: 'en_camino',
    anulado: 'cancelado'
};

/** Convierte lo que llegue del backend ("en_camino", "EN CAMINO"…) en una entrada de ESTADOS_PEDIDO. */
export function normalizarEstado(valor) {
    const limpio = String(valor ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const clave = ESTADOS_PEDIDO[limpio] ? limpio : ALIAS_ESTADOS[limpio];
    return ESTADOS_PEDIDO[clave] || ESTADOS_PEDIDO.pendiente;
}

export function fechaDelPedido(pedido) {
    return pedido?.fechaPedido ?? pedido?.fecha ?? pedido?.fechaCreacion ?? null;
}

/** "28 nov 2026"; "Sin fecha" si el valor no es una fecha válida. */
export function formatearFecha(valor) {
    const fecha = new Date(valor);
    if (!valor || Number.isNaN(fecha.getTime())) return 'Sin fecha';
    return `${String(fecha.getDate()).padStart(2, '0')} ${MESES[fecha.getMonth()]} ${fecha.getFullYear()}`;
}

export function formatearPrecio(valor) {
    return `$${(Number(valor) || 0).toLocaleString('es-CO')}`;
}

/** Número visible del pedido, armado con su id y el año en que se hizo: #RDB-2026-0148. */
export function numeroPedido(pedido) {
    const id = pedido?.idPedido ?? pedido?.id;
    if (id === undefined || id === null) return '#RDB-—';
    const fecha = new Date(fechaDelPedido(pedido));
    const anio = Number.isNaN(fecha.getTime()) ? '' : `${fecha.getFullYear()}-`;
    return `#RDB-${anio}${String(id).padStart(4, '0')}`;
}

export function dosDigitos(numero) {
    return String(numero).padStart(2, '0');
}
