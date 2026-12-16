import { obtenerLibrosApi } from './productosStorage.js';
import { alternarFavorito, obtenerFavoritos } from './favoritosStorage.js';
import { agregarAlCarrito, pintarBotonCarrito } from './carrito.js';

const NOMBRES_CATEGORIAS = {
    clasica: 'Literatura clásica colombiana',
    poesia: 'Poesía_colombiana',
    historia: 'Historia y Crónicas de Colombia',
    infantil: 'Literatura infantil y Juvenil colombiana',
    contemporanea: 'Literatura contemporánea',
    'realismo-magico': 'Realismo mágico'
};

function obtenerCategorias(producto) {
    const categorias = producto.categorias || producto.categoria || '';
    return String(categorias)
        .split(/\s+/)
        .filter(Boolean)
        .map((categoria) => NOMBRES_CATEGORIAS[categoria] || categoria)
        .join(' · ');
}

function usarValorDisponible(valor, respaldo) {
    const texto = String(valor ?? '').trim();
    if (!texto || texto.toLowerCase() === 'por definir') return respaldo || '';
    return texto;
}

function convertirTarjetaAProducto(tarjeta) {
    const valoracion = tarjeta.querySelector('.catalogo-producto-valoracion small')?.textContent.trim() || '';
    const cantidadResenas = valoracion.match(/\(([^)]+)\)/)?.[1]?.replace(/\D/g, '') || '';
    return {
        id: tarjeta.dataset.id,
        nombre: tarjeta.dataset.nombre || '',
        autor: tarjeta.dataset.autor || '',
        categoria: (tarjeta.dataset.categorias || '').split(/\s+/)[0],
        categorias: tarjeta.dataset.categorias || '',
        region: tarjeta.dataset.region || '',
        descripcion: tarjeta.dataset.descripcion || '',
        precio: Number(tarjeta.dataset.precio) || 0,
        stock: Number(tarjeta.dataset.stockUnidades ?? tarjeta.dataset.stock) || 0,
        imagen: tarjeta.querySelector('.catalogo-producto-portada')?.getAttribute('src') || '',
        insignia: tarjeta.querySelector('.catalogo-producto-insignia')?.textContent.trim() || '',
        calificacion: valoracion.match(/[\d]+(?:[,.][\d]+)?/)?.[0] || '',
        cantidadResenas,
        editorial: tarjeta.dataset.editorial || '',
        anio: tarjeta.dataset.anio || '',
        formato: tarjeta.dataset.formato || '',
        paginas: tarjeta.dataset.paginas || '',
        idioma: tarjeta.dataset.idioma || ''
    };
}

async function obtenerProductosDisponibles() {
    const libros = await obtenerLibrosApi();
    return libros.map((libro) => ({ ...libro, categoria: libro.categoria, categorias: libro.categorias }));
}

/**
 * Portada, contraportada e interior, como en el diseño. Si el libro no trae las dos últimas
 * se usan las ilustraciones genéricas de la librería.
 */
function obtenerImagenesProducto(producto) {
    return [
        { etiqueta: 'Portada', url: producto.imagenUrl || producto.imagen },
        { etiqueta: 'Contraportada', url: producto.imagenLateralUrl || 'img/detalle/contraportada.webp' },
        { etiqueta: 'Interior', url: producto.imagenAbiertaUrl || 'img/detalle/interior.webp' }
    ].filter((imagen) => imagen.url);
}

/** Recorta un texto largo en el último espacio antes del límite. */
function resumirTexto(texto, limite = 190) {
    const limpio = String(texto || '').trim();
    if (limpio.length <= limite) return limpio;
    const corte = limpio.slice(0, limite);
    return `${corte.slice(0, corte.lastIndexOf(' ') > 80 ? corte.lastIndexOf(' ') : limite).trim()}…`;
}

