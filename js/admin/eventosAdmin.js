import { obtenerLibrosApi } from '../productosStorage.js';
import { pedir } from '../api.js';

const PRODUCTOS_POR_PAGINA = 10;
const TAMANO_MAXIMO_PORTADA = 5 * 1024 * 1024;

// obtiene desde la API los libros disponibles para administrar
async function cargarProductosBaseCatalogo() {
    return obtenerLibrosApi({ incluirInactivos: true });
}

function listaDe(respuesta) {
    if (Array.isArray(respuesta)) return respuesta;
    if (Array.isArray(respuesta?.content)) return respuesta.content;
    if (Array.isArray(respuesta?.pedidos)) return respuesta.pedidos;
    if (Array.isArray(respuesta?.detalles)) return respuesta.detalles;
    return [];
}

function idLibroDe(detalle) {
    const libro = detalle.libro || detalle.producto || {};
    return detalle.idLibro ?? detalle.id_libro ?? detalle.libroId ?? detalle.libro_id
        ?? libro.idLibro ?? libro.id_libro ?? libro.id;
}

function productoEstaActivo(producto) {
    if (typeof producto.activo === 'boolean') return producto.activo;
    const estado = String(producto.estado || '').toLocaleLowerCase('es');
    return !['inactivo', 'desactivado', 'inactive', 'false'].includes(estado);
}

async function consultarLibrosConPedidos() {
    const ids = new Set();
    let verificado = true;
    const primeraPagina = await pedir('/api/pedidos');
    const pedidos = listaDe(primeraPagina);
    if (Number(primeraPagina?.totalPages) > 1) {
        const paginas = await Promise.all(Array.from(
            { length: Number(primeraPagina.totalPages) - 1 },
            (_, indice) => {
                const query = new URLSearchParams({ pagina: String(indice + 1), tamano: '100' });
                return pedir(`/api/pedidos?${query}`);
            }
        ));
        paginas.forEach((pagina) => pedidos.push(...listaDe(pagina)));
    }

    for (const pedido of pedidos) {
        let detalles = listaDe(pedido.detalles || pedido.productos);
        if (!detalles.length) {
            const idPedido = pedido.idPedido ?? pedido.id;
            if (idPedido === undefined || idPedido === null) {
                verificado = false;
                continue;
            }
            try {
                detalles = listaDe(await pedir(`/api/pedidos/${encodeURIComponent(idPedido)}/detalles`));
            } catch (error) {
                console.error(`No se pudieron verificar los detalles del pedido ${idPedido}:`, error);
                verificado = false;
                continue;
            }
        }
        if (detalles.length === 0) verificado = false;
        detalles.forEach((detalle) => {
            const idLibro = idLibroDe(detalle);
            if (idLibro === undefined || idLibro === null) verificado = false;
            else ids.add(String(idLibro));
        });
    }
    return { ids, verificado };
}

// convierte la imagen elegida en datos que se pueden guardar en localstorage
function leerImagenComoDataURL(archivo) {
    return new Promise((resolve, reject) => {
        const lector = new FileReader();

        lector.addEventListener('load', () => resolve(lector.result));
        lector.addEventListener('error', () => reject(lector.error));
        lector.readAsDataURL(archivo);
    });
}

function validarPortadaParaApi(archivo) {
    if (!archivo) throw new Error('Selecciona la imagen de portada.');
    if (!archivo.type.startsWith('image/')) {
        throw new Error('La portada debe ser un archivo de imagen.');
    }
    if (archivo.size > TAMANO_MAXIMO_PORTADA) {
        throw new Error('La portada debe pesar 5 MB o menos.');
    }
    return archivo;
}

