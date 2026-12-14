import { actualizarPerfil, mostrarModalMensaje, obtenerSesion, obtenerUsuarios } from './auth.js';
import { agregarAlCarrito, configurarBotonCarrito } from './carrito.js';
import { alternarFavorito, obtenerFavoritos } from './favoritosStorage.js';
import { obtenerProductosDisponibles } from './infoCompra.js';
import { obtenerPedidos } from './pedidosStorage.js';

// claves de localStorage que, al cambiar en otra pestaña, obligan a repintar la vista
const PREFIJOS_CLAVES_PERFIL = [
    'ratonBiblioteca_sesion',
    'ratonBiblioteca_usuarios',
    'ratonBiblioteca_favoritos',
    'ratonBiblioteca_pedidos'
];
const PESTANAS = ['pedidos', 'perfil', 'favoritos'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const NUMEROS = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'];
const NUMERO_WHATSAPP = '573001234567';

// el sitio solo guarda "pendiente"; los demás estados quedan listos para cuando se administren
const ESTADOS = {
    preparando: { clave: 'preparando', texto: 'Preparando', detalle: 'que estamos preparando para usted' },
    'en-camino': { clave: 'en-camino', texto: 'En camino', detalle: 'que ya van para su casa' },
    entregado: { clave: 'entregado', texto: 'Entregado', detalle: 'que ya llegaron a su casa' }
};
const ALIAS_ESTADOS = {
    pendiente: 'preparando',
    preparando: 'preparando',
    enviado: 'en-camino',
    'en-camino': 'en-camino',
    'en-ruta': 'en-camino',
    entregado: 'entregado'
};

let eventosGlobalesConectados = false;
// productos del catálogo usados para completar portadas y para repetir pedidos
let productosCatalogo = [];
let pestanaActiva = 'pedidos';
let filtroEstado = 'todos';
// pedidos con el detalle desplegado; el más reciente se abre la primera vez
let pedidosAbiertos = new Set();
let detalleInicialAplicado = false;

function crear(etiqueta, clase, texto) {
    const elemento = document.createElement(etiqueta);
    if (clase) elemento.className = clase;
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
}

function formatearPrecio(valor) {
    return `$${(Number(valor) || 0).toLocaleString('es-CO')}`;
}

function formatearFecha(iso) {
    const fecha = new Date(iso);
    if (Number.isNaN(fecha.getTime())) return 'Sin fecha';
    return `${String(fecha.getDate()).padStart(2, '0')} ${MESES[fecha.getMonth()]} ${fecha.getFullYear()}`;
}

function dosDigitos(numero) {
    return String(numero).padStart(2, '0');
}

function textoConteo(cantidad) {
    return cantidad === 1 ? '1 libro guardado' : `${cantidad} libros guardados`;
}

function obtenerEstado(pedido) {
    const clave = String(pedido.estado || '').trim().toLowerCase().replace(/[\s_]+/g, '-');
    return ESTADOS[ALIAS_ESTADOS[clave] || 'preparando'];
}

function contarUnidades(pedido) {
    return (pedido.productos || []).reduce((suma, producto) => suma + (Number(producto.cantidad) || 1), 0);
}

function totalDelPedido(pedido) {
    if (Number.isFinite(Number(pedido.total))) return Number(pedido.total);
    return (pedido.productos || []).reduce(
        (suma, producto) => suma + (Number(producto.precio) || 0) * (Number(producto.cantidad) || 1),
        0
    );
}

// ---------------------------------------------------------------- datos de la cuenta

// la cuenta completa (la sesión solo guarda una copia de sus datos)
function obtenerPerfil(sesion) {
    const usuario = obtenerUsuarios().find((item) => item.id === sesion.id);
    return { ...sesion, ...(usuario || {}), contrasena: undefined };
}

// pedidos de la cuenta, del más reciente al más antiguo, con su número visible
function obtenerPedidosDeLaCuenta(sesion) {
    const todos = obtenerPedidos();
    return todos
        .map((pedido, indice) => ({
            ...pedido,
            numero: `#RDB-${new Date(pedido.fechaCreacion).getFullYear() || new Date().getFullYear()}-${String(indice + 1).padStart(4, '0')}`
        }))
        .filter((pedido) => pedido.usuarioId === sesion.id)
        .sort((a, b) => new Date(b.fechaCreacion) - new Date(a.fechaCreacion));
}

// ---------------------------------------------------------------- resumen

function pintarResumen(sesion, pedidos) {
    const enCamino = pedidos.filter((pedido) => obtenerEstado(pedido).clave === 'en-camino').length;
    const libros = pedidos.reduce((suma, pedido) => suma + contarUnidades(pedido), 0);

    document.querySelector('#panel-total-pedidos').textContent = dosDigitos(pedidos.length);
    document.querySelector('#panel-en-camino').textContent = dosDigitos(enCamino);
    document.querySelector('#panel-libros').textContent = dosDigitos(libros);
    document.querySelector('#panel-saludo').textContent =
        `${sesion.nombre || 'Lector'}, aquí están sus historias: las que ya llegaron y las que vienen en camino.`;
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
    if (!lista || lista.dataset.perfilConectado) return;
    lista.dataset.perfilConectado = 'true';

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
}

// ---------------------------------------------------------------- Mis pedidos

function crearPortada(clase, imagen, titulo) {
    if (imagen) {
        const portada = crear('img', clase);
        portada.src = imagen;
        portada.alt = `Portada de ${titulo}`;
        portada.loading = 'lazy';
        return portada;
    }
    const vacia = crear('span', `${clase} panel-portada-vacia`);
    vacia.setAttribute('role', 'img');
    vacia.setAttribute('aria-label', `Sin portada: ${titulo}`);
    return vacia;
}

function crearCelda(etiqueta, clase) {
    const celda = crear('div', `panel-celda ${clase || ''}`.trim());
    celda.append(crear('span', 'panel-etiqueta', etiqueta));
    return celda;
}

function enlaceSeguimiento(pedido) {
    const mensaje = `Hola, quisiera saber el estado de mi pedido ${pedido.numero}.`;
    return `https://wa.me/${NUMERO_WHATSAPP}?text=${encodeURIComponent(mensaje)}`;
}

function crearDetalle(pedido, estado, perfil) {
    const detalle = crear('div', 'panel-detalle');
    detalle.id = `panel-detalle-${pedido.id}`;
    detalle.hidden = !pedidosAbiertos.has(pedido.id);

    // libros del pedido
    const libros = crear('div', 'panel-detalle-libros');
    const unidades = contarUnidades(pedido);
    const cantidadTexto = unidades === 1 ? 'una historia' : `${NUMEROS[unidades] || unidades} historias`;
    libros.append(crear('p', 'panel-detalle-titulo', `${cantidadTexto.charAt(0).toUpperCase()}${cantidadTexto.slice(1)} ${estado.detalle}`));

    const lista = crear('ul', 'panel-detalle-lista');
    (pedido.productos || []).forEach((producto) => {
        const enCatalogo = productosCatalogo.find((item) => String(item.id) === String(producto.id));
        const imagen = producto.imagen || enCatalogo?.imagen || '';
        const item = crear('li', 'panel-detalle-libro');
        const datos = crear('div', 'panel-detalle-datos');
        datos.append(
            crear('strong', '', producto.nombre || 'Libro sin título'),
            crear('span', '', producto.autor || '')
        );
        item.append(
            crearPortada('panel-detalle-portada', imagen, producto.nombre || 'libro'),
            datos,
            crear('span', 'panel-detalle-cantidad', `${Number(producto.cantidad) || 1} × ${formatearPrecio(producto.precio)}`)
        );
        lista.append(item);
    });
    libros.append(lista);

    // entrega: la del pedido si se guardó, y si no la de la cuenta
    const envio = pedido.envio?.direccion ? pedido.envio : {
        nombre: [perfil.nombre, perfil.apellido].filter(Boolean).join(' '),
        direccion: perfil.direccion,
        ciudad: perfil.ciudad,
        celular: perfil.celular
    };
    const entrega = crear('div', 'panel-detalle-entrega');
    entrega.append(crear('p', 'panel-detalle-titulo', 'Dirección de entrega'));
    if (envio.direccion) {
        entrega.append(crear('p', 'panel-detalle-nombre', envio.nombre));
        const lineas = crear('p', 'panel-detalle-direccion');
        lineas.append(envio.direccion, document.createElement('br'));
        const ciudadTelefono = [envio.ciudad, envio.celular ? `+57 ${envio.celular}` : ''].filter(Boolean).join(' · ');
        lineas.append(ciudadTelefono);
        entrega.append(lineas);
    } else {
        const aviso = crear('p', 'panel-detalle-direccion', 'Aún no tiene una dirección de envío guardada. ');
        const enlace = crear('button', 'panel-enlace-boton', 'Agréguela en Mi perfil');
        enlace.type = 'button';
        enlace.dataset.irPerfil = 'true';
        aviso.append(enlace);
        entrega.append(aviso);
    }
    entrega.append(crear('p', 'panel-detalle-fecha', `Pedido realizado el ${formatearFecha(pedido.fechaCreacion)}`));

    const acciones = crear('div', 'panel-detalle-acciones');
    const seguimiento = crear('a', 'panel-boton panel-boton-chico');
    seguimiento.href = enlaceSeguimiento(pedido);
    seguimiento.target = '_blank';
    seguimiento.rel = 'noopener noreferrer';
    seguimiento.append('Ver seguimiento ');
    seguimiento.append(Object.assign(document.createElement('i'), { className: 'bi bi-arrow-up-right' }));
    seguimiento.querySelector('i').setAttribute('aria-hidden', 'true');
    const repetir = crear('button', 'panel-boton panel-boton-borde panel-boton-chico', 'Repetir pedido');
    repetir.type = 'button';
    repetir.dataset.repetir = pedido.id;
    acciones.append(seguimiento, repetir);
    entrega.append(acciones);

    detalle.append(libros, entrega);
    return detalle;
}

function crearPedido(pedido, perfil) {
    const estado = obtenerEstado(pedido);
    const abierto = pedidosAbiertos.has(pedido.id);

    const item = crear('li', 'panel-pedido');
    item.dataset.id = pedido.id;
    if (abierto) item.classList.add('panel-pedido-abierto');

    const fila = crear('div', 'panel-pedido-fila');

    const celdaNumero = crearCelda('N.º pedido', 'panel-celda-numero');
    celdaNumero.append(crear('strong', '', pedido.numero));

    const celdaFecha = crearCelda('Fecha');
    celdaFecha.append(formatearFecha(pedido.fechaCreacion));

    const celdaEstado = crearCelda('Estado');
    const pastilla = crear('span', `panel-estado panel-estado-${estado.clave}`);
    pastilla.append(crear('i', 'panel-estado-punto'), estado.texto);
    pastilla.firstChild.setAttribute('aria-hidden', 'true');
    celdaEstado.append(pastilla);

    const celdaLibros = crearCelda('Libros', 'panel-celda-libros');
    const portadas = crear('span', 'panel-portadas');
    (pedido.productos || []).slice(0, 4).forEach((producto) => {
        const enCatalogo = productosCatalogo.find((libro) => String(libro.id) === String(producto.id));
        portadas.append(crearPortada('panel-portada', producto.imagen || enCatalogo?.imagen || '', producto.nombre || 'libro'));
    });
    const restantes = (pedido.productos || []).length - 4;
    if (restantes > 0) portadas.append(crear('span', 'panel-portadas-mas', `+${restantes}`));
    celdaLibros.append(portadas);

    const celdaTotal = crearCelda('Total COP', 'panel-celda-total');
    celdaTotal.append(crear('strong', '', formatearPrecio(totalDelPedido(pedido))));

    const celdaDetalle = crearCelda('Detalle', 'panel-celda-detalle');
    const boton = crear('button', 'panel-detalle-boton');
    boton.type = 'button';
    boton.dataset.detalle = pedido.id;
    boton.setAttribute('aria-expanded', String(abierto));
    boton.setAttribute('aria-controls', `panel-detalle-${pedido.id}`);
    boton.setAttribute('aria-label', `${abierto ? 'Ocultar' : 'Ver'} el detalle del pedido ${pedido.numero}`);
    boton.append(crear('span', '', abierto ? 'Ocultar' : 'Ver detalle'));
    const flecha = crear('i', `bi ${abierto ? 'bi-chevron-up' : 'bi-chevron-down'}`);
    flecha.setAttribute('aria-hidden', 'true');
    boton.append(flecha);
    celdaDetalle.append(boton);

    fila.append(celdaNumero, celdaFecha, celdaEstado, celdaLibros, celdaTotal, celdaDetalle);
    item.append(fila, crearDetalle(pedido, estado, perfil));
    return item;
}

function dibujarPedidos(sesion) {
    const lista = document.querySelector('#panel-pedidos-lista');
    const tabla = document.querySelector('#panel-pedidos-tabla');
    const pie = document.querySelector('#panel-pedidos-pie');
    const vacio = document.querySelector('#panel-pedidos-vacio');
    const filtro = document.querySelector('#panel-filtro');
    const conteo = document.querySelector('#panel-pedidos-conteo');
    if (!lista || !tabla || !pie || !vacio || !filtro || !conteo) return;

    const perfil = obtenerPerfil(sesion);
    const pedidos = obtenerPedidosDeLaCuenta(sesion);
    pintarResumen(sesion, pedidos);

    if (!detalleInicialAplicado && pedidos.length > 0) {
        pedidosAbiertos.add(pedidos[0].id);
        detalleInicialAplicado = true;
    }

    const visibles = pedidos.filter((pedido) => filtroEstado === 'todos' || obtenerEstado(pedido).clave === filtroEstado);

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

    lista.replaceChildren(...visibles.map((pedido) => crearPedido(pedido, perfil)));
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

    const pedidoNumero = boton.getAttribute('aria-label').replace(/^(Ver|Ocultar) el detalle del pedido /, '');
    boton.setAttribute('aria-expanded', String(abrir));
    boton.setAttribute('aria-label', `${abrir ? 'Ocultar' : 'Ver'} el detalle del pedido ${pedidoNumero}`);
    boton.querySelector('span').textContent = abrir ? 'Ocultar' : 'Ver detalle';
    boton.querySelector('i').className = `bi ${abrir ? 'bi-chevron-up' : 'bi-chevron-down'}`;
}

// vuelve a poner en el carrito los libros de un pedido anterior
function repetirPedido(id) {
    const sesion = obtenerSesion();
    const pedido = sesion && obtenerPedidosDeLaCuenta(sesion).find((item) => item.id === id);
    if (!pedido) return;

    let agregados = 0;
    const faltantes = [];
    (pedido.productos || []).forEach((producto) => {
        const enCatalogo = productosCatalogo.find((item) => String(item.id) === String(producto.id));
        if (!enCatalogo) {
            faltantes.push(producto.nombre || 'un libro');
            return;
        }
        const cantidad = Number(producto.cantidad) || 1;
        agregarAlCarrito({
            id: String(enCatalogo.id),
            nombre: enCatalogo.nombre,
            autor: enCatalogo.autor,
            precio: Number(enCatalogo.precio),
            stock: Number(enCatalogo.stock) || 0,
            categoria: enCatalogo.categorias || enCatalogo.categoria || '',
            region: enCatalogo.region || '',
            imagen: enCatalogo.imagen || enCatalogo.imagenes?.[0] || producto.imagen || ''
        }, cantidad);
        agregados += cantidad;
    });

    if (agregados === 0) {
        mostrarModalMensaje(
            'No pudimos repetir el pedido',
            'Los libros de este pedido ya no están disponibles en el catálogo.',
            'error'
        );
        return;
    }

    let mensaje = `Agregamos ${agregados === 1 ? '1 libro' : `${agregados} libros`} del pedido ${pedido.numero} a su carrito.`;
    if (faltantes.length > 0) {
        mensaje += ` Ya no está disponible: ${faltantes.join(', ')}.`;
    }
    mostrarModalMensaje('Pedido agregado al carrito', mensaje, 'success');
}

function conectarPedidos() {
    const panel = document.querySelector('#panel-pedidos');
    if (!panel || panel.dataset.perfilConectado) return;
    panel.dataset.perfilConectado = 'true';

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
        }
    });

    document.querySelector('#panel-filtro-estado')?.addEventListener('change', (evento) => {
        filtroEstado = evento.target.value;
        const sesion = obtenerSesion();
        if (sesion) dibujarPedidos(sesion);
    });
}