/** Muestra un estado (error, libro inexistente, sin selección) con una salida clara. */
function mostrarEstado(contenedor, mensaje, { reintentar = null } = {}) {
    const estado = document.createElement('div');
    estado.className = 'detalle-compra-estado';
    estado.setAttribute('role', 'alert');
    const texto = document.createElement('p');
    texto.textContent = mensaje;
    const acciones = document.createElement('div');
    acciones.className = 'detalle-compra-estado-acciones';
    if (reintentar) {
        const boton = document.createElement('button');
        boton.type = 'button';
        boton.textContent = 'Reintentar';
        boton.addEventListener('click', reintentar);
        acciones.appendChild(boton);
    }
    const volver = document.createElement('a');
    volver.href = 'index.html';
    volver.dataset.page = 'catalogo';
    volver.textContent = 'Volver al catálogo';
    acciones.appendChild(volver);
    estado.append(texto, acciones);
    contenedor.replaceChildren(estado);
}

function crearFilaDato(etiqueta, valor) {
    const fila = document.createElement('div');
    fila.className = 'detalle-compra-dato';
    const nombre = document.createElement('dt');
    nombre.textContent = etiqueta;
    const dato = document.createElement('dd');
    dato.textContent = valor || 'Por definir';
    fila.append(nombre, dato);
    return fila;
}

function actualizarEstadoFavorito(boton, producto, esFavorito) {
    const icono = boton.querySelector('i');
    boton.classList.toggle('activo', esFavorito);
    boton.setAttribute('aria-pressed', String(esFavorito));
    boton.setAttribute(
        'aria-label',
        esFavorito ? `Quitar ${producto.nombre} de favoritos` : `Guardar ${producto.nombre} en favoritos`
    );
    icono?.classList.toggle('bi-heart', !esFavorito);
    icono?.classList.toggle('bi-heart-fill', esFavorito);
}

function conectarVistaPreviaFavorito(boton) {
    function mostrar(marcado) {
        if (boton.classList.contains('activo')) return;
        const icono = boton.querySelector('i');
        if (!icono) return;
        boton.classList.toggle('vista-previa', marcado);
        icono.classList.toggle('bi-heart-fill', marcado);
        icono.classList.toggle('bi-heart', !marcado);
    }

    boton.addEventListener('pointerenter', () => mostrar(true));
    boton.addEventListener('pointerleave', () => mostrar(false));
    boton.addEventListener('focus', () => mostrar(true));
    boton.addEventListener('blur', () => mostrar(false));
    boton.addEventListener('click', () => mostrar(false));
}

function crearTarjetaRecomendacion(producto) {
    const tarjeta = document.createElement('article');
    tarjeta.className = 'catalogo-producto-card';
    tarjeta.dataset.id = producto.id;
    tarjeta.dataset.nombre = producto.nombre || '';
    tarjeta.dataset.autor = producto.autor || '';
    tarjeta.dataset.precio = String(Number(producto.precio) || 0);
    tarjeta.dataset.stock = String(Number(producto.stock) || 0);
    tarjeta.dataset.categorias = producto.categorias || producto.categoria || '';
    tarjeta.dataset.region = producto.region || '';
    tarjeta.dataset.stockUnidades = String(Math.max(0, Math.floor(Number(producto.stock) || 0)));

    const visual = document.createElement('div');
    visual.className = 'catalogo-producto-visual';
    const portada = document.createElement('img');
    portada.className = 'catalogo-producto-portada';
    portada.src = producto.imagen || producto.imagenes?.[0] || '';
    portada.alt = `Portada de ${producto.nombre}`;
    portada.loading = 'lazy';
    const favorito = document.createElement('button');
    favorito.type = 'button';
    favorito.className = 'catalogo-producto-favorito';
    favorito.innerHTML = '<i class="bi bi-heart" aria-hidden="true"></i>';
    const esFavorito = obtenerFavoritos().some((item) => item.id === String(producto.id));
    actualizarEstadoFavorito(favorito, producto, esFavorito);
    conectarVistaPreviaFavorito(favorito);
    favorito.addEventListener('click', () => {
        const resultado = alternarFavorito(producto);
        if (resultado.correcto) actualizarEstadoFavorito(favorito, producto, resultado.guardado);
    });
    visual.append(portada, favorito, Object.assign(document.createElement('div'), { className: 'catalogo-producto-base' }));

    const informacion = document.createElement('div');
    informacion.className = 'catalogo-producto-info';
    const titulo = document.createElement('h2');
    titulo.textContent = producto.nombre || 'Libro sin título';
    const autor = document.createElement('p');
    autor.className = 'catalogo-producto-autor';
    autor.textContent = producto.autor || 'Autor por definir';
    const valoracion = document.createElement('div');
    valoracion.className = 'catalogo-producto-valoracion';
    const estrellas = document.createElement('span');
    estrellas.className = 'catalogo-estrellas';
    estrellas.textContent = '★★★★★';
    const puntuacion = document.createElement('small');
    puntuacion.textContent = producto.calificacion || 'Nuevo';
    valoracion.append(estrellas, puntuacion);
    const compra = document.createElement('div');
    compra.className = 'catalogo-producto-compra';
    const precio = document.createElement('strong');
    precio.textContent = `$${(Number(producto.precio) || 0).toLocaleString('es-CO')}`;
    const botonCarrito = document.createElement('button');
    botonCarrito.type = 'button';
    pintarBotonCarrito(botonCarrito, producto.stock);
    compra.append(precio, botonCarrito);
    informacion.append(titulo, autor, valoracion, compra);
    tarjeta.append(visual, informacion);
    return tarjeta;
}