function generarIdLibro(productos) {
    const idsExistentes = new Set(productos.map((producto) =>
        String(producto.idLibro ?? producto.id ?? '').toLocaleUpperCase('es')
    ));

    for (let intento = 0; intento < 100; intento += 1) {
        const aleatorio = new Uint8Array(5);
        if (globalThis.crypto?.getRandomValues) {
            globalThis.crypto.getRandomValues(aleatorio);
        } else {
            aleatorio.forEach((_, indice) => {
                aleatorio[indice] = Math.floor(Math.random() * 256);
            });
        }
        const caracteres = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const id = `L${Array.from(aleatorio, (valor) => caracteres[valor % caracteres.length]).join('')}`;
        if (!idsExistentes.has(id)) return id;
    }

    throw new Error('No se pudo generar un ID único para el libro. Inténtalo de nuevo.');
}

function crearLibroMultipart(libro, portada) {
    const datos = new FormData();
    Object.entries(libro).forEach(([campo, valor]) => {
        if (valor !== null && valor !== undefined && campo !== 'imagenUrl') {
            datos.append(campo, String(valor));
        }
    });
    datos.append('imagen', portada);
    return datos;
}

// normaliza texto para que el buscador ignore tildes y mayusculas
function normalizarTexto(texto) {
    return String(texto)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('es');
}

// adapta categorías antiguas a las seis opciones actuales del formulario
function normalizarCategoriaAdmin(categoria = '') {
    const valor = normalizarTexto(categoria);

    if (valor.includes('poesia')) return 'poesia';
    if (valor.includes('historia') || valor.includes('cronica')) return 'historia';
    if (valor.includes('infantil') || valor.includes('juvenil')) return 'infantil';
    if (valor.includes('clasica') || valor.includes('novela') || valor.includes('literatura_colombiana')) return 'clasica';
    if (valor.includes('realismo')) return 'realismo-magico';
    if (valor.includes('contemporanea')) return 'contemporanea';

    return 'contemporanea';
}

function normalizarRegionAdmin(region = '') {
    const valor = normalizarTexto(region).replace(/[\s_-]+/g, '');
    if (valor === 'caribe') return 'caribe';
    if (valor === 'andina') return 'andina';
    if (valor === 'pacifica') return 'pacifica';
    if (valor === 'orinoquia') return 'orinoquia';
    if (valor === 'amazonia') return 'amazonia';
    if (valor === 'insular') return 'insular';
    return '';
}