// ---------------------------------------------------------------- Mi perfil (formulario)

const CAMPOS_FORMULARIO = ['nombre', 'correo', 'celular', 'ciudad', 'direccion'];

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
    const icono = crear('i', `bi ${tipo === 'error' ? 'bi-exclamation-circle' : 'bi-check2'}`);
    icono.setAttribute('aria-hidden', 'true');
    mensaje.append(icono, ` ${texto}`);
}

function marcarChip(chip, activo) {
    chip.setAttribute('aria-pressed', String(activo));
    chip.querySelector('i').className = `bi ${activo ? 'bi-check2' : 'bi-plus'}`;
}

function llenarFormulario(sesion) {
    const perfil = obtenerPerfil(sesion);
    const formulario = document.querySelector('#perfil-formulario');
    if (!formulario) return;

    formulario.elements.nombre.value = [perfil.nombre, perfil.apellido].filter(Boolean).join(' ');
    formulario.elements.correo.value = perfil.correo || '';
    formulario.elements.celular.value = perfil.celular || '';
    formulario.elements.direccion.value = perfil.direccion || '';

    // una ciudad guardada que no esté en la lista se agrega para no perderla
    const ciudad = perfil.ciudad || '';
    const selector = formulario.elements.ciudad;
    if (ciudad && ![...selector.options].some((opcion) => opcion.value === ciudad)) {
        selector.add(new Option(ciudad, ciudad));
    }
    selector.value = ciudad;

    const preferencias = Array.isArray(perfil.preferencias) ? perfil.preferencias : [];
    formulario.querySelectorAll('.panel-chip').forEach((chip) => {
        marcarChip(chip, preferencias.includes(chip.dataset.preferencia));
    });

    CAMPOS_FORMULARIO.forEach((campo) => mostrarError(campo, ''));
    mostrarMensajeFormulario('', '');
}

