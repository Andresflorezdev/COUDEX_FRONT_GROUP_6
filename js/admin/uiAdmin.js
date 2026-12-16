const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

let adminActual = null;
export function fijarAdminActual(usuario) { adminActual = usuario || null; }
export function idAdminActual() { return adminActual?.idUsuario ?? adminActual?.id ?? null; }

export function actualizarSaludoAdmin(usuario) {
    const completo = usuario?.nombre || usuario?.nombres || '';
    const primero = completo.trim().split(/\s+/)[0] || 'administrador';
    const nombre = document.querySelector('#admin-nombre');
    if (nombre) nombre.textContent = primero;
    const avatar = document.querySelector('#admin-avatar');
    if (avatar) avatar.textContent = primero.charAt(0).toLocaleUpperCase('es');
}

export function fechaLarga(fecha = new Date()) {
    return `${DIAS[fecha.getDay()]} ${fecha.getDate()} de ${MESES_LARGOS[fecha.getMonth()]}`;
}

const ETIQUETAS_CAMPO = {
    titulo: 'Título', autor: 'Autor', descripcion: 'Descripción', editorial: 'Editorial', formato: 'Formato',
    paginas: 'Páginas', idioma: 'Idioma', anio: 'Año', categoria: 'Categoría', region: 'Región', precio: 'Precio',
    stock: 'Stock', imagen: 'Imagen frontal', imagenLateral: 'Imagen lateral', imagenAbierta: 'Imagen abierta',
    idLibro: 'Código del libro', nombres: 'Nombres', apellidos: 'Apellidos', correo: 'Correo', telefono: 'Teléfono',
    ciudad: 'Ciudad', password: 'Contraseña', rol: 'Rol'
};

function detalleDeValidacion(datos) {
    if (!datos || typeof datos !== 'object' || Array.isArray(datos) || datos.message || datos.error) return '';
    return Object.entries(datos)
        .filter(([, valor]) => typeof valor === 'string' && valor.trim())
        .map(([campo, valor]) => `${ETIQUETAS_CAMPO[campo] || campo}: ${valor}`)
        .join(' · ');
}

export function mensajeDeError(error, accion = 'completar la acción') {
    const estado = Number(error?.status) || 0;
    if (estado === 0) return 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
    if (estado === 401) return 'Tu sesión expiró. Inicia sesión de nuevo para continuar.';
    if (estado === 403) return `No tienes permiso para ${accion}.`;
    if (estado === 404) return 'No se encontró el registro. Puede que ya no exista; actualiza la lista.';
    if (estado === 409) return error.message || 'La acción entra en conflicto con el estado actual del registro.';
    if (estado === 413) return 'El archivo es demasiado pesado.';
    if (estado === 400) {
        const detalle = detalleDeValidacion(error?.data);
        if (detalle) return `El servidor no aceptó los datos. ${detalle}`;
    }
    if (estado >= 500) return 'El servidor tuvo un problema. Inténtalo de nuevo en unos minutos.';
    return error?.message || `No se pudo ${accion}.`;
}

function quitarAviso(aviso) {
    aviso.classList.add('admin-aviso-saliendo');
    setTimeout(() => aviso.remove(), 220);
}

export function avisar(texto, tipo = 'exito') {
    const zona = document.querySelector('#admin-avisos');
    if (!zona) return;

    const aviso = document.createElement('div');
    aviso.className = `admin-aviso admin-aviso-${tipo}`;
    if (tipo === 'error') aviso.setAttribute('role', 'alert');

    const icono = document.createElement('i');
    icono.className = `bi ${tipo === 'error' ? 'bi-exclamation-circle-fill' : tipo === 'info' ? 'bi-info-circle-fill' : 'bi-check-circle-fill'}`;
    icono.setAttribute('aria-hidden', 'true');

    const mensaje = document.createElement('span');
    mensaje.textContent = texto;

    const cerrar = document.createElement('button');
    cerrar.type = 'button';
    cerrar.className = 'admin-aviso-cerrar';
    cerrar.setAttribute('aria-label', 'Cerrar aviso');
    cerrar.innerHTML = '<i class="bi bi-x-lg" aria-hidden="true"></i>';
    cerrar.addEventListener('click', () => quitarAviso(aviso));

    aviso.append(icono, mensaje, cerrar);
    zona.appendChild(aviso);
    if (tipo !== 'error') setTimeout(() => quitarAviso(aviso), 5000);
}

export function medallon(icono, tono = '') {
    const circulo = document.createElement('div');
    circulo.className = `admin-medallon ${tono ? `admin-medallon-${tono}` : ''}`.trim();
    circulo.innerHTML = `<i class="bi ${icono}" aria-hidden="true"></i>`;
    return circulo;
}

