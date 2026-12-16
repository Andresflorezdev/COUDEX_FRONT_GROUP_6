import { obtenerSesion, mostrarModalMensaje, mostrarModalRequiereSesion } from './auth.js';
import { pedir } from './api.js';
import { mostrarAvisoCarrito } from './avisoCarrito.js';
import { normalizarEstado, numeroPedido } from './pedidosFormato.js';

const CLAVE_CARRITO = 'carritoBiblioteca';

const TEXTO_BOTON_CARRITO = 'Échelo al carrito';
const TEXTO_BOTON_AGOTADO = 'Agotado';
let carrito = cargarCarrito();
let manejadorBotonesCarritoConectado = false;
let navegarA = null;

function cargarCarrito() {
    try {
        const datos = JSON.parse(
            localStorage.getItem(CLAVE_CARRITO)
        );
        return Array.isArray(datos) ? datos : [];
    } catch (error) {
        console.error('Error recuperando carrito:', error);
        return [];
    }
}

function guardarCarrito() {
    localStorage.setItem(
        CLAVE_CARRITO,
        JSON.stringify(carrito)
    );
}

export function actualizarVistaCarrito() {
    renderizarCarrito();
    const contadores = document.querySelectorAll('.contador-carrito');
    if (contadores.length) {
        const cantidadTotal = carrito.reduce(
            (total, producto) => total + producto.cantidad,
            0
        );
        contadores.forEach((contador) => {
            contador.textContent = cantidadTotal;
            contador.classList.toggle(
                'd-none',
                cantidadTotal === 0 && !contador.hasAttribute('data-contador-fijo')
            );
        });
    }
}

export function normalizarStock(stock) {
    if (stock === undefined || stock === null || stock === '') return null;
    const numero = Number(stock);
    return Number.isFinite(numero) ? Math.max(0, Math.floor(numero)) : null;
}

export function pintarBotonCarrito(boton, stock) {
    if (!boton) return;
    const unidades = normalizarStock(stock);
    const agotado = unidades !== null && unidades <= 0;
    boton.disabled = agotado;
    boton.classList.toggle('agotado', agotado);
    boton.setAttribute('aria-disabled', String(agotado));
    if (agotado) {
        boton.textContent = TEXTO_BOTON_AGOTADO;
    } else {
        boton.innerHTML = '<i class="bi bi-cart3" aria-hidden="true"></i> ' + TEXTO_BOTON_CARRITO;
    }
}

export function agregarAlCarrito(producto, cantidad = 1, { avisar = true } = {}) {
    if (!producto || !producto.id) return 0;
    const cantidadSolicitada = Math.max(1, Math.floor(Number(cantidad) || 1));
    const stock = normalizarStock(producto.stock);
    if (stock !== null && stock <= 0) {
        mostrarModalMensaje('Libro agotado', `"${producto.nombre || 'Este libro'}" está agotado por ahora.`, 'error', null, { resaltar: 'agotado', icono: 'bi-bookmark-x' });
        return 0;
    }
    const existente = carrito.find(
        item => item.id === producto.id
    );
    const yaEnCarrito = existente ? existente.cantidad : 0;
    const disponibles = stock === null ? Infinity : stock - yaEnCarrito;
    if (disponibles <= 0) {
        mostrarModalMensaje('Ya tiene todas las unidades', `En su carrito ya están las ${stock} unidades disponibles de "${producto.nombre}".`, 'info', null, { resaltar: 'todas las unidades', icono: 'bi-cart-check' });
        return 0;
    }
    const cantidadAgregar = Math.min(cantidadSolicitada, disponibles);
    if (existente) {
        existente.cantidad += cantidadAgregar;
        if (stock !== null) existente.stock = stock;
    } else {
        carrito.push({
            ...producto,
            stock,
            cantidad: cantidadAgregar
        });
    }
    guardarCarrito();
    actualizarVistaCarrito();
    if (cantidadAgregar < cantidadSolicitada) {
        mostrarModalMensaje('Cantidad ajustada', `Solo hay ${stock} unidades de "${producto.nombre}"; agregamos ${cantidadAgregar}.`, 'info', null, { resaltar: 'ajustada', icono: 'bi-cart-check' });
    } else if (avisar) {
        mostrarAvisoCarrito(producto, cantidadAgregar);
    }
    return cantidadAgregar;
}

export function obtenerCarrito() {
    return carrito;
}

   function eliminarDelCarrito(id) {
    carrito = carrito.filter(
        producto => producto.id !== id
    );

    guardarCarrito();
    actualizarVistaCarrito();
}
function vaciarCarrito() {
    carrito = [];
    guardarCarrito();
    actualizarVistaCarrito();
}