// separa el nombre completo: respeta lo ya guardado si no cambió y, si no, parte las palabras por la mitad
function separarNombre(completo, sesion) {
    const perfil = obtenerPerfil(sesion);
    const anterior = [perfil.nombre, perfil.apellido].filter(Boolean).join(' ');
    if (completo === anterior) return { nombre: perfil.nombre, apellido: perfil.apellido };

    const palabras = completo.split(/\s+/);
    const corte = Math.max(1, Math.floor(palabras.length / 2));
    return { nombre: palabras.slice(0, corte).join(' '), apellido: palabras.slice(corte).join(' ') };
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

function guardarFormulario(evento) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    const sesion = obtenerSesion();
    if (!sesion) return;

    const { errores, valores } = validarFormulario(formulario);
    CAMPOS_FORMULARIO.forEach((campo) => mostrarError(campo, errores[campo] || ''));
    mostrarMensajeFormulario('', '');

    const primerError = CAMPOS_FORMULARIO.find((campo) => errores[campo]);
    if (primerError) {
        mostrarMensajeFormulario('Revise los campos marcados para guardar.', 'error');
        document.querySelector(`#perfil-campo-${primerError}`)?.focus();
        return;
    }

    const preferencias = [...formulario.querySelectorAll('.panel-chip[aria-pressed="true"]')]
        .map((chip) => chip.dataset.preferencia);
    const resultado = actualizarPerfil({
        ...separarNombre(valores.nombre, sesion),
        correo: valores.correo,
        celular: valores.celular,
        ciudad: valores.ciudad,
        direccion: valores.direccion,
        preferencias
    });

    if (!resultado.correcto) {
        if (resultado.campo) {
            mostrarError(resultado.campo, resultado.mensaje);
            document.querySelector(`#perfil-campo-${resultado.campo}`)?.focus();
        }
        mostrarMensajeFormulario(resultado.campo ? 'Revise los campos marcados para guardar.' : resultado.mensaje, 'error');
        return;
    }

    // el formulario ya muestra lo guardado; se repintan el saludo y los datos de entrega
    const sesionNueva = obtenerSesion();
    if (sesionNueva) dibujarPedidos(sesionNueva);
    llenarFormulario(sesionNueva);
    mostrarMensajeFormulario('Cambios guardados. Su perfil está al día.', 'exito');
}