function mostrarRecomendaciones(contenedor, producto, productos) {
    const categoriasActuales = String(producto.categorias || producto.categoria || '')
        .split(/\s+/)
        .filter(Boolean);
    const relacionados = productos.filter((otro) => {
        if (String(otro.id) === String(producto.id)) return false;
        const categoriasOtro = String(otro.categorias || otro.categoria || '').split(/\s+/);
        return categoriasActuales.some((categoria) => categoriasOtro.includes(categoria));
    });
    const seleccionados = [...relacionados];
    productos.forEach((otro) => {
        if (seleccionados.length >= 3 || String(otro.id) === String(producto.id)) return;
        if (!seleccionados.some((seleccionado) => String(seleccionado.id) === String(otro.id))) {
            seleccionados.push(otro);
        }
    });

    const seccion = document.createElement('section');
    seccion.className = 'detalle-compra-recomendados';
    const encabezado = document.createElement('div');
    encabezado.className = 'detalle-compra-recomendados-encabezado';
    const titulo = document.createElement('h2');
    titulo.append('TAMBIÉN TE PUEDE ');
    const acento = document.createElement('span');
    acento.textContent = 'INTERESAR';
    titulo.appendChild(acento);
    const descripcion = document.createElement('p');
    descripcion.textContent = `Lecturas que acompañan a ${producto.nombre || 'este libro'}.`;
    encabezado.append(titulo, descripcion);
    const grid = document.createElement('div');
    grid.className = 'detalle-compra-recomendados-grid';
    seleccionados.slice(0, 3).forEach((recomendado) => {
        grid.appendChild(crearTarjetaRecomendacion(recomendado));
    });
    seccion.append(encabezado, grid);
    contenedor.appendChild(seccion);
}

function crearCitaAutora() {
    const seccion = document.createElement('section');
    seccion.className = 'detalle-compra-cita';
    seccion.setAttribute('aria-label', 'Frase de Pilar Quintana');
    seccion.innerHTML = `
        <img class="detalle-compra-cita-mariposa detalle-compra-cita-mariposa-izq" src="img/vistaCatalogo/Mariposa2.svg" alt="" loading="lazy">
        <blockquote>
            <p>«La literatura nos permite asomarnos a los abismos sin caer en ellos. <span>Descubra su próxima lectura.</span>»</p>
        </blockquote>
        <figure>
            <img src="img/detalle/pilar-quintana.webp" alt="Retrato ilustrado de Pilar Quintana" width="208" height="245" loading="lazy">
            <img class="detalle-compra-cita-mariposa detalle-compra-cita-mariposa-der" src="img/vistaCatalogo/Mariposa2.svg" alt="" loading="lazy">
            <figcaption>Pilar Quintana</figcaption>
        </figure>`;
    return seccion;
}

