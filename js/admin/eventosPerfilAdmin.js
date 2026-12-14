/**
 * eventosPerfilAdmin.js - Admin · Mi perfil
 * Datos propios (PUT /api/usuarios/{id}) y cambio de contraseña (PATCH /api/usuarios/{id}/password).
 * El backend no pide la contraseña actual, así que se comprueba aquí iniciando sesión con ella
 * (sin tocar la sesión abierta) antes de aceptar la nueva.
 */
import { pedir } from '../api.js';
import { cerrarSesion } from '../auth.js';
import { avisar, mensajeDeError, fijarAdminActual, actualizarSaludoAdmin } from './uiAdmin.js';

const CLAVE_SESION = 'ratonBiblioteca_sesion';
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CAMPOS_PERFIL = ['nombres', 'apellidos', 'correo', 'telefono'];

/** Guarda en la sesión del navegador los datos que muestran el header y el sitio. */
function sincronizarSesionLocal(p) {
    try {
        const actual = JSON.parse(localStorage.getItem(CLAVE_SESION)) || {};
        localStorage.setItem(CLAVE_SESION, JSON.stringify({
            ...actual, id: p.idUsuario, nombre: p.nombres, apellido: p.apellidos,
            correo: p.correo, celular: p.telefono, rol: p.rol
        }));
    } catch { /* si el almacenamiento no está disponible, la sesión sigue siendo válida */ }
}

/** Diálogo informativo con un solo botón. Devuelve una promesa que se cumple al cerrarlo. */
function avisoDeSalida(titulo, mensaje, textoBoton) {
    return new Promise((resolver) => {
        const dialogo = document.createElement('dialog');
        dialogo.className = 'admin-dialogo';
        dialogo.setAttribute('aria-labelledby', 'admin-salida-titulo');
        const cuerpo = document.createElement('div');
        cuerpo.className = 'admin-dialogo-cuerpo';
        const h = document.createElement('h2'); h.id = 'admin-salida-titulo'; h.textContent = titulo;
        const p = document.createElement('p'); p.textContent = mensaje;
        const acciones = document.createElement('div'); acciones.className = 'admin-dialogo-acciones';
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'admin-boton admin-boton-dorado'; b.textContent = textoBoton;
        b.addEventListener('click', () => dialogo.close());
        acciones.appendChild(b);
        cuerpo.append(h, p, acciones);
        dialogo.appendChild(cuerpo);
        dialogo.addEventListener('cancel', (e) => e.preventDefault()); // Esc no lo cierra: hay que seguir el aviso
        dialogo.addEventListener('close', () => { dialogo.remove(); resolver(); });
        document.body.appendChild(dialogo);
        dialogo.showModal();
    });
}