function conectarFormulario() {
    const formulario = document.querySelector('#perfil-formulario');
    if (!formulario || formulario.dataset.perfilConectado) return;
    formulario.dataset.perfilConectado = 'true';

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

    // el sitio todavía no tiene una página de política de privacidad
    document.querySelector('[data-privacidad]')?.addEventListener('click', (evento) => {
        evento.preventDefault();
        mostrarModalMensaje(
            'Política de privacidad',
            'Estamos preparando nuestra política de privacidad. Mientras tanto, sus datos solo se usan para gestionar su cuenta y sus pedidos.',
            'info'
        );
    });
}

// ---------------------------------------------------------------- Mis favoritos

// construye la tarjeta de un favorito con las mismas clases del catálogo
function crearTarjetaFavorito(favorito) {
    const producto = productosCatalogo.find((item) => String(item.id) === favorito.id);
    const datos = producto || favorito;
    const nombre = datos.nombre || 'Libro sin título';
    const autor = datos.autor || '';
    const precio = Number(datos.precio) || 0;
    const imagen = producto ? (producto.imagen || producto.imagenes?.[0] || '') : '';

    const tarjeta = document.createElement('article');
    tarjeta.className = 'catalogo-producto-card';
    tarjeta.dataset.id = favorito.id;
    tarjeta.dataset.nombre = nombre;
    tarjeta.dataset.autor = autor;
    tarjeta.dataset.precio = String(precio);
    tarjeta.dataset.stock = String(Number(datos.stock) || 0);
    tarjeta.dataset.categorias = producto ? (producto.categorias || producto.categoria || '') : '';
    tarjeta.dataset.region = producto ? (producto.region || '') : '';

    const visual = document.createElement('div');
    visual.className = 'catalogo-producto-visual';
    let portada;
    if (imagen) {
        portada = document.createElement('img');
        portada.className = 'catalogo-producto-portada';
        portada.src = imagen;
        portada.alt = `Portada de ${nombre}`;
        portada.loading = 'lazy';
    } else {
        portada = document.createElement('div');
        portada.className = 'catalogo-producto-portada-vacia';
        portada.setAttribute('aria-label', 'Espacio reservado para la portada');
    }

    const botonFavorito = document.createElement('button');
    botonFavorito.type = 'button';
    botonFavorito.className = 'catalogo-producto-favorito activo';
    botonFavorito.setAttribute('aria-pressed', 'true');
    botonFavorito.setAttribute('aria-label', `Quitar ${nombre} de favoritos`);
    botonFavorito.innerHTML = '<i class="bi bi-heart-fill" aria-hidden="true"></i>';
    visual.append(portada, botonFavorito, Object.assign(document.createElement('div'), { className: 'catalogo-producto-base' }));

    const informacion = document.createElement('div');
    informacion.className = 'catalogo-producto-info';
    const titulo = document.createElement('h3');
    titulo.textContent = nombre;
    const textoAutor = document.createElement('p');
    textoAutor.className = 'catalogo-producto-autor';
    textoAutor.textContent = autor;
    const compra = document.createElement('div');
    compra.className = 'catalogo-producto-compra';
    const textoPrecio = document.createElement('strong');
    textoPrecio.textContent = formatearPrecio(precio);
    const botonCarrito = document.createElement('button');
    botonCarrito.type = 'button';
<<<<<<< HEAD
    botonCarrito.innerHTML = '<i class="bi bi-cart3" aria-hidden="true"></i> Échalo al carrito';
=======
    configurarBotonCarrito(botonCarrito, datos.stock);
>>>>>>> origin/main
    compra.append(textoPrecio, botonCarrito);
    informacion.append(titulo, textoAutor, compra);

    tarjeta.append(visual, informacion);
    return tarjeta;
}