// prepara el formulario, la tabla, las ediciones y la paginacion de libros
export async function inicializarFormularioLibros() {
    const tbody = document.querySelector('#tabla-libros');
    const formulario = document.querySelector('#form-libro');
    const buscador = document.querySelector('#buscar-libro');
    const paginacion = document.querySelector('#admin-paginas');

    if (!tbody || !formulario) {
        console.error('No se encontró la tabla o el formulario de libros.');
        return;
    }

    let datos = [];
    let errorCarga = '';
    try {
        datos = await cargarProductosBaseCatalogo();
    } catch (error) {
        errorCarga = error.message || 'No se pudieron cargar los libros desde la API.';
        console.error(errorCarga, error);
    }
    let idsLibrosConPedidos = new Set();
    let historialPedidosVerificado = false;
    let terminoBusqueda = '';
    let productoEnEdicion = null;
    let paginaActual = 1;
    const categoriasApi = {
        clasica: 'literatura_colombiana',
        poesia: 'Poesía_colombiana',
        historia: 'Historia_y_Crónicas_de_Colombia',
        infantil: 'Literatura_infantil_y_Juvenil_colombiana',
        contemporanea: 'Literatura_contemporánea',
        'realismo-magico': 'Realismo_mágico'
    };
    const regionesApi = {
        caribe: 'Caribe',
        andina: 'Andina',
        pacifica: 'Pacífica',
        orinoquia: 'Orinoquía',
        amazonia: 'Amazónica',
        insular: 'Insular'
    };

    const botonEnviar = formulario.querySelector('button[type="submit"]');
    const botonReset = formulario.querySelector('button[type="reset"]');
    const campoImagen = formulario.elements['imagen'];
    const campoDescripcion = formulario.elements['descripcion'];
    const campoRegion = formulario.elements['region'];
    const previewImagen = formulario.querySelector('#preview-imagen');

    // actualiza el cuadro con una portada o con el icono vacio
    function mostrarVistaPrevia(origen = '') {
        if (!previewImagen) return;
        previewImagen.replaceChildren();
        if (!origen) {
            const icono = document.createElement('i');
            icono.className = 'bi bi-image fs-1';
            previewImagen.appendChild(icono);
            return;
        }

        const imagen = document.createElement('img');
        imagen.src = origen;
        imagen.alt = 'Vista previa de la portada del libro';
        previewImagen.appendChild(imagen);
    }

    // muestra los libros del backend en la tabla del administrador
    function obtenerProductosVisibles() {
        return datos.map((producto) => ({ ...producto, origen: 'api' }));
    }

    // crea los botones de administración de una fila
    function crearBotonAccion(texto, accion, producto, { disabled = false, title = '' } = {}) {
        const boton = document.createElement('button');
        boton.type = 'button';
        const clases = {
            editar: 'btn btn-outline-secondary btn-sm',
            desactivar: 'btn btn-outline-danger btn-sm',
            activar: 'btn btn-outline-success btn-sm',
            eliminar: 'btn btn-outline-danger btn-sm'
        };
        boton.className = clases[accion] || 'btn btn-outline-secondary btn-sm';
        boton.textContent = texto;
        boton.dataset.accionProducto = accion;
        boton.dataset.idProducto = producto.id;
        boton.dataset.origenProducto = producto.origen;
        boton.disabled = disabled;
        if (title) boton.title = title;
        return boton;
    }

    // dibuja diez productos por pagina y genera controles segun el total
    function renderizarTabla() {
        tbody.innerHTML = '';

        const consulta = normalizarTexto(terminoBusqueda.trim());
        const productosFiltrados = obtenerProductosVisibles().filter((producto) => {
            const campos = [
                producto.id,
                producto.nombre,
                producto.categoria,
                producto.descripcion,
                producto.precio,
                producto.stock
            ];

            return campos.some((campo) => normalizarTexto(campo).includes(consulta));
        });

        const totalPaginas = Math.max(1, Math.ceil(productosFiltrados.length / PRODUCTOS_POR_PAGINA));
        paginaActual = Math.min(paginaActual, totalPaginas);
        paginacion?.replaceChildren();

        // agrega un control individual a la navegacion entre paginas
        function agregarBotonPagina(texto, pagina, { activo = false, deshabilitado = false, etiqueta = '' } = {}) {
            const item = document.createElement('li');
            item.className = `page-item${activo ? ' active' : ''}${deshabilitado ? ' disabled' : ''}`;
            const boton = document.createElement('button');
            boton.type = 'button';
            boton.className = 'page-link';
            boton.textContent = texto;
            boton.dataset.paginaAdmin = pagina;
            if (etiqueta) boton.setAttribute('aria-label', etiqueta);
            if (activo) boton.setAttribute('aria-current', 'page');
            boton.disabled = deshabilitado;
            item.appendChild(boton);
            paginacion?.appendChild(item);
        }

        agregarBotonPagina('‹', paginaActual - 1, { deshabilitado: paginaActual === 1, etiqueta: 'Página anterior' });
        for (let numero = 1; numero <= totalPaginas; numero += 1) {
            agregarBotonPagina(String(numero), numero, { activo: numero === paginaActual });
        }
        agregarBotonPagina('›', paginaActual + 1, { deshabilitado: paginaActual === totalPaginas, etiqueta: 'Página siguiente' });

        if (productosFiltrados.length === 0) {
            const filaVacia = document.createElement('tr');
            const celdaVacia = document.createElement('td');
            celdaVacia.colSpan = 8;
            celdaVacia.className = 'text-center text-muted py-4';
            celdaVacia.textContent = errorCarga || 'No se encontraron productos.';
            filaVacia.appendChild(celdaVacia);
            tbody.appendChild(filaVacia);
            return;
        }

        const inicio = (paginaActual - 1) * PRODUCTOS_POR_PAGINA;
        productosFiltrados.slice(inicio, inicio + PRODUCTOS_POR_PAGINA).forEach((producto) => {
            const fila = document.createElement('tr');

            const celdaId = document.createElement('td');
            celdaId.className = 'admin-table-id';
            celdaId.textContent = producto.id;

            const celdaImagen = document.createElement('td');
            if (producto.imagen) {
                const imagen = document.createElement('img');
                imagen.src = producto.imagen;
                imagen.alt = `Portada de ${producto.nombre}`;
                imagen.width = 50;
                imagen.height = 65;
                imagen.style.objectFit = 'cover';
                celdaImagen.appendChild(imagen);
            } else {
                const iconoImagen = document.createElement('i');
                iconoImagen.className = 'bi bi-image';
                celdaImagen.appendChild(iconoImagen);
            }

            const celdaNombre = document.createElement('td');
            celdaNombre.textContent = producto.nombre;

            const celdaPrecio = document.createElement('td');
            celdaPrecio.textContent = `$${Number(producto.precio).toLocaleString('es-CO')}`;

            const celdaStock = document.createElement('td');
            celdaStock.textContent = producto.stock;

            const celdaRegion = document.createElement('td');
            const nombresRegiones = {
                caribe: 'Caribe',
                andina: 'Andina',
                pacifica: 'Pacífica',
                orinoquia: 'Orinoquía',
                amazonia: 'Amazónica',
                insular: 'Insular'
            };
            celdaRegion.textContent = nombresRegiones[normalizarRegionAdmin(producto.region)] || '—';

            const activo = productoEstaActivo(producto);
            const celdaEstado = document.createElement('td');
            celdaEstado.textContent = activo ? 'Activo' : 'Inactivo';

            const celdaAcciones = document.createElement('td');
            const grupoAcciones = document.createElement('div');
            grupoAcciones.className = 'admin-table-actions d-flex gap-1 flex-wrap justify-content-center';
            const tienePedidos = idsLibrosConPedidos.has(String(producto.id));
            grupoAcciones.append(
                crearBotonAccion('Editar', 'editar', producto),
                crearBotonAccion(activo ? 'Desactivar' : 'Reactivar', activo ? 'desactivar' : 'activar', producto),
                crearBotonAccion(
                    'Eliminar',
                    'eliminar',
                    producto,
                    {
                        disabled: !historialPedidosVerificado || tienePedidos,
                        title: !historialPedidosVerificado
                            ? 'No se pudo verificar el historial de pedidos.'
                            : tienePedidos
                                ? 'No se puede eliminar: este libro tiene pedidos asociados.'
                                : 'Eliminar permanentemente este libro.'
                    }
                )
            );
            celdaAcciones.append(grupoAcciones);

            fila.append(
                celdaId,
                celdaImagen,
                celdaNombre,
                celdaPrecio,
                celdaStock,
                celdaRegion,
                celdaEstado,
                celdaAcciones
            );

            tbody.appendChild(fila);
        });
    }

    // restaura el formulario al modo de creacion y limpia la vista previa
    function finalizarEdicion() {
        productoEnEdicion = null;
        botonEnviar.textContent = 'Agregar libro';
        if (botonReset) botonReset.textContent = 'Limpiar';
        campoImagen.required = true;
        campoDescripcion.required = true;
        mostrarVistaPrevia();
    }

    // carga en el formulario los datos del producto seleccionado
    function iniciarEdicion(producto) {
        productoEnEdicion = { id: producto.id, origen: producto.origen };
        formulario.elements['nombreLibro'].value = producto.nombre;
        formulario.elements['autor'].value = producto.autor || '';
        formulario.elements['editorial'].value = producto.editorial || '';
        formulario.elements['anio'].value = producto.anio || '';
        formulario.elements['formato'].value = producto.formato || '';
        formulario.elements['paginas'].value = producto.paginas || '';
        formulario.elements['idioma'].value = producto.idioma || '';
        formulario.elements['categoria'].value = normalizarCategoriaAdmin(producto.categoria);
        campoRegion.value = normalizarRegionAdmin(producto.region);
        formulario.elements['descripcion'].value = producto.descripcion;
        formulario.elements['precio'].value = producto.precio;
        formulario.elements['stock'].value = producto.stock;

        // el navegador no permite rellenar un input file por código.
        // si no se elige una imagen nueva, se conserva la imagen actual.
        campoImagen.value = '';
        campoImagen.required = false;
        campoDescripcion.required = false;
        mostrarVistaPrevia(producto.imagen);
        botonEnviar.textContent = 'Actualizar libro';
        if (botonReset) botonReset.textContent = 'Cancelar edición';
        formulario.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    async function refrescarLibros() {
        datos = await cargarProductosBaseCatalogo();
        errorCarga = '';
        renderizarTabla();
    }

    async function activarProducto(producto) {
        await pedir(`/api/libros/${encodeURIComponent(producto.id)}/activar`, { metodo: 'PATCH' });
        await refrescarLibros();
    }

    // conserva el registro y su historial, pero lo desactiva en el catálogo
    async function desactivarProducto(producto) {
        const confirmacion = confirm(`¿Quieres desactivar "${producto.nombre}"? Dejará de aparecer en el catálogo.`);
        if (!confirmacion) return;
        await pedir(`/api/libros/${encodeURIComponent(producto.id)}`, { metodo: 'DELETE' });
        await refrescarLibros();
        if (String(productoEnEdicion?.id) === String(producto.id)) formulario.reset();
    }

    // eliminación permanente, disponible solo cuando el libro no tiene pedidos asociados
    async function eliminarProductoPermanente(producto) {
        if (!historialPedidosVerificado) {
            throw new Error('No se pudo comprobar el historial; la eliminación permanente está bloqueada.');
        }
        if (idsLibrosConPedidos.has(String(producto.id))) {
            throw new Error('Este libro tiene pedidos asociados y no se puede eliminar permanentemente.');
        }
        const confirmacion = confirm(`¿Eliminar permanentemente "${producto.nombre}"? Esta acción no se puede deshacer.`);
        if (!confirmacion) return;
        await pedir(`/api/libros/${encodeURIComponent(producto.id)}/permanente`, { metodo: 'DELETE' });
        await refrescarLibros();
        if (String(productoEnEdicion?.id) === String(producto.id)) formulario.reset();
    }

    renderizarTabla();
    console.log('Productos del catálogo y productos guardados:');
    console.log(JSON.stringify(obtenerProductosVisibles(), null, 2));

    // actualiza la tabla y reinicia la pagina al buscar
    buscador?.addEventListener('input', (evento) => {
        terminoBusqueda = evento.target.value;
        paginaActual = 1;
        renderizarTabla();
    });

    // cambia la pagina visible al usar sus controles
    paginacion?.addEventListener('click', (evento) => {
        const boton = evento.target.closest('[data-pagina-admin]');
        if (!boton || boton.disabled) return;
        paginaActual = Number(boton.dataset.paginaAdmin);
        renderizarTabla();
    });

    // atiende las acciones de cada fila mediante delegacion de eventos
    tbody.addEventListener('click', async (evento) => {
        const boton = evento.target.closest('[data-accion-producto]');
        if (!boton) return;

        const id = boton.dataset.idProducto;
        const origen = boton.dataset.origenProducto;
        const producto = obtenerProductosVisibles().find(
            (item) => String(item.id) === String(id) && item.origen === origen
        );

        if (!producto) return;

        if (boton.dataset.accionProducto === 'editar') {
            iniciarEdicion(producto);
        } else if (boton.dataset.accionProducto === 'desactivar') {
            try {
                await desactivarProducto(producto);
            } catch (error) {
                console.error('No se pudo desactivar el libro:', error);
                alert(error.message || 'No se pudo desactivar el libro. Inténtalo de nuevo.');
            }
        } else if (boton.dataset.accionProducto === 'activar') {
            try {
                await activarProducto(producto);
            } catch (error) {
                console.error('No se pudo reactivar el libro:', error);
                alert(error.message || 'No se pudo activar el libro. Inténtalo de nuevo.');
            }
        } else if (boton.dataset.accionProducto === 'eliminar') {
            try {
                await eliminarProductoPermanente(producto);
            } catch (error) {
                console.error('No se pudo eliminar permanentemente el libro:', error);
                alert(error.message || 'No se pudo eliminar permanentemente. Si tiene pedidos asociados, primero debe conservarse su historial.');
            }
        }
    });

    formulario.addEventListener('reset', () => {
        finalizarEdicion();
    });

    // muestra la portada apenas se selecciona un archivo
    campoImagen.addEventListener('change', async () => {
        const archivo = campoImagen.files[0];
        if (!archivo) {
            mostrarVistaPrevia();
            return;
        }

        try {
            mostrarVistaPrevia(await leerImagenComoDataURL(archivo));
        } catch (error) {
            console.error('No se pudo mostrar la vista previa de la portada:', error);
            mostrarVistaPrevia();
        }
    });

    // valida y guarda productos nuevos o cambios de productos existentes
    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();

        const estabaEditando = Boolean(productoEnEdicion);
        const valores = new FormData(formulario);
        const archivoImagen = campoImagen.files[0];

        try {
            const productoOriginal = productoEnEdicion
                ? obtenerProductosVisibles().find(
                    (item) => String(item.id) === String(productoEnEdicion.id)
                        && item.origen === productoEnEdicion.origen
                )
                : null;

            const imagenPrincipal = productoOriginal?.imagen || '';
            const nuevoProducto = {
                titulo: valores.get('nombreLibro').toString().trim(),
                autor: valores.get('autor').toString().trim(),
                editorial: valores.get('editorial').toString().trim(),
                categoria: categoriasApi[valores.get('categoria').toString()] || valores.get('categoria').toString(),
                region: regionesApi[valores.get('region')?.toString().trim()] || null,
                descripcion: valores.get('descripcion').toString().trim(),
                precio: Number(valores.get('precio')),
                stock: Number(valores.get('stock')),
                imagenUrl: imagenPrincipal,
                anio: Number(valores.get('anio')),
                formato: valores.get('formato').toString().trim(),
                paginas: Number(valores.get('paginas')),
                idioma: valores.get('idioma').toString().trim()
            };

            if (productoOriginal) {
                const cuerpoActualizacion = archivoImagen
                    ? crearLibroMultipart(nuevoProducto, validarPortadaParaApi(archivoImagen))
                    : nuevoProducto;
                await pedir(`/api/libros/${encodeURIComponent(productoOriginal.id)}`, {
                    metodo: 'PUT', cuerpo: cuerpoActualizacion
                });
            } else {
                const portada = validarPortadaParaApi(archivoImagen);
                const libroNuevo = {
                    ...nuevoProducto,
                    idLibro: generarIdLibro(datos)
                };
                await pedir('/api/libros', {
                    metodo: 'POST',
                    cuerpo: crearLibroMultipart(libroNuevo, portada)
                });
            }
            datos = await cargarProductosBaseCatalogo();
            errorCarga = '';

            if (!estabaEditando) {
                terminoBusqueda = '';
                if (buscador) buscador.value = '';
                paginaActual = Math.ceil(obtenerProductosVisibles().length / PRODUCTOS_POR_PAGINA);
            }

            renderizarTabla();

            formulario.reset();
        } catch (error) {
            console.error('No se pudo guardar el producto:', error);
            alert(error.message || 'No se pudo guardar el producto en la API.');
        }
    });

    // La tabla aparece sin esperar a recorrer el historial de pedidos.
    // Los botones de eliminación siguen bloqueados hasta terminar la comprobación.
    consultarLibrosConPedidos()
        .then(({ ids, verificado }) => {
            idsLibrosConPedidos = ids;
            historialPedidosVerificado = verificado;
            renderizarTabla();
        })
        .catch((error) => {
            console.error('No se pudo verificar qué libros tienen pedidos:', error);
            historialPedidosVerificado = false;
            renderizarTabla();
        });
}
