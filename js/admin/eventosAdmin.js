/**
 * eventosAdmin.js - Admin · Productos
 * Formulario de libros con tres imágenes, tabla de libros registrados y panel de stock.
 * Todo el contenido viene del backend; no se guardan libros en el navegador.
 */
import { obtenerLibrosApi } from '../productosStorage.js';
import { pedir } from '../api.js';
import { avisar, confirmarAdmin, mensajeDeError } from './uiAdmin.js';
import { cargarEstadoStock } from './estadisticasAdmin.js';

const LIBROS_POR_PAGINA = 10;
const TAMANO_MAXIMO_IMAGEN = 5 * 1024 * 1024;
const UMBRAL_STOCK_BAJO = 5;

/** Las tres imágenes de un libro: campo del formulario → campo de la respuesta del servidor. */
const IMAGENES = [
    { campo: 'imagen', url: 'imagenUrl', nombre: 'frontal', obligatoria: true },
    { campo: 'imagenLateral', url: 'imagenLateralUrl', nombre: 'lateral', obligatoria: false },
    { campo: 'imagenAbierta', url: 'imagenAbiertaUrl', nombre: 'abierta', obligatoria: false }
];

const CATEGORIAS_API = {
    clasica: 'literatura_colombiana',
    poesia: 'Poesía_colombiana',
    historia: 'Historia_y_Crónicas_de_Colombia',
    infantil: 'Literatura_infantil_y_Juvenil_colombiana',
    contemporanea: 'Literatura_contemporánea',
    'realismo-magico': 'Realismo_mágico'
};
const ETIQUETAS_CATEGORIA = {
    clasica: 'Literatura colombiana',
    poesia: 'Poesía colombiana',
    historia: 'Historia y crónicas',
    infantil: 'Infantil y juvenil',
    contemporanea: 'Contemporánea',
    'realismo-magico': 'Realismo mágico'
};
const REGIONES_API = {
    caribe: 'Caribe',
    andina: 'Andina',
    pacifica: 'Pacífica',
    orinoquia: 'Orinoquía',
    amazonia: 'Amazónica',
    insular: 'Insular'
};

const formatoPesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });

/* ---------- utilidades ---------- */

// normaliza texto para que el buscador ignore tildes y mayúsculas
function normalizarTexto(texto) {
    return String(texto ?? '')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLocaleLowerCase('es');
}

function normalizarRegion(region = '') {
    const valor = normalizarTexto(region).replace(/[\s_-]+/g, '');
    const mapa = { caribe: 'caribe', andina: 'andina', pacifica: 'pacifica', orinoquia: 'orinoquia', amazonica: 'amazonia', amazonia: 'amazonia', insular: 'insular' };
    return mapa[valor] || '';
}

function normalizarCategoria(categoria = '') {
    const valor = normalizarTexto(categoria);
    if (CATEGORIAS_API[valor]) return valor;
    if (valor.includes('poesia')) return 'poesia';
    if (valor.includes('historia') || valor.includes('cronica')) return 'historia';
    if (valor.includes('infantil') || valor.includes('juvenil')) return 'infantil';
    if (valor.includes('realismo')) return 'realismo-magico';
    if (valor.includes('contemporanea')) return 'contemporanea';
    if (valor.includes('colombiana') || valor.includes('clasica')) return 'clasica';
    return '';
}

function libroEstaActivo(libro) {
    return libro.activo !== false;
}

function crear(etiqueta, clase, texto) {
    const el = document.createElement(etiqueta);
    if (clase) el.className = clase;
    if (texto !== undefined) el.textContent = texto;
    return el;
}

function generarIdLibro(libros) {
    const usados = new Set(libros.map((l) => String(l.idLibro ?? l.id ?? '').toLocaleUpperCase('es')));
    const caracteres = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (let intento = 0; intento < 100; intento += 1) {
        const azar = new Uint8Array(5);
        if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(azar);
        else azar.forEach((_, i) => { azar[i] = Math.floor(Math.random() * 256); });
        const id = `L${Array.from(azar, (v) => caracteres[v % caracteres.length]).join('')}`;
        if (!usados.has(id)) return id;
    }
    throw new Error('No se pudo generar un ID único para el libro. Inténtalo de nuevo.');
}