// dibuja la lista de favoritos guardada para la sesión actual
function dibujarFavoritos() {
    const grid = document.querySelector('#perfil-favoritos-grid');
    const vacio = document.querySelector('#perfil-favoritos-vacio');
    const conteo = document.querySelector('#perfil-favoritos-conteo');
    if (!grid || !vacio || !conteo) return;

    const favoritos = obtenerFavoritos();
    grid.replaceChildren(...favoritos.map(crearTarjetaFavorito));
    grid.hidden = favoritos.length === 0;
    vacio.hidden = favoritos.length > 0;
    conteo.textContent = favoritos.length > 0 ? textoConteo(favoritos.length) : '';
}

// quita un libro de favoritos y deja el foco en un lugar útil
function quitarFavorito(boton) {
    const grid = boton.closest('#perfil-favoritos-grid');
    const tarjeta = boton.closest('.catalogo-producto-card[data-id]');
    if (!grid || !tarjeta) return;

    const indice = [...grid.children].indexOf(tarjeta);
    const resultado = alternarFavorito({
        id: tarjeta.dataset.id,
        nombre: tarjeta.dataset.nombre,
        autor: tarjeta.dataset.autor,
        precio: tarjeta.dataset.precio
    });
    if (!resultado.correcto) return;

    dibujarFavoritos();
    const botones = grid.querySelectorAll('.catalogo-producto-favorito');
    const siguiente = botones[Math.min(indice, botones.length - 1)];
    if (siguiente) {
        siguiente.focus();
    } else {
        document.querySelector('#perfil-favoritos-titulo')?.focus();
    }
}