export async function inicializarPerfilAdmin() {
    const formulario = document.querySelector('#form-perfil');
    if (!formulario) return;
    const estado = document.querySelector('#perfil-estado');
    const errorGeneral = document.querySelector('#perfil-error');
    const botonGuardar = document.querySelector('#boton-guardar-perfil');

    let perfil = null;
    let guardando = false;

    /* ----- utilidades de formulario ----- */

    const valor = (n) => formulario.elements[n].value.trim();

    function limpiarErrores() {
        errorGeneral.hidden = true;
        errorGeneral.textContent = '';
        formulario.querySelectorAll('[data-error-de]').forEach((p) => { p.hidden = true; p.textContent = ''; });
        formulario.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
    }

    function errorDeCampo(nombre, mensaje) {
        const campo = formulario.elements[nombre];
        const aviso = formulario.querySelector(`[data-error-de="${nombre}"]`);
        if (!campo || !aviso) return false;
        campo.setAttribute('aria-invalid', 'true');
        aviso.textContent = mensaje;
        aviso.hidden = false;
        return true;
    }

    function mostrarEstado(texto, { reintentar = false } = {}) {
        estado.replaceChildren();
        if (!texto) { estado.hidden = true; return; }
        estado.hidden = false;
        estado.append(texto);
        if (reintentar) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'admin-boton admin-boton-dorado admin-boton-chico';
            b.textContent = 'Reintentar';
            b.addEventListener('click', () => { void cargarPerfil(); });
            estado.append(' ', b);
        }
    }

    function bloquearFormulario(bloqueado) {
        formulario.setAttribute('aria-busy', String(bloqueado));
        [...formulario.elements].forEach((el) => {
            if (el.name === 'rol') return;
            el.disabled = bloqueado;
        });
    }

    function llenarFormulario() {
        formulario.elements.nombres.value = perfil.nombres || '';
        formulario.elements.apellidos.value = perfil.apellidos || '';
        formulario.elements.correo.value = perfil.correo || '';
        formulario.elements.telefono.value = perfil.telefono || '';
        formulario.elements.rol.value = String(perfil.rol).toLowerCase() === 'admin' ? 'Administrador' : (perfil.rol || '');
        ['actual', 'nueva', 'confirmar'].forEach((n) => { formulario.elements[n].value = ''; });
    }

    /* ----- carga ----- */

    async function cargarPerfil() {
        limpiarErrores();
        bloquearFormulario(true);
        mostrarEstado('Cargando tu perfil…');
        try {
            perfil = await pedir('/api/auth/me');
            llenarFormulario();
            mostrarEstado('');
            bloquearFormulario(false);
        } catch (error) {
            console.error('No se pudo cargar el perfil:', error);
            perfil = null;
            if (error?.status === 401) { mostrarEstado(''); return; }
            const reintentable = ![403].includes(Number(error?.status));
            mostrarEstado(mensajeDeError(error, 'ver tu perfil'), { reintentar: reintentable });
        }
    }

    /* ----- validación ----- */

    function validar() {
        limpiarErrores();
        let primero = null;
        const falla = (n, m) => { errorDeCampo(n, m); primero ??= n; };
        if (!valor('nombres')) falla('nombres', 'Escribe tus nombres.');
        if (!valor('apellidos')) falla('apellidos', 'Escribe tus apellidos.');
        if (!valor('correo')) falla('correo', 'Escribe tu correo.');
        else if (!CORREO.test(valor('correo'))) falla('correo', 'El correo no parece válido.');
        if (valor('telefono') && !/^\d{10}$/.test(valor('telefono'))) falla('telefono', 'El teléfono debe tener 10 dígitos.');

        const actual = formulario.elements.actual.value;
        const nueva = formulario.elements.nueva.value;
        const confirmar = formulario.elements.confirmar.value;
        const quiereClave = Boolean(actual || nueva || confirmar);
        if (quiereClave) {
            if (!actual) falla('actual', 'Escribe tu contraseña actual para cambiarla.');
            if (!nueva) falla('nueva', 'Escribe la nueva contraseña.');
            else if (nueva.length < 8 || nueva.length > 72) falla('nueva', 'Debe tener entre 8 y 72 caracteres.');
            else if (!(/\p{L}/u.test(nueva) && /\d/.test(nueva))) falla('nueva', 'Debe incluir al menos una letra y un número.');
            else if (actual && nueva === actual) falla('nueva', 'La nueva contraseña debe ser distinta de la actual.');
            if (!confirmar) falla('confirmar', 'Confirma la nueva contraseña.');
            else if (nueva && confirmar !== nueva) falla('confirmar', 'La confirmación no coincide con la nueva contraseña.');
        }
        if (primero) { formulario.elements[primero].focus(); return null; }
        return {
            perfil: { nombres: valor('nombres'), apellidos: valor('apellidos'), correo: valor('correo').toLowerCase(), telefono: valor('telefono') },
            clave: quiereClave ? { actual, nueva, confirmar } : null
        };
    }

    /* ----- guardado ----- */

    function bloqueadoPorGuardado(b) {
        guardando = b;
        bloquearFormulario(b);
        botonGuardar.textContent = b ? 'Guardando…' : 'Guardar cambios';
    }

    function erroresDelServidor(error) {
        if (error?.status === 409) { errorDeCampo('correo', 'Ya existe otra cuenta con este correo.'); formulario.elements.correo.focus(); return true; }
        const campos = error?.status === 400 && error.data && typeof error.data === 'object' && !error.data.message ? error.data : null;
        if (!campos) return false;
        const mapa = { passwordNueva: 'nueva', confirmarPassword: 'confirmar' };
        let alguno = false;
        Object.entries(campos).forEach(([campo, mensaje]) => { alguno = errorDeCampo(mapa[campo] || campo, String(mensaje)) || alguno; });
        return alguno;
    }

    function errorGlobal(texto) {
        errorGeneral.textContent = texto;
        errorGeneral.hidden = false;
        errorGeneral.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        if (guardando || !perfil) return;
        const datos = validar();
        if (!datos) return;

        const cambioPerfil = CAMPOS_PERFIL.some((k) => String(datos.perfil[k] || '') !== String(k === 'correo' ? (perfil.correo || '').toLowerCase() : (perfil[k] || '')));
        const cambioCorreo = datos.perfil.correo !== (perfil.correo || '').toLowerCase();
        if (!cambioPerfil && !datos.clave) {
            avisar('No hay cambios por guardar.', 'info');
            return;
        }

        bloqueadoPorGuardado(true);
        let perfilGuardado = false;
        try {
            // 1) la contraseña actual se comprueba antes de tocar nada
            if (datos.clave) {
                try {
                    await pedir('/api/auth/login', { metodo: 'POST', cuerpo: { correo: perfil.correo, password: datos.clave.actual }, sinSesion: true });
                } catch (error) {
                    if (error?.status === 401 || error?.status === 400) {
                        errorDeCampo('actual', 'La contraseña actual no es correcta.');
                        formulario.elements.actual.focus();
                        return;
                    }
                    throw error;
                }
            }

            // 2) datos de contacto
            if (cambioPerfil) {
                const actualizado = await pedir(`/api/usuarios/${encodeURIComponent(perfil.idUsuario)}`, { metodo: 'PUT', cuerpo: datos.perfil });
                perfil = { ...perfil, ...(actualizado || datos.perfil) };
                perfilGuardado = true;
                fijarAdminActual(perfil);
                sincronizarSesionLocal(perfil);
                actualizarSaludoAdmin(perfil);
            }

            // 3) contraseña nueva
            if (datos.clave) {
                await pedir(`/api/usuarios/${encodeURIComponent(perfil.idUsuario)}/password`, {
                    metodo: 'PATCH', cuerpo: { passwordNueva: datos.clave.nueva, confirmarPassword: datos.clave.confirmar }
                });
            }
        } catch (error) {
            console.error('No se pudo guardar el perfil:', error);
            if (error?.status === 401) return; // api.js ya avisó de la sesión vencida
            const conCampos = erroresDelServidor(error);
            if (perfilGuardado) {
                errorGlobal(`Tus datos se guardaron, pero la contraseña no se pudo cambiar. ${conCampos ? 'Revisa los campos marcados.' : mensajeDeError(error, 'cambiar tu contraseña')}`);
            } else if (!conCampos) {
                errorGlobal(mensajeDeError(error, 'cambiar tu perfil'));
            }
            return;
        } finally {
            bloqueadoPorGuardado(false);
            if (perfilGuardado) llenarFormularioConservandoClaves();
        }

        // el token se emite con el correo: al cambiarlo hay que entrar de nuevo
        if (cambioCorreo) {
            await avisoDeSalida(
                'Correo actualizado',
                'Cambiaste tu correo de acceso. Por seguridad, inicia sesión de nuevo con el correo nuevo.',
                'Ir a iniciar sesión'
            );
            cerrarSesion();
            window.location.replace('index.html?page=login');
            return;
        }

        ['actual', 'nueva', 'confirmar'].forEach((n) => { formulario.elements[n].value = ''; });
        avisar(datos.clave && cambioPerfil ? 'Guardaste tus datos y cambiaste tu contraseña.'
            : datos.clave ? 'Cambiaste tu contraseña.' : 'Guardaste los cambios de tu perfil.', 'exito');
    });

    function llenarFormularioConservandoClaves() {
        const claves = ['actual', 'nueva', 'confirmar'].map((n) => formulario.elements[n].value);
        llenarFormulario();
        ['actual', 'nueva', 'confirmar'].forEach((n, i) => { formulario.elements[n].value = claves[i]; });
    }

    botonGuardar.disabled = false;
    await cargarPerfil();
}