function actualizarCantidad(id, cantidad) {
    const producto = carrito.find(
        item => item.id === id
    );
    if (!producto) return;
    if (cantidad <= 0) {
        eliminarDelCarrito(id);
        return;
    }
    const stock = normalizarStock(producto.stock);
    if (stock !== null && cantidad > stock) {
        mostrarModalMensaje('Sin más unidades', `Solo hay ${stock} unidades de "${producto.nombre}".`, 'info', null, { resaltar: 'unidades', icono: 'bi-cart-check' });
        return;
    }
    producto.cantidad = cantidad;
    guardarCarrito();
    actualizarVistaCarrito();
}

function renderizarCarrito() {
    const lista = document.querySelector('#lista-carrito');
    if (!lista) return;
    lista.replaceChildren();
    if (carrito.length === 0) {
        const mensaje = document.createElement('li');
        mensaje.textContent = 'Tu carrito está vacío.';
        mensaje.className = 'text-center text-muted py-4';
        lista.appendChild(mensaje);
        return;
    }
    carrito.forEach(producto => {
        const elemento = document.createElement('li');
        elemento.className =
            'd-flex gap-3 align-items-center border-bottom py-3';
        const imagen = document.createElement('img');
        imagen.src = producto.imagen || '';
        imagen.alt = producto.nombre;
        imagen.width = 65;
        imagen.height = 85;
        imagen.style.objectFit = 'contain';
        const informacion = document.createElement('div');
        informacion.className = 'flex-grow-1';
        const nombre = document.createElement('h3');
        nombre.className = 'h6 mb-1';
        nombre.textContent = producto.nombre;
        const autor = document.createElement('p');
        autor.className = 'small text-muted mb-1';
        autor.textContent = producto.autor || '';
        const precio = document.createElement('p');
        precio.className = 'mb-1 fw-bold';
        precio.textContent =
            `$${producto.precio.toLocaleString('es-CO')}`;
        const controles = document.createElement('div');
        controles.className =
            'd-flex align-items-center gap-2 mt-2';
        const restar = document.createElement('button');
        restar.type = 'button';
        restar.className = 'btn btn-sm btn-outline-secondary';
        restar.textContent = '-';
        restar.addEventListener('click', () => {
            actualizarCantidad(
                producto.id,
                producto.cantidad - 1
            );
        });
        const cantidad = document.createElement('span');
        cantidad.className = 'fw-bold';
        cantidad.textContent = producto.cantidad;
        const sumar = document.createElement('button');
        sumar.type = 'button';
        sumar.className = 'btn btn-sm btn-outline-secondary';
        sumar.textContent = '+';
        const stockItem = normalizarStock(producto.stock);
        if (stockItem !== null && producto.cantidad >= stockItem) {
            sumar.disabled = true;
            sumar.title = 'No hay más unidades disponibles';
        }
        sumar.addEventListener('click', () => {
            actualizarCantidad(
                producto.id,
                producto.cantidad + 1
            );
        });
        const eliminar = document.createElement('button');
        eliminar.type = 'button';
        eliminar.className = 'btn btn-sm btn-outline-danger';
        eliminar.textContent = 'Eliminar';
        eliminar.addEventListener('click', () => {
            eliminarDelCarrito(producto.id);
        });
        controles.append(
            restar,
            cantidad,
            sumar,
            eliminar
        );
        informacion.append(
            nombre,
            autor,
            precio,
            controles
        );
        elemento.append(
            imagen,
            informacion
        );
        lista.appendChild(elemento);
    });
    const total = carrito.reduce(
        (suma, producto) =>
            suma + producto.precio * producto.cantidad,
        0
    );
    const resumen = document.createElement('li');
    resumen.className = 'border-top pt-3 mt-3 fw-bold';
    resumen.textContent =
        `Total: $${total.toLocaleString('es-CO')}`;
    lista.appendChild(resumen);
    const contenedorCompra = document.createElement('li');
    contenedorCompra.className = 'list-unstyled mt-3';
    const comprar = document.createElement('button');
    comprar.type = 'button';
    comprar.className = 'btn btn-success w-100';
    comprar.textContent = 'Comprar';
    comprar.addEventListener('click', async () => {
        const sesion = obtenerSesion();
        if (!sesion) {
            const panelCarrito = document.getElementById('panelCarrito');
            const panelAbierto = panelCarrito
                ? bootstrap.Offcanvas.getInstance(panelCarrito)
                : null;
            if (panelAbierto) {
                panelAbierto.hide();
            }
            mostrarModalRequiereSesion(navegarA);
            return;
        }
        comprar.disabled = true;
        try {
            const pedido = await pedir('/api/pedidos', { metodo: 'POST', cuerpo: {
                productos: carrito.map((producto) => ({ id_libro: String(producto.id), cantidad: producto.cantidad }))
            } });
            vaciarCarrito();
            const panelCarrito = document.getElementById('panelCarrito');
            if (panelCarrito) bootstrap.Offcanvas.getInstance(panelCarrito)?.hide();
            void mostrarModalGracias(pedido, sesion);
        } catch (error) {
            mostrarModalMensaje('No pudimos guardar su pedido', error.message, 'error', null, { resaltar: 'su pedido', icono: 'bi-bag-x' });
        } finally {
            comprar.disabled = false;
            }
    });
    contenedorCompra.appendChild(comprar);
    lista.appendChild(contenedorCompra);
}