function conectarFavoritos() {
    const grid = document.querySelector('#perfil-favoritos-grid');
    if (!grid || grid.dataset.perfilConectado) return;
    grid.dataset.perfilConectado = 'true';

    grid.addEventListener('click', (evento) => {
        const boton = evento.target.closest('.catalogo-producto-favorito');
        if (boton) quitarFavorito(boton);
    });
}

// ---------------------------------------------------------------- vista completa

async function cargarCatalogo() {
    try {
        productosCatalogo = await obtenerProductosDisponibles();
    } catch (error) {
        // sin el catálogo igual se muestran los datos guardados de cada pedido y favorito
        console.error('No se pudo leer el catálogo para la cuenta:', error);
        productosCatalogo = [];
    }
}

// avisa que la vista ya tiene su altura final (auth.js espera esto antes de bajar a una sección)
function marcarPerfilListo(raiz) {
    raiz.dataset.listo = 'true';
    document.dispatchEvent(new CustomEvent('perfil:listo'));
}

// muestra la cuenta si hay sesión o la invitación a iniciarla si no la hay
async function pintarPerfil() {
    const raiz = document.querySelector('#perfil');
    const contenido = document.querySelector('#perfil-contenido');
    const sinSesion = document.querySelector('#perfil-sin-sesion');
    if (!raiz || !contenido || !sinSesion) return;

    const sesion = obtenerSesion();
    contenido.hidden = !sesion;
    sinSesion.hidden = Boolean(sesion);
    if (!sesion) {
        marcarPerfilListo(raiz);
        return;
    }

    conectarPestanas();
    conectarPedidos();
    conectarFormulario();
    conectarFavoritos();
    activarPestana(pestanaActiva);

    // el catálogo completa portadas; se dibuja primero con lo guardado y se repinta al tenerlo
    llenarFormulario(sesion);
    dibujarPedidos(sesion);
    dibujarFavoritos();
    await cargarCatalogo();

    // la vista pudo cambiar mientras se cargaba el catálogo
    if (!raiz.isConnected) return;
    const sesionActual = obtenerSesion();
    if (!sesionActual) return;
    dibujarPedidos(sesionActual);
    dibujarFavoritos();
    marcarPerfilListo(raiz);
}

