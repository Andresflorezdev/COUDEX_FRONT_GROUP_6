import { obtenerAjustesCatalogo, obtenerProductosGuardados } from './productosStorage.js';
import { alternarFavorito, obtenerFavoritos } from './favoritosStorage.js';
import { agregarAlCarrito } from './carrito.js';

const NOMBRES_CATEGORIAS = {
    clasica: 'Literatura clásica colombiana',
    poesia: 'Poesía colombiana',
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
        stock: tarjeta.dataset.stock === 'true' ? 1 : 0,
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

export async function obtenerProductosDisponibles() {
    const respuesta = await fetch('./pages/catalogo.html');
    if (!respuesta.ok) {
        throw new Error('No se pudo cargar la información del catálogo.');
    }

    const html = await respuesta.text();
    const documento = new DOMParser().parseFromString(html, 'text/html');
    const ajustes = obtenerAjustesCatalogo();
    const productosBase = [...documento.querySelectorAll('#catalogo-libros-grid .catalogo-producto-card[data-id]')]
        .map(convertirTarjetaAProducto)
        .map((producto) => {
            const ajuste = ajustes[producto.id];
            if (ajuste?.eliminado) return null;
            if (!ajuste) return producto;

            return {
                ...producto,
                ...ajuste,
                id: producto.id,
                imagen: ajuste.imagen || producto.imagen,
                editorial: usarValorDisponible(ajuste.editorial, producto.editorial),
                anio: usarValorDisponible(ajuste.anio, producto.anio),
                formato: usarValorDisponible(ajuste.formato, producto.formato),
                paginas: usarValorDisponible(ajuste.paginas, producto.paginas),
                idioma: usarValorDisponible(ajuste.idioma, producto.idioma),
                categoria: ajuste.categoria || producto.categoria,
                categorias: ajuste.categorias || ajuste.categoria || producto.categorias
            };
        })
        .filter(Boolean);

    return [...productosBase, ...obtenerProductosGuardados()];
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
    tarjeta.dataset.categorias = producto.categorias || producto.categoria || '';
    tarjeta.dataset.region = producto.region || '';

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
    botonCarrito.innerHTML = '<i class="bi bi-cart3" aria-hidden="true"></i> Échelo al carrito';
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

function mostrarProducto(contenedor, producto, productosDisponibles) {
    contenedor.replaceChildren();
    const distribucion = document.createElement('div');
    distribucion.className = 'detalle-compra-layout';

    const columnaPortada = document.createElement('div');
    columnaPortada.className = 'detalle-compra-columna-portada';
    const panelPortada = document.createElement('div');
    panelPortada.className = 'detalle-compra-panel-portada';
    const portada = document.createElement('img');
    portada.className = 'detalle-compra-portada';
    portada.src = producto.imagen || '';
    portada.alt = `Portada de ${producto.nombre}`;
    if (!producto.imagen) portada.classList.add('sin-portada');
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
    panelPortada.append(portada, botonFavorito);

    columnaPortada.appendChild(panelPortada);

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
        entradaCantidad.value = String(Math.max(1, Number(entradaCantidad.value) || 1) + 1);
    });
    cantidad.append(botonMenos, entradaCantidad, botonMas);

    const botonCarrito = document.createElement('button');
    botonCarrito.type = 'button';
    botonCarrito.className = 'detalle-compra-agregar';
    const hayStock = Number(producto.stock) > 0;
    botonCarrito.disabled = !hayStock;
    botonCarrito.innerHTML = hayStock
        ? '<i class="bi bi-cart3" aria-hidden="true"></i> Échelo al carrito'
        : 'Agotado';
    botonCarrito.addEventListener('click', () => {
        const imagen = producto.imagen || '';
        agregarAlCarrito({
            id: producto.id,
            nombre: producto.nombre,
            autor: producto.autor || '',
            precio: Number(producto.precio) || 0,
            categoria: producto.categoria || producto.categorias || '',
            region: producto.region || '',
            imagen
        }, entradaCantidad.value);
    });

    const disponibilidad = document.createElement('div');
    disponibilidad.className = 'detalle-compra-disponibilidad';
    const estadoStock = document.createElement('span');
    estadoStock.className = hayStock ? 'detalle-compra-disponible' : 'detalle-compra-agotado';
    estadoStock.textContent = hayStock ? 'Disponible en stock' : 'Agotado';
    const envio = document.createElement('span');
    envio.className = 'detalle-compra-envio';
    envio.textContent = 'Envío a todo Colombia';
    disponibilidad.append(estadoStock, envio);
    zonaCompra.append(precio, cantidad, botonCarrito, disponibilidad);
    informacion.append(categoria, titulo, autor);
    if (producto.calificacion) informacion.appendChild(valoracion);
    if (etiquetasCompra.childElementCount) informacion.appendChild(etiquetasCompra);
    informacion.append(zonaCompra);
    distribucion.append(columnaPortada, informacion);

    const pestanas = document.createElement('section');
    pestanas.className = 'detalle-compra-pestanas';
    const listaPestanas = document.createElement('div');
    listaPestanas.className = 'detalle-compra-lista-pestanas';

    const etiquetaDetalles = document.createElement('span');
    etiquetaDetalles.className = 'detalle-compra-pestana activa';
    etiquetaDetalles.id = 'pestana-detalles';
    etiquetaDetalles.textContent = 'Detalles del libro';

    const panelDetalles = document.createElement('section');
    panelDetalles.className = 'detalle-compra-panel';
    panelDetalles.id = 'panel-detalles';
    panelDetalles.setAttribute('aria-labelledby', etiquetaDetalles.id);
    const tituloSinopsis = document.createElement('h2');
    tituloSinopsis.textContent = 'Descripción';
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
    panelDetalles.appendChild(contenidoSinopsis);
    listaPestanas.appendChild(etiquetaDetalles);
    pestanas.append(listaPestanas, panelDetalles);
    contenedor.append(distribucion, pestanas);
    mostrarRecomendaciones(contenedor, producto, productosDisponibles);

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
        contenedor.textContent = 'Selecciona un libro del catálogo para ver su información.';
        return;
    }

    try {
        const productos = await obtenerProductosDisponibles();
        const producto = productos.find((elemento) => String(elemento.id) === String(id));
        if (!contenedor.isConnected) return;

        if (!producto) {
            contenedor.textContent = 'No encontramos la información de este libro.';
            return;
        }

        mostrarProducto(contenedor, producto, productos);
    } catch (error) {
        console.error('No se pudo cargar el detalle del libro:', error);
        contenedor.textContent = 'No se pudo cargar la información del libro.';
    }
}