async function mostrarModalGracias(pedido, sesion) {
    const modal = document.getElementById('modal-gracias-compra');
    if (!modal) return;
    const fila = (clave, valor) => {
        const dato = modal.querySelector(`[data-gracias="${clave}"]`);
        dato.textContent = valor || '';
        dato.closest('div').hidden = !valor;
    };
    const tieneId = (pedido?.idPedido ?? pedido?.id) !== undefined;
    const destinatario = (ciudad) => [[sesion.nombre, sesion.apellido].filter(Boolean).join(' '), ciudad].filter(Boolean).join(' • ');
    fila('pedido', tieneId ? numeroPedido(pedido) : '');
    fila('estado', normalizarEstado(pedido?.estado).texto);
    fila('envio', destinatario(sesion.ciudad));
    bootstrap.Modal.getOrCreateInstance(modal).show();

    try {
        const cuenta = await pedir('/api/auth/me');
        if (cuenta?.ciudad) fila('envio', destinatario(cuenta.ciudad));
    } catch { }
}

function conectarModalGracias() {
    const modal = document.getElementById('modal-gracias-compra');
    modal?.addEventListener('click', (evento) => {
        const boton = evento.target.closest('[data-gracias-ir]');
        if (!boton) return;
        modal.addEventListener('hidden.bs.modal', () => navegarA?.(boton.dataset.graciasIr), { once: true });
        bootstrap.Modal.getOrCreateInstance(modal).hide();
    });
}

export function initCarrito(navegar) {
    if (typeof navegar === 'function') {
        navegarA = navegar;
    }
    if (!manejadorBotonesCarritoConectado) {
        document.addEventListener('click', (evento) => {
            const boton = evento.target.closest(
                '.catalogo-producto-compra button, .inicio-btn-carrito, .catalogo-mas-pedidos-carrito'
            );
            if (!boton) return;
            if (boton.disabled) return;
            const tarjeta = boton.closest(
                '.catalogo-producto-card[data-id], .inicio-popular[data-id], .catalogo-mas-pedidos-libro[data-id]'
            );
            if (!tarjeta) return;
            const stock = normalizarStock(tarjeta.dataset.stockUnidades ?? tarjeta.dataset.stock);
            if (stock !== null && stock <= 0) return;
            agregarAlCarrito({
                id: tarjeta.dataset.id,
                nombre: tarjeta.dataset.nombre,
                autor: tarjeta.dataset.autor,
                precio: Number(tarjeta.dataset.precio),
                stock,
                categoria: tarjeta.dataset.categorias,
                region: tarjeta.dataset.region,
                imagen: tarjeta.querySelector('img')?.getAttribute('src') || ''
            });
        });
        manejadorBotonesCarritoConectado = true;
    }
    conectarModalGracias();
    const botonVaciar = document.getElementById("btn-vaciar");
    botonVaciar?.addEventListener("click", () => {
        if (carrito.length === 0) return;
        const modal = document.getElementById('modal-vaciar-carrito');
        if (!modal) return;
        const libros = carrito.reduce((suma, producto) => suma + producto.cantidad, 0);
        const total = carrito.reduce((suma, producto) => suma + producto.precio * producto.cantidad, 0);
        modal.querySelector('[data-vaciar="libros"]').textContent = libros;
        modal.querySelector('[data-vaciar="total"]').textContent = `$${total.toLocaleString('es-CO')}`;
        bootstrap.Modal.getOrCreateInstance(modal).show();
    });
    const confirmarVaciado = document.getElementById('modal-vaciar-carrito-confirmar');
    confirmarVaciado?.addEventListener('click', () => {
        vaciarCarrito();
        const modal = document.getElementById('modal-vaciar-carrito');
        if (modal) bootstrap.Modal.getOrCreateInstance(modal).hide();
    });
    renderizarCarrito();
}

export function mostrarModal(){
    const panelCarrito = document.getElementById("panelCarrito");
    
    const botonesAbrirCarrito = document.querySelectorAll(".carrito-icono, .resumen-carrito");
    botonesAbrirCarrito.forEach((elemento) => {
        elemento.addEventListener("click", () => {
            if (panelCarrito) {
                bootstrap.Offcanvas.getOrCreateInstance(panelCarrito).show();
            }
        });
    });
}