function conectarEventosGlobales() {
    if (eventosGlobalesConectados) return;
    eventosGlobalesConectados = true;

    // auth.js avisa cuando se cierra la sesión con la página de la cuenta abierta
    document.addEventListener('auth:sesion-cambio', () => {
        pedidosAbiertos = new Set();
        detalleInicialAplicado = false;
        filtroEstado = 'todos';
        pestanaActiva = 'pedidos';
        pintarPerfil();
    });

    // el menú de la cuenta pide una pestaña concreta
    document.addEventListener('perfil:pestana', (evento) => {
        if (document.querySelector('#perfil-contenido') && !document.querySelector('#perfil-contenido').hidden) {
            activarPestana(evento.detail?.pestana);
        }
    });

    // mantiene la vista al día si la sesión, los pedidos o los favoritos cambian en otra pestaña
    window.addEventListener('storage', (evento) => {
        if (evento.key && !PREFIJOS_CLAVES_PERFIL.some((prefijo) => evento.key.startsWith(prefijo))) return;
        // no se pisa lo que la persona está escribiendo en el formulario
        if (document.querySelector('#perfil-formulario')?.contains(document.activeElement)) return;
        pintarPerfil();
    });
}

export function initPerfil() {
    if (!document.querySelector('#perfil')) return;
    conectarEventosGlobales();
    // al volver a la página se parte de la primera pestaña y del filtro por defecto
    pestanaActiva = 'pedidos';
    filtroEstado = 'todos';
    detalleInicialAplicado = false;
    pedidosAbiertos = new Set();
    pintarPerfil();
}