/** Valida una imagen elegida; devuelve el texto del problema o '' si está bien. */
function problemaDeImagen(archivo) {
    if (!archivo.type.startsWith('image/')) return 'El archivo debe ser una imagen (JPG, PNG o WebP).';
    if (archivo.size > TAMANO_MAXIMO_IMAGEN) return 'La imagen pesa más de 5 MB.';
    return '';
}

/* ---------- vista ---------- */

export async function inicializarFormularioLibros() {
    const tbody = document.querySelector('#tabla-libros');
    const formulario = document.querySelector('#form-libro');
    if (!tbody || !formulario) return;

    const buscador = document.querySelector('#buscar-libro');
    const paginacion = document.querySelector('#admin-paginas');
    const contador = document.querySelector('#contador-libros');
    const botonActualizar = document.querySelector('#boton-actualizar');
    const botonGuardar = document.querySelector('#boton-guardar');
    const botonLimpiar = document.querySelector('#boton-limpiar');
    const tituloFormulario = document.querySelector('#admin-form-titulo');
    const errorFormulario = document.querySelector('#form-libro-error');

    let libros = [];
    let estadoLista = 'cargando'; // cargando | listo | error
    let errorLista = null;
    let busqueda = '';
    let paginaActual = 1;
    let enEdicion = null;
    let guardando = false;
    let ignorarReset = false;
    const archivos = { imagen: null, imagenLateral: null, imagenAbierta: null };
    const urlsTemporales = {};

    /* ----- imágenes ----- */

    function ranura(campo) {
        return {
            entrada: formulario.elements[campo],
            vista: formulario.querySelector(`#preview-${campo}`),
            estado: formulario.querySelector(`#estado-${campo}`),
            quitar: formulario.querySelector(`[data-quitar-imagen="${campo}"]`)
        };
    }

    function pintarRanura(campo) {
        const { vista, estado, quitar } = ranura(campo);
        const def = IMAGENES.find((i) => i.campo === campo);
        const nueva = archivos[campo];
        const actual = enEdicion ? enEdicion[def.url] : '';
        if (urlsTemporales[campo]) { URL.revokeObjectURL(urlsTemporales[campo]); delete urlsTemporales[campo]; }

        const origen = nueva ? (urlsTemporales[campo] = URL.createObjectURL(nueva)) : actual;
        vista.replaceChildren();
        if (origen) {
            const img = document.createElement('img');
            img.src = origen;
            img.alt = `Vista previa de la imagen ${def.nombre}`;
            vista.appendChild(img);
            vista.dataset.vacio = 'false';
        } else {
            vista.appendChild(crear('i', 'bi bi-image')).setAttribute('aria-hidden', 'true');
            vista.appendChild(crear('span', '', def.obligatoria ? 'Portada' : def.campo === 'imagenLateral' ? 'Lomo o costado' : 'Páginas interiores'));
            vista.dataset.vacio = 'true';
        }

        if (nueva) {
            estado.textContent = actual ? 'Nueva imagen: reemplazará la actual al guardar.' : `Seleccionada: ${nueva.name}`;
            estado.className = 'admin-imagen-estado admin-imagen-estado-nueva';
        } else if (actual) {
            estado.textContent = 'Imagen actual. Elige otra solo si quieres cambiarla.';
            estado.className = 'admin-imagen-estado';
        } else {
            estado.textContent = enEdicion && !def.obligatoria ? 'Este libro aún no tiene esta imagen.' : '';
            estado.className = 'admin-imagen-estado';
        }
        quitar.hidden = !nueva;
    }

    function pintarTodasLasRanuras() {
        IMAGENES.forEach(({ campo }) => pintarRanura(campo));
    }

    function elegirImagen(campo) {
        const { entrada, estado } = ranura(campo);
        const archivo = entrada.files[0];
        if (!archivo) { archivos[campo] = null; pintarRanura(campo); return; }
        const problema = problemaDeImagen(archivo);
        if (problema) {
            entrada.value = '';
            archivos[campo] = null;
            pintarRanura(campo);
            estado.textContent = problema;
            estado.className = 'admin-imagen-estado admin-imagen-estado-error';
            return;
        }
        archivos[campo] = archivo;
        pintarRanura(campo);
    }

    function quitarImagen(campo) {
        const { entrada } = ranura(campo);
        entrada.value = '';
        archivos[campo] = null;
        pintarRanura(campo);
    }

    /* ----- errores del formulario ----- */

    function limpiarErrores() {
        errorFormulario.hidden = true;
        errorFormulario.textContent = '';
        formulario.querySelectorAll('[data-error-de]').forEach((p) => { p.hidden = true; p.textContent = ''; });
        formulario.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
    }

    function errorDeCampo(nombre, mensaje) {
        const campo = formulario.elements[nombre];
        const aviso = formulario.querySelector(`[data-error-de="${nombre}"]`);
        if (campo) campo.setAttribute('aria-invalid', 'true');
        if (aviso) { aviso.textContent = mensaje; aviso.hidden = false; }
    }

    function mostrarErrorFormulario(mensaje) {
        errorFormulario.textContent = mensaje;
        errorFormulario.hidden = false;
        errorFormulario.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    /** Devuelve los valores limpios o null si hay errores (que ya quedan marcados). */
    function validarFormulario() {
        limpiarErrores();
        const v = (n) => formulario.elements[n].value.trim();
        let primero = null;
        const falla = (nombre, mensaje) => { errorDeCampo(nombre, mensaje); primero ??= nombre; };

        if (!v('nombreLibro')) falla('nombreLibro', 'Escribe el nombre del libro.');
        if (!v('autor')) falla('autor', 'Escribe el autor.');
        if (!formulario.elements.categoria.value) falla('categoria', 'Elige una categoría.');
        if (!formulario.elements.region.value) falla('region', 'Elige una región.');
        if (!v('descripcion')) falla('descripcion', 'Escribe la descripción.');

        const precio = v('precio');
        if (precio === '' || !Number.isFinite(Number(precio)) || Number(precio) < 0) falla('precio', 'Escribe un precio válido (0 o más).');
        const stock = v('stock');
        if (stock === '' || !Number.isInteger(Number(stock)) || Number(stock) < 0) falla('stock', 'El stock debe ser un número entero de 0 o más.');
        const anio = v('anio');
        if (!Number.isInteger(Number(anio)) || Number(anio) < 1000 || Number(anio) > 9999) falla('anio', 'Escribe un año de cuatro cifras.');
        const paginas = v('paginas');
        if (paginas !== '' && (!Number.isInteger(Number(paginas)) || Number(paginas) < 1)) falla('paginas', 'Las páginas deben ser un entero mayor que 0.');

        if (!enEdicion && !archivos.imagen) {
            const { estado } = ranura('imagen');
            estado.textContent = 'Falta la imagen frontal (portada).';
            estado.className = 'admin-imagen-estado admin-imagen-estado-error';
            primero ??= 'imagen';
        }
        if (primero) {
            formulario.elements[primero]?.focus();
            if (primero === 'imagen') ranura('imagen').vista.scrollIntoView({ block: 'center' });
            return null;
        }

        return {
            titulo: v('nombreLibro'),
            autor: v('autor'),
            categoria: CATEGORIAS_API[formulario.elements.categoria.value],
            region: REGIONES_API[formulario.elements.region.value],
            descripcion: v('descripcion'),
            precio: Number(precio),
            stock: Number(stock),
            anio: Number(anio),
            editorial: v('editorial'),
            idioma: v('idioma'),
            formato: v('formato'),
            paginas: paginas === '' ? null : Number(paginas)
        };
    }

    function crearMultipart(datos, { incluirVacios }) {
        const cuerpo = new FormData();
        Object.entries(datos).forEach(([clave, valor]) => {
            if (valor === null || valor === undefined) return;
            if (valor === '' && !incluirVacios) return;
            cuerpo.append(clave, String(valor));
        });
        IMAGENES.forEach(({ campo }) => { if (archivos[campo]) cuerpo.append(campo, archivos[campo]); });
        return cuerpo;
    }

    /* ----- modo crear / editar ----- */

    function ponerModoCrear() {
        enEdicion = null;
        botonGuardar.textContent = 'Agregar libro';
        botonLimpiar.textContent = 'Limpiar';
        tituloFormulario.textContent = 'Agregar un nuevo libro';
        formulario.elements.imagen.required = true;
        IMAGENES.forEach(({ campo }) => { archivos[campo] = null; });
        pintarTodasLasRanuras();
    }

    function iniciarEdicion(libro) {
        limpiarErrores();
        ignorarReset = true;
        formulario.reset();
        ignorarReset = false;
        enEdicion = libro;
        IMAGENES.forEach(({ campo }) => { archivos[campo] = null; });
        const f = formulario.elements;
        f.nombreLibro.value = libro.titulo || libro.nombre || '';
        f.autor.value = libro.autor || '';
        f.editorial.value = libro.editorial || '';
        f.anio.value = libro.anio || '';
        f.formato.value = libro.formato || '';
        f.paginas.value = libro.paginas || '';
        f.idioma.value = libro.idioma || '';
        f.categoria.value = normalizarCategoria(libro.categoria);
        f.region.value = normalizarRegion(libro.region);
        f.descripcion.value = libro.descripcion || '';
        f.precio.value = libro.precio ?? '';
        f.stock.value = libro.stock ?? '';
        // un input file no se puede rellenar por código: la imagen actual se conserva si no se elige otra
        f.imagen.required = false;
        pintarTodasLasRanuras();
        if (libro.editorial || libro.formato || libro.paginas || libro.idioma) {
            formulario.querySelector('.admin-mas-datos').open = true;
        }
        botonGuardar.textContent = 'Actualizar libro';
        botonLimpiar.textContent = 'Cancelar edición';
        tituloFormulario.textContent = `Editar libro · ${libro.titulo || libro.nombre}`;
        formulario.scrollIntoView({ behavior: 'smooth', block: 'start' });
        f.nombreLibro.focus({ preventScroll: true });
    }

    function bloquearFormulario(bloqueado) {
        guardando = bloqueado;
        botonGuardar.disabled = bloqueado;
        botonLimpiar.disabled = bloqueado;
        if (bloqueado) botonGuardar.textContent = enEdicion ? 'Guardando cambios…' : 'Guardando libro…';
        else botonGuardar.textContent = enEdicion ? 'Actualizar libro' : 'Agregar libro';
        formulario.setAttribute('aria-busy', String(bloqueado));
    }

    /* ----- datos y tabla ----- */

    async function cargarLibros() {
        estadoLista = 'cargando';
        errorLista = null;
        botonActualizar.disabled = true;
        renderizarTabla();
        try {
            libros = await obtenerLibrosApi({ incluirInactivos: true });
            estadoLista = 'listo';
        } catch (error) {
            console.error('No se pudieron cargar los libros:', error);
            estadoLista = 'error';
            errorLista = error;
        } finally {
            botonActualizar.disabled = false;
        }
        renderizarTabla();
    }

    function filtrados() {
        const consulta = normalizarTexto(busqueda.trim());
        if (!consulta) return libros;
        return libros.filter((l) => [l.id, l.nombre, l.autor, ETIQUETAS_CATEGORIA[l.categoria], l.categoria, l.precio, l.stock]
            .some((campo) => normalizarTexto(campo).includes(consulta)));
    }

    function filaDeMensaje(contenido, clase = '') {
        const fila = crear('tr', 'admin-fila-mensaje');
        const celda = crear('td', clase);
        celda.colSpan = 7;
        if (typeof contenido === 'string') celda.textContent = contenido; else celda.append(...contenido);
        fila.appendChild(celda);
        return fila;
    }

    function celdaStock(libro) {
        const celda = crear('td', 'admin-celda-stock');
        const stock = Number(libro.stock) || 0;
        celda.appendChild(crear('span', 'admin-stock-unidades', `${stock} u.`));
        if (stock === 0) celda.appendChild(crear('span', 'admin-pastilla admin-pastilla-peligro', 'Agotado'));
        else if (stock <= UMBRAL_STOCK_BAJO) celda.appendChild(crear('span', 'admin-pastilla admin-pastilla-aviso', 'Bajo stock'));
        return celda;
    }

    function botonAccion(texto, icono, accion, libro, clase = '') {
        const boton = crear('button', `admin-accion ${clase}`.trim());
        boton.type = 'button';
        boton.dataset.accionProducto = accion;
        boton.dataset.idProducto = libro.id;
        const i = crear('i', `bi ${icono}`);
        i.setAttribute('aria-hidden', 'true');
        boton.append(i, ` ${texto}`);
        boton.setAttribute('aria-label', `${texto}: ${libro.nombre}`);
        if (accion === 'eliminar') {
            // solo icono para que quepan las tres acciones; el nombre accesible y el título dicen "Eliminar"
            boton.replaceChildren(i);
            boton.title = `Eliminar: ${libro.nombre}`;
        }
        return boton;
    }

    function filaDeLibro(libro) {
        const fila = crear('tr', libroEstaActivo(libro) ? '' : 'admin-fila-inactiva');

        fila.appendChild(crear('td', 'admin-celda-id', libro.id));

        const celdaPortada = crear('td');
        if (libro.imagen) {
            const img = document.createElement('img');
            img.className = 'admin-miniatura';
            img.src = libro.imagen;
            img.alt = `Portada de ${libro.nombre}`;
            img.width = 44; img.height = 60;
            img.loading = 'lazy';
            celdaPortada.appendChild(img);
        } else {
            const vacio = crear('span', 'admin-miniatura admin-miniatura-vacia');
            vacio.innerHTML = '<i class="bi bi-image" aria-hidden="true"></i>';
            vacio.title = 'Sin imagen';
            celdaPortada.appendChild(vacio);
        }
        fila.appendChild(celdaPortada);

        const celdaNombre = crear('td', 'admin-celda-nombre');
        celdaNombre.append(crear('strong', '', libro.nombre), crear('span', '', libro.autor || ''));
        fila.appendChild(celdaNombre);

        const celdaCategoria = crear('td');
        celdaCategoria.appendChild(crear('span', 'admin-pastilla admin-pastilla-categoria', ETIQUETAS_CATEGORIA[libro.categoria] || '—'));
        fila.appendChild(celdaCategoria);

        fila.appendChild(crear('td', 'admin-celda-precio', formatoPesos.format(Number(libro.precio) || 0)));
        fila.appendChild(celdaStock(libro));

        const activo = libroEstaActivo(libro);
        if (!activo) celdaNombre.appendChild(crear('span', 'admin-pastilla admin-pastilla-neutra', 'Inactivo · oculto del catálogo'));

        const celdaAcciones = crear('td');
        const grupo = crear('div', 'admin-acciones');
        grupo.append(
            botonAccion('Editar', 'bi-pencil', 'editar', libro),
            activo
                ? botonAccion('Desactivar', 'bi-eye-slash', 'desactivar', libro)
                : botonAccion('Reactivar', 'bi-arrow-repeat', 'activar', libro),
            botonAccion('Eliminar', 'bi-trash3', 'eliminar', libro, 'admin-accion-peligro')
        );
        celdaAcciones.appendChild(grupo);
        fila.appendChild(celdaAcciones);
        return fila;
    }

    function pintarPaginacion(totalPaginas) {
        paginacion.replaceChildren();
        const agregar = (texto, pagina, { activo = false, desactivado = false, etiqueta = '' } = {}) => {
            const li = crear('li');
            const boton = crear('button', `admin-pagina${activo ? ' admin-pagina-activa' : ''}`, texto);
            boton.type = 'button';
            boton.dataset.paginaAdmin = pagina;
            boton.disabled = desactivado;
            if (etiqueta) boton.setAttribute('aria-label', etiqueta);
            if (activo) boton.setAttribute('aria-current', 'page');
            li.appendChild(boton);
            paginacion.appendChild(li);
        };
        if (totalPaginas <= 1) return;
        agregar('Anterior', paginaActual - 1, { desactivado: paginaActual === 1 });
        for (let n = 1; n <= totalPaginas; n += 1) agregar(String(n), n, { activo: n === paginaActual, etiqueta: `Página ${n}` });
        agregar('Siguiente', paginaActual + 1, { desactivado: paginaActual === totalPaginas });
    }

    function renderizarTabla() {
        tbody.replaceChildren();
        tbody.closest('table').setAttribute('aria-busy', String(estadoLista === 'cargando'));

        if (estadoLista === 'cargando') {
            contador.textContent = '…';
            tbody.appendChild(filaDeMensaje('Cargando libros…', 'admin-mensaje-carga'));
            pintarPaginacion(0);
            return;
        }
        if (estadoLista === 'error') {
            contador.textContent = '—';
            const texto = crear('span', '', mensajeDeError(errorLista, 'ver los libros'));
            texto.setAttribute('role', 'alert');
            const contenido = [texto];
            if (![401, 403].includes(Number(errorLista?.status))) {
                const reintentar = crear('button', 'admin-boton admin-boton-dorado admin-boton-chico', 'Reintentar');
                reintentar.type = 'button';
                reintentar.dataset.reintentar = 'libros';
                contenido.push(reintentar);
            }
            tbody.appendChild(filaDeMensaje(contenido, 'admin-mensaje-error'));
            pintarPaginacion(0);
            return;
        }

        contador.textContent = `${libros.length} ${libros.length === 1 ? 'libro' : 'libros'}`;
        const lista = filtrados();
        if (lista.length === 0) {
            tbody.appendChild(filaDeMensaje(
                libros.length === 0 ? 'Todavía no hay libros registrados. Agrega el primero con el formulario de arriba.' : 'Ningún libro coincide con tu búsqueda.',
                'admin-mensaje-vacio'
            ));
            pintarPaginacion(0);
            return;
        }

        const totalPaginas = Math.max(1, Math.ceil(lista.length / LIBROS_POR_PAGINA));
        paginaActual = Math.min(Math.max(1, paginaActual), totalPaginas);
        const inicio = (paginaActual - 1) * LIBROS_POR_PAGINA;
        lista.slice(inicio, inicio + LIBROS_POR_PAGINA).forEach((libro) => tbody.appendChild(filaDeLibro(libro)));
        pintarPaginacion(totalPaginas);
    }

    async function recargarTodo() {
        await Promise.all([cargarLibros(), cargarEstadoStock()]);
    }

    /* ----- acciones sobre un libro ----- */

    async function ejecutar(descripcion, tarea, exito) {
        try {
            await tarea();
            avisar(exito, 'exito');
        } catch (error) {
            console.error(`No se pudo ${descripcion}:`, error);
            if (error?.status !== 401) avisar(mensajeDeError(error, descripcion), 'error');
            return false;
        }
        await recargarTodo();
        return true;
    }

    async function desactivar(libro) {
        const ok = await confirmarAdmin({
            titulo: 'Desactivar libro',
            mensaje: `"${libro.nombre}" dejará de aparecer en el catálogo, pero se conserva su historial. Puedes reactivarlo cuando quieras.`,
            textoConfirmar: 'Desactivar',
            peligro: true
        });
        if (!ok) return;
        const hecho = await ejecutar('desactivar el libro',
            () => pedir(`/api/libros/${encodeURIComponent(libro.id)}`, { metodo: 'DELETE' }),
            `Desactivaste "${libro.nombre}".`);
        if (hecho && enEdicion && String(enEdicion.id) === String(libro.id)) formulario.reset();
    }

    async function reactivar(libro) {
        await ejecutar('reactivar el libro',
            () => pedir(`/api/libros/${encodeURIComponent(libro.id)}/activar`, { metodo: 'PATCH' }),
            `Reactivaste "${libro.nombre}".`);
    }

    async function eliminar(libro) {
        const ok = await confirmarAdmin({
            titulo: 'Eliminar libro para siempre',
            mensaje: `Vas a eliminar "${libro.nombre}" junto con sus imágenes. No se puede deshacer. Si el libro ya tiene pedidos, el sistema no lo permitirá y podrás desactivarlo.`,
            textoConfirmar: 'Eliminar definitivamente',
            peligro: true
        });
        if (!ok) return;
        try {
            await pedir(`/api/libros/${encodeURIComponent(libro.id)}/permanente`, { metodo: 'DELETE' });
        } catch (error) {
            console.error('No se pudo eliminar el libro:', error);
            if (error?.status === 409) {
                avisar(`"${libro.nombre}" tiene pedidos asociados y no se puede eliminar. Desactívalo para quitarlo del catálogo.`, 'error');
            } else if (error?.status !== 401) {
                avisar(mensajeDeError(error, 'eliminar el libro'), 'error');
            }
            return;
        }
        avisar(`Eliminaste "${libro.nombre}".`, 'exito');
        if (enEdicion && String(enEdicion.id) === String(libro.id)) formulario.reset();
        await recargarTodo();
    }

    /* ----- eventos ----- */

    buscador?.addEventListener('input', (e) => {
        busqueda = e.target.value;
        paginaActual = 1;
        renderizarTabla();
    });

    paginacion.addEventListener('click', (e) => {
        const boton = e.target.closest('[data-pagina-admin]');
        if (!boton || boton.disabled) return;
        paginaActual = Number(boton.dataset.paginaAdmin);
        renderizarTabla();
        document.querySelector('#admin-lista-titulo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    botonActualizar.addEventListener('click', () => { void recargarTodo(); });

    tbody.addEventListener('click', (e) => {
        if (e.target.closest('[data-reintentar]')) { void cargarLibros(); return; }
        const boton = e.target.closest('[data-accion-producto]');
        if (!boton) return;
        const libro = libros.find((l) => String(l.id) === boton.dataset.idProducto);
        if (!libro) return;
        const accion = boton.dataset.accionProducto;
        if (accion === 'editar') iniciarEdicion(libro);
        else if (accion === 'desactivar') void desactivar(libro);
        else if (accion === 'activar') void reactivar(libro);
        else if (accion === 'eliminar') void eliminar(libro);
    });

    IMAGENES.forEach(({ campo }) => {
        ranura(campo).entrada.addEventListener('change', () => elegirImagen(campo));
    });
    formulario.addEventListener('click', (e) => {
        const quitar = e.target.closest('[data-quitar-imagen]');
        if (quitar) quitarImagen(quitar.dataset.quitarImagen);
    });

    formulario.addEventListener('reset', () => {
        if (ignorarReset) return;
        limpiarErrores();
        // el reset del navegador vacía los inputs al terminar el evento; el estado se alinea después
        setTimeout(ponerModoCrear, 0);
    });

    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        if (guardando) return;
        const datos = validarFormulario();
        if (!datos) return;

        const editando = enEdicion;
        const hayImagenNueva = IMAGENES.some(({ campo }) => archivos[campo]);
        bloquearFormulario(true);
        try {
            if (editando) {
                const ruta = `/api/libros/${encodeURIComponent(editando.id)}`;
                // con imágenes nuevas va multipart (solo las elegidas; las demás se conservan); sin ellas, JSON
                const cuerpo = hayImagenNueva ? crearMultipart(datos, { incluirVacios: true }) : { ...datos };
                await pedir(ruta, { metodo: 'PUT', cuerpo });
            } else {
                const cuerpo = crearMultipart({ idLibro: generarIdLibro(libros), ...datos }, { incluirVacios: false });
                await pedir('/api/libros', { metodo: 'POST', cuerpo });
            }
        } catch (error) {
            console.error('No se pudo guardar el libro:', error);
            bloquearFormulario(false);
            if (error?.status !== 401) mostrarErrorFormulario(mensajeDeError(error, editando ? 'actualizar el libro' : 'agregar libros'));
            return;
        }

        bloquearFormulario(false);
        avisar(editando ? `Actualizaste "${datos.titulo}".` : `Agregaste "${datos.titulo}" al catálogo.`, 'exito');
        formulario.reset();
        if (!editando) { busqueda = ''; if (buscador) buscador.value = ''; }
        await recargarTodo();
        if (!editando) {
            paginaActual = Math.max(1, Math.ceil(filtrados().length / LIBROS_POR_PAGINA));
            renderizarTabla();
        }
    });

    ponerModoCrear();
    await Promise.all([cargarLibros(), cargarEstadoStock()]);
}