export function confirmarAdmin({ titulo, mensaje, textoConfirmar = 'Confirmar', peligro = false, icono = peligro ? 'bi-exclamation-lg' : 'bi-question-lg' }) {
    return new Promise((resolver) => {
        const dialogo = document.createElement('dialog');
        dialogo.className = 'admin-dialogo';
        dialogo.setAttribute('aria-labelledby', 'admin-dialogo-titulo');

        const cuerpo = document.createElement('form');
        cuerpo.method = 'dialog';
        cuerpo.className = 'admin-dialogo-cuerpo';

        const h = document.createElement('h2');
        h.id = 'admin-dialogo-titulo';
        h.textContent = titulo;
        const p = document.createElement('p');
        p.textContent = mensaje;

        const acciones = document.createElement('div');
        acciones.className = 'admin-dialogo-acciones';
        const cancelar = document.createElement('button');
        cancelar.type = 'button';
        cancelar.className = 'admin-boton admin-boton-claro';
        cancelar.textContent = 'No, volver';
        const aceptar = document.createElement('button');
        aceptar.type = 'submit';
        aceptar.value = 'si';
        aceptar.className = `admin-boton ${peligro ? 'admin-boton-peligro' : 'admin-boton-cafe'}`;
        aceptar.textContent = textoConfirmar;
        acciones.append(aceptar, cancelar);

        cuerpo.append(medallon(icono, peligro ? 'peligro' : ''), h, p, acciones);
        dialogo.appendChild(cuerpo);
        document.body.appendChild(dialogo);

        let acepto = false;
        aceptar.addEventListener('click', () => { acepto = true; });
        cancelar.addEventListener('click', () => dialogo.close());
        dialogo.addEventListener('close', () => {
            dialogo.remove();
            resolver(acepto);
        });
        dialogo.showModal();
        cancelar.focus();
    });
}

export function mostrarSesionExpirada() {
    if (document.querySelector('#admin-sesion-expirada')) return;
    const dialogo = document.createElement('dialog');
    dialogo.id = 'admin-sesion-expirada';
    dialogo.className = 'admin-dialogo';
    dialogo.setAttribute('aria-labelledby', 'admin-sesion-titulo');
    dialogo.innerHTML = `
        <div class="admin-dialogo-cuerpo">
            ${medallon('bi-hourglass-bottom').outerHTML}
            <h2 id="admin-sesion-titulo">Tu sesión expiró</h2>
            <p>Por seguridad cerramos tu sesión. Inicia sesión de nuevo para seguir administrando.</p>
            <div class="admin-dialogo-acciones">
                <a class="admin-boton admin-boton-cafe" href="index.html?page=login">Iniciar sesión</a>
            </div>
        </div>`;
    dialogo.addEventListener('cancel', (e) => e.preventDefault());
    document.body.appendChild(dialogo);
    dialogo.showModal();
}

export function mostrarClaveTemporal({ nombre, correo, clave }) {
    return new Promise((resolver) => {
        const dialogo = document.createElement('dialog');
        dialogo.className = 'admin-dialogo';
        dialogo.setAttribute('aria-labelledby', 'admin-clave-titulo');

        const cuerpo = document.createElement('div');
        cuerpo.className = 'admin-dialogo-cuerpo';
        const h = document.createElement('h2');
        h.id = 'admin-clave-titulo';
        h.textContent = 'Cuenta creada';
        const p1 = document.createElement('p');
        p1.textContent = `Creaste la cuenta de ${nombre} (${correo}). Esta es su contraseña temporal. Solo se muestra ahora: cópiala y compártela por un canal seguro.`;

        const fila = document.createElement('div');
        fila.className = 'admin-clave';
        const campo = document.createElement('input');
        campo.type = 'text';
        campo.readOnly = true;
        campo.value = clave;
        campo.setAttribute('aria-label', 'Contraseña temporal');
        campo.autocomplete = 'off';
        const copiar = document.createElement('button');
        copiar.type = 'button';
        copiar.className = 'admin-boton admin-boton-claro admin-boton-chico';
        copiar.textContent = 'Copiar';
        const estado = document.createElement('p');
        estado.className = 'admin-clave-estado';
        estado.setAttribute('role', 'status');
        fila.append(campo, copiar);

        copiar.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(clave);
                estado.textContent = 'Copiada al portapapeles.';
            } catch {
                campo.select();
                estado.textContent = 'No pude copiarla sola: ya está seleccionada, usa Ctrl+C.';
            }
        });

        const acciones = document.createElement('div');
        acciones.className = 'admin-dialogo-acciones';
        const cerrar = document.createElement('button');
        cerrar.type = 'button';
        cerrar.className = 'admin-boton admin-boton-cafe';
        cerrar.textContent = 'Ya la guardé';
        acciones.appendChild(cerrar);
        cerrar.addEventListener('click', () => dialogo.close());

        cuerpo.append(medallon('bi-key'), h, p1, fila, estado, acciones);
        dialogo.appendChild(cuerpo);
        document.body.appendChild(dialogo);
        dialogo.addEventListener('close', () => { campo.value = ''; dialogo.remove(); resolver(); });
        dialogo.showModal();
        campo.select();
    });
}
