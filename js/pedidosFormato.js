const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export const ESTADOS_PEDIDO = {
    pendiente: { valor: 'pendiente', clave: 'pendiente', texto: 'Pendiente', detalle: 'que esperan confirmación', detalleUno: 'que espera confirmación' },
    confirmado: { valor: 'confirmado', clave: 'confirmado', texto: 'Confirmado', detalle: 'que ya confirmamos', detalleUno: 'que ya confirmamos' },
    preparando: { valor: 'preparando', clave: 'preparando', texto: 'Preparando', detalle: 'que estamos preparando para usted', detalleUno: 'que estamos preparando para usted' },
    en_camino: { valor: 'en_camino', clave: 'en-camino', texto: 'En camino', detalle: 'que ya van para su casa', detalleUno: 'que ya va para su casa' },
    entregado: { valor: 'entregado', clave: 'entregado', texto: 'Entregado', detalle: 'que ya llegaron a su casa', detalleUno: 'que ya llegó a su casa' },
    cancelado: { valor: 'cancelado', clave: 'cancelado', texto: 'Cancelado', detalle: 'de un pedido que se canceló', detalleUno: 'de un pedido que se canceló' }
};

const TRANSICIONES_PEDIDO = {
    pendiente: ['confirmado', 'cancelado'],
    confirmado: ['preparando', 'cancelado'],
    preparando: ['en_camino', 'cancelado'],
    en_camino: ['entregado'],
    entregado: [],
    cancelado: []
};

export function siguientesEstados(estado) {
    return TRANSICIONES_PEDIDO[normalizarEstado(estado).valor] || [];
}

const ALIAS_ESTADOS = {
    enviado: 'en_camino',
    'en-ruta': 'en_camino',
    despachado: 'en_camino',
    anulado: 'cancelado'
};

export function normalizarEstado(valor) {
    const limpio = String(valor ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const clave = ESTADOS_PEDIDO[limpio] ? limpio : ALIAS_ESTADOS[limpio];
    return ESTADOS_PEDIDO[clave] || ESTADOS_PEDIDO.pendiente;
}

export function fechaDelPedido(pedido) {
    return pedido?.fechaPedido ?? pedido?.fecha ?? pedido?.fechaCreacion ?? null;
}

export function formatearFecha(valor) {
    const fecha = new Date(valor);
    if (!valor || Number.isNaN(fecha.getTime())) return 'Sin fecha';
    return `${String(fecha.getDate()).padStart(2, '0')} ${MESES[fecha.getMonth()]} ${fecha.getFullYear()}`;
}

export function formatearPrecio(valor) {
    return `$${(Number(valor) || 0).toLocaleString('es-CO')}`;
}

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