function mostrarProducto(contenedor, producto, productosDisponibles) {
    contenedor.replaceChildren();
    const distribucion = document.createElement('div');
    distribucion.className = 'detalle-compra-layout';

    const columnaPortada = document.createElement('div');
    columnaPortada.className = 'detalle-compra-columna-portada';
    const panelPortada = document.createElement('div');
    panelPortada.className = 'detalle-compra-panel-portada';
    const imagenes = obtenerImagenesProducto(producto);
    const portada = document.createElement('img');
    portada.className = 'detalle-compra-portada';
    portada.src = imagenes[0]?.url || producto.imagen || '';
    portada.alt = `${imagenes[0]?.etiqueta || 'Portada'} de ${producto.nombre}`;
    if (!portada.getAttribute('src')) portada.classList.add('sin-portada');
    if (producto.insignia) {
        const insignia = document.createElement('span');
        insignia.className = 'detalle-compra-insignia';
        insignia.textContent = producto.insignia;
        panelPortada.appendChild(insignia);
    }
    const botonFavorito = document.createElement('button');
    botonFavorito.type = 'button';
    botonFavorito.className = 'detalle-compra-favorito';
    botonFavorito.innerHTML = '<i class="bi bi-heart" aria-hidden="true"></i>';
    const sesionFavoritos = obtenerFavoritos();
    actualizarEstadoFavorito(
        botonFavorito,
        producto,
        sesionFavoritos.some((favorito) => favorito.id === String(producto.id))
    );
    conectarVistaPreviaFavorito(botonFavorito);
    botonFavorito.addEventListener('click', () => {
        const resultado = alternarFavorito(producto);
        if (resultado.correcto) actualizarEstadoFavorito(botonFavorito, producto, resultado.guardado);
    });
    const repisa = Object.assign(document.createElement('div'), { className: 'detalle-compra-repisa' });
    panelPortada.append(portada, botonFavorito, repisa);

    columnaPortada.appendChild(panelPortada);

    if (imagenes.length > 1) {
        const miniaturas = document.createElement('div');
        miniaturas.className = 'detalle-compra-miniaturas';
        miniaturas.setAttribute('role', 'group');
        miniaturas.setAttribute('aria-label', 'Imágenes del libro');
        imagenes.forEach((imagen, indice) => {
            const boton = document.createElement('button');
            boton.type = 'button';
            boton.className = 'detalle-compra-miniatura';
            boton.setAttribute('aria-label', `Ver ${imagen.etiqueta.toLowerCase()}`);
            boton.setAttribute('aria-pressed', String(indice === 0));
            boton.classList.toggle('activa', indice === 0);
            const vista = document.createElement('img');
            vista.src = imagen.url;
            vista.alt = '';
            vista.loading = 'lazy';
            // Si una imagen ya no existe en el almacenamiento, su miniatura se quita.
            vista.addEventListener('error', () => boton.remove());
            boton.appendChild(vista);
            boton.addEventListener('click', () => {
                portada.src = imagen.url;
                portada.alt = `${imagen.etiqueta} de ${producto.nombre}`;
                portada.classList.remove('sin-portada');
                miniaturas.querySelectorAll('.detalle-compra-miniatura').forEach((otro) => {
                    const activa = otro === boton;
                    otro.classList.toggle('activa', activa);
                    otro.setAttribute('aria-pressed', String(activa));
                });
            });
            miniaturas.appendChild(boton);
        });
        columnaPortada.appendChild(miniaturas);
    }

    const informacion = document.createElement('div');
    informacion.className = 'detalle-compra-informacion';
    const categoria = document.createElement('p');
    categoria.className = 'detalle-compra-categoria';
    categoria.textContent = obtenerCategorias(producto) || 'Literatura colombiana';
    const titulo = document.createElement('h1');
    titulo.id = 'detalle-compra-titulo';
    titulo.textContent = producto.nombre || 'Libro sin título';
    const autor = document.createElement('p');
    autor.className = 'detalle-compra-autor';
    autor.textContent = producto.autor || 'Autor por definir';
    const valoracion = document.createElement('div');
    valoracion.className = 'detalle-compra-valoracion';
    if (producto.calificacion) {
        const estrellas = document.createElement('span');
        estrellas.className = 'catalogo-estrellas';
        estrellas.textContent = '★★★★★';
        const puntuacion = document.createElement('span');
        puntuacion.textContent = producto.calificacion.replace('.', ',');
        const resenas = document.createElement('small');
        resenas.textContent = producto.cantidadResenas
            ? `(${Number(producto.cantidadResenas).toLocaleString('es-CO')} reseñas)`
            : '';
        valoracion.append(estrellas, puntuacion, resenas);
    } else {
        // el catálogo todavía no guarda calificaciones: no se inventa una nota
        valoracion.innerHTML = '<span class="catalogo-estrellas" aria-hidden="true">☆☆☆☆☆</span>';
        valoracion.append(Object.assign(document.createElement('small'), { textContent: 'Aún sin reseñas' }));
    }
    const etiquetasCompra = document.createElement('div');
    etiquetasCompra.className = 'detalle-compra-etiquetas';
    const nombresRegiones = {
        caribe: 'Caribe',
        andina: 'Andina',
        orinoquia: 'Orinoquía',
        amazonia: 'Amazonía'
    };
    [
        producto.formato,
        producto.paginas ? `${producto.paginas} páginas` : '',
        producto.idioma,
        producto.region ? `Región ${nombresRegiones[producto.region] || producto.region}` : ''
    ].filter(Boolean).forEach((etiqueta) => {
        const elementoEtiqueta = document.createElement('span');
        elementoEtiqueta.textContent = etiqueta;
        etiquetasCompra.appendChild(elementoEtiqueta);
    });
    const datos = document.createElement('dl');
    datos.className = 'detalle-compra-datos';
    datos.append(
        crearFilaDato('Autor', producto.autor),
        crearFilaDato('Editorial', producto.editorial),
        crearFilaDato('Año', producto.anio ? String(producto.anio) : ''),
        crearFilaDato('Formato', producto.formato),
        crearFilaDato('Páginas', producto.paginas ? String(producto.paginas) : ''),
        crearFilaDato('Idioma', producto.idioma)
    );

    const zonaCompra = document.createElement('div');
    zonaCompra.className = 'detalle-compra-acciones';
    const precio = document.createElement('p');
    precio.className = 'detalle-compra-precio';
    const precioValor = document.createElement('span');
    precioValor.textContent = `$${(Number(producto.precio) || 0).toLocaleString('es-CO')}`;
    const textoIva = document.createElement('small');
    textoIva.textContent = 'IVA incluido';
    precio.append(precioValor, textoIva);
    const cantidad = document.createElement('div');
    cantidad.className = 'detalle-compra-cantidad';
    const entradaCantidad = document.createElement('input');
    entradaCantidad.type = 'number';
    entradaCantidad.min = '1';
    entradaCantidad.step = '1';
    entradaCantidad.value = '1';
    entradaCantidad.setAttribute('aria-label', 'Cantidad de libros');
    const botonMenos = document.createElement('button');
    botonMenos.type = 'button';
    botonMenos.textContent = '−';
    botonMenos.setAttribute('aria-label', 'Restar un libro');
    const botonMas = document.createElement('button');
    botonMas.type = 'button';
    botonMas.textContent = '+';
    botonMas.setAttribute('aria-label', 'Agregar un libro a la cantidad');
    botonMenos.addEventListener('click', () => {
        entradaCantidad.value = String(Math.max(1, Number(entradaCantidad.value) - 1));
    });
    botonMas.addEventListener('click', () => {
        const tope = Math.max(1, Number(producto.stock) || 1);
        entradaCantidad.value = String(Math.min(tope, Math.max(1, Number(entradaCantidad.value) || 1) + 1));
    });
    cantidad.append(botonMenos, entradaCantidad, botonMas);

    const botonCarrito = document.createElement('button');
    botonCarrito.type = 'button';
    botonCarrito.className = 'detalle-compra-agregar';
    const hayStock = Number(producto.stock) > 0;
    pintarBotonCarrito(botonCarrito, producto.stock);
    entradaCantidad.max = String(Math.max(1, Number(producto.stock) || 1));
    entradaCantidad.disabled = !hayStock;
    botonMenos.disabled = !hayStock;
    botonMas.disabled = !hayStock;
    botonCarrito.addEventListener('click', () => {
        const imagen = producto.imagen || '';
        agregarAlCarrito({
            id: producto.id,
            nombre: producto.nombre,
            autor: producto.autor || '',
            precio: Number(producto.precio) || 0,
            stock: Number(producto.stock) || 0,
            categoria: producto.categoria || producto.categorias || '',
            region: producto.region || '',
            stock: producto.stock,
            imagen
        }, entradaCantidad.value);
    });

    const disponibilidad = document.createElement('div');
    disponibilidad.className = 'detalle-compra-disponibilidad';
    const estadoStock = document.createElement('span');
    estadoStock.className = hayStock ? 'detalle-compra-disponible' : 'detalle-compra-agotado';
    estadoStock.innerHTML = '<i class="bi bi-circle-fill" aria-hidden="true"></i> ';
    estadoStock.append(hayStock ? 'Disponible en stock' : 'Agotado');
    const envio = document.createElement('span');
    envio.className = 'detalle-compra-envio';
    envio.innerHTML = '<i class="bi bi-truck" aria-hidden="true"></i> ';
    envio.append('Envío a todo Colombia');
    disponibilidad.append(estadoStock, envio);
    zonaCompra.append(precio, cantidad, botonCarrito, disponibilidad);
    informacion.append(categoria, titulo, autor, valoracion);
    if (producto.descripcion) {
        const resumen = document.createElement('p');
        resumen.className = 'detalle-compra-resumen';
        resumen.textContent = resumirTexto(producto.descripcion);
        informacion.appendChild(resumen);
    }
    if (etiquetasCompra.childElementCount) informacion.appendChild(etiquetasCompra);
    informacion.append(zonaCompra);
    distribucion.append(columnaPortada, informacion);

    const pestanas = document.createElement('section');
    pestanas.className = 'detalle-compra-pestanas';
    const listaPestanas = document.createElement('div');
    listaPestanas.className = 'detalle-compra-lista-pestanas';
    listaPestanas.setAttribute('role', 'tablist');
    listaPestanas.setAttribute('aria-label', 'Información del libro');

    // Panel 1: sinopsis con el resumen de datos a un lado
    const tituloSinopsis = document.createElement('h2');
    tituloSinopsis.textContent = 'Una historia que vive para siempre';
    const textoSinopsis = document.createElement('p');
    textoSinopsis.className = 'detalle-compra-sinopsis';
    textoSinopsis.textContent = producto.descripcion || 'La sinopsis de este libro aún no está disponible.';
    const contenidoSinopsis = document.createElement('div');
    contenidoSinopsis.className = 'detalle-compra-sinopsis-layout';
    const columnaSinopsis = document.createElement('div');
    columnaSinopsis.append(tituloSinopsis, textoSinopsis);
    const resumenDatos = datos.cloneNode(true);
    resumenDatos.classList.add('detalle-compra-datos-resumen');
    contenidoSinopsis.append(columnaSinopsis, resumenDatos);

    // Panel 2: ficha completa con categoría, región y disponibilidad
    const tituloFicha = document.createElement('h2');
    tituloFicha.textContent = 'Ficha del libro';
    const fichaCompleta = datos.cloneNode(false);
    fichaCompleta.className = 'detalle-compra-datos detalle-compra-datos-resumen';
    fichaCompleta.append(
        crearFilaDato('Autor', producto.autor),
        crearFilaDato('Editorial', producto.editorial),
        crearFilaDato('Año', producto.anio ? String(producto.anio) : ''),
        crearFilaDato('Formato', producto.formato),
        crearFilaDato('Páginas', producto.paginas ? String(producto.paginas) : ''),
        crearFilaDato('Idioma', producto.idioma),
        crearFilaDato('Categoría', obtenerCategorias(producto)),
        crearFilaDato('Región', producto.region ? (nombresRegiones[producto.region] || producto.region) : ''),
        crearFilaDato('Disponibilidad', hayStock ? 'En stock' : 'Agotado')
    );
    const contenidoFicha = document.createElement('div');
    contenidoFicha.append(tituloFicha, fichaCompleta);

    // Panel 3: reseñas (el backend aún no las ofrece)
    const contenidoResenas = document.createElement('div');
    contenidoResenas.append(
        Object.assign(document.createElement('h2'), { textContent: 'Lo que dicen los lectores' }),
        Object.assign(document.createElement('p'), {
            className: 'detalle-compra-sinopsis',
            textContent: 'Este libro todavía no tiene reseñas.'
        })
    );
    const totalResenas = Number(producto.cantidadResenas) || 0;

    const definicion = [
        { id: 'sinopsis', texto: 'Sinopsis', contenido: contenidoSinopsis },
        { id: 'ficha', texto: 'Detalles del libro', contenido: contenidoFicha },
        {
            id: 'resenas',
            texto: totalResenas ? `Reseñas (${totalResenas.toLocaleString('es-CO')})` : 'Reseñas',
            contenido: contenidoResenas
        }
    ];
    const botonesPestana = [];
    const paneles = [];
    function activarPestana(indice, enfocar = false) {
        botonesPestana.forEach((boton, posicion) => {
            const activa = posicion === indice;
            boton.classList.toggle('activa', activa);
            boton.setAttribute('aria-selected', String(activa));
            boton.tabIndex = activa ? 0 : -1;
            paneles[posicion].hidden = !activa;
        });
        if (enfocar) botonesPestana[indice].focus();
    }
    definicion.forEach((pestana, indice) => {
        const boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'detalle-compra-pestana';
        boton.id = `pestana-${pestana.id}`;
        boton.setAttribute('role', 'tab');
        boton.setAttribute('aria-controls', `panel-${pestana.id}`);
        boton.textContent = pestana.texto;
        boton.addEventListener('click', () => activarPestana(indice));
        boton.addEventListener('keydown', (evento) => {
            if (evento.key !== 'ArrowRight' && evento.key !== 'ArrowLeft') return;
            evento.preventDefault();
            const salto = evento.key === 'ArrowRight' ? 1 : -1;
            activarPestana((indice + salto + definicion.length) % definicion.length, true);
        });
        const panel = document.createElement('section');
        panel.className = 'detalle-compra-panel';
        panel.id = `panel-${pestana.id}`;
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', boton.id);
        panel.appendChild(pestana.contenido);
        botonesPestana.push(boton);
        paneles.push(panel);
        listaPestanas.appendChild(boton);
    });
    activarPestana(0);
    pestanas.append(listaPestanas, ...paneles);
    contenedor.append(distribucion, pestanas);
    mostrarRecomendaciones(contenedor, producto, productosDisponibles);
    contenedor.appendChild(crearCitaAutora());

    const miga = document.querySelector('#detalle-compra-miga-libro');
    if (miga) miga.textContent = producto.nombre || 'Libro';
    const migaCategoria = document.querySelector('#detalle-compra-miga-categoria');
    const textoCategoria = obtenerCategorias(producto).split(' · ')[0];
    if (migaCategoria) migaCategoria.textContent = textoCategoria;
}

export async function initInfoCompra() {
    const contenedor = document.querySelector('#detalle-compra-vista');
    if (!contenedor) return;

    const id = new URLSearchParams(window.location.search).get('producto');
    if (!id) {
        mostrarEstado(contenedor, 'Selecciona un libro del catálogo para ver su información.');
        return;
    }

    try {
        const productos = await obtenerProductosDisponibles();
        const producto = productos.find((elemento) => String(elemento.id) === String(id));
        if (!contenedor.isConnected) return;

        if (!producto) {
            mostrarEstado(contenedor, 'No encontramos este libro. Puede que ya no esté disponible.');
            return;
        }

        mostrarProducto(contenedor, producto, productos);
    } catch (error) {
        console.error('No se pudo cargar el detalle del libro:', error);
        if (!contenedor.isConnected) return;
        mostrarEstado(contenedor, error?.message || 'No se pudo cargar la información del libro.', {
            reintentar: () => {
                contenedor.replaceChildren(Object.assign(document.createElement('p'), {
                    className: 'detalle-compra-cargando',
                    textContent: 'Cargando información del libro...'
                }));
                initInfoCompra();
            }
        });
    }
}
