import { pedir, guardarToken, hayToken } from './api.js';

// Perfil visible en la interfaz; las credenciales se validan en el backend.
const CLAVE_SESION = 'ratonBiblioteca_sesion';
let eventosGlobalesConectados = false;

export function obtenerSesion() {
    let sesion = null;
    try { sesion = JSON.parse(localStorage.getItem(CLAVE_SESION)); } catch { /* sesión inválida */ }

    if (sesion && typeof sesion === 'object') {
        return sesion;
    }

    return null;
}

export function esRolAdministrador(rol) {
    const valor = String(rol || '').trim().toLocaleLowerCase('es');
    return ['admin', 'administrador', 'role_admin', 'role_administrador'].includes(valor);
}

export function esAdministrador() {
    return esRolAdministrador(obtenerSesion()?.rol);
}

function normalizarCorreo(correo) {
    return String(correo || '').trim().toLocaleLowerCase('es');
}

export function registrarUsuario(datos) {
    return pedir('/api/auth/registro', { metodo: 'POST', cuerpo: {
        nombres: datos.nombre, apellidos: datos.apellido, correo: normalizarCorreo(datos.correo),
        telefono: datos.celular, password: datos.contrasena
    } });
}

export async function iniciarSesion(correo, contrasena) {
    const { token } = await pedir('/api/auth/login', { metodo: 'POST', cuerpo: {
        correo: normalizarCorreo(correo), password: contrasena
    } });
    guardarToken(token);
    try {
        const perfil = await pedir('/api/auth/me');
        const sesion = { id: perfil.idUsuario, nombre: perfil.nombres, apellido: perfil.apellidos,
            correo: perfil.correo, celular: perfil.telefono, rol: perfil.rol };
        localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
        return { correcto: true, usuario: sesion };
    } catch (error) {
        guardarToken(null);
        throw error;
    }
}

export function cerrarSesion() {
    guardarToken(null);
    localStorage.removeItem(CLAVE_SESION);
}

export function actualizarNavegacionAuth() {
    const sesion = obtenerSesion();
    const esAdmin = esRolAdministrador(sesion?.rol);
    const enlaceRegistro = document.querySelector('#nav-registrar');
    const enlaceLogin = document.querySelector('#nav-login');
    const menuCuenta = document.querySelector('#nav-cuenta');
    const nombreCuenta = document.querySelector('#nav-cuenta-nombre');
    document.querySelectorAll('[data-rol-admin]').forEach((elemento) => {
        elemento.classList.toggle('d-none', !esAdmin);
    });
    document.querySelectorAll('[data-rol-usuario]').forEach((elemento) => {
        elemento.classList.toggle('d-none', esAdmin);
    });

    if (enlaceRegistro) {
        if (sesion) {
            enlaceRegistro.classList.add('d-none');
        } else {
            enlaceRegistro.classList.remove('d-none');
        }
    }

    if (enlaceLogin) {
        if (sesion) {
            enlaceLogin.classList.add('d-none');
        } else {
            enlaceLogin.classList.remove('d-none');
        }
    }

    if (menuCuenta) {
        if (sesion) {
            menuCuenta.classList.remove('d-none');
        } else {
            menuCuenta.classList.add('d-none');
        }
    }

    if (nombreCuenta && sesion) {
        if (sesion.nombre) {
            nombreCuenta.textContent = sesion.nombre;
        } else {
            nombreCuenta.textContent = 'Mi cuenta';
        }
    }
}

export function mostrarModalMensaje(titulo, mensaje, tipo = 'info', alCerrar) {
    const modalElemento = document.querySelector('#modal-auth-mensaje');
    const tituloElemento = document.querySelector('#modal-auth-titulo');
    const mensajeElemento = document.querySelector('#modal-auth-mensaje-texto');

    if (!modalElemento || !tituloElemento || !mensajeElemento) {
        console.error('No se encontró el componente del modal de autenticación.');
        return;
    }

    tituloElemento.textContent = titulo;
    mensajeElemento.textContent = mensaje;
    modalElemento.dataset.tipo = tipo;

    if (alCerrar) {
        modalElemento.addEventListener('hidden.bs.modal', alCerrar, { once: true });
    }

    bootstrap.Modal.getOrCreateInstance(modalElemento).show();
}

export function mostrarModalRequiereSesion(navegar) {
    const modalElemento = document.querySelector('#modal-auth-requiere-sesion');
    const botonLogin = document.querySelector('#modal-auth-ir-login');

    if (!modalElemento || !botonLogin) {
        console.error('No se encontró el modal que solicita iniciar sesión.');
        return;
    }

    botonLogin.onclick = () => {
        modalElemento.addEventListener('hidden.bs.modal', () => {
            if (typeof navegar === 'function') {
                navegar('login');
            } else {
                window.location.href = 'index.html?page=login';
            }
        }, { once: true });

        bootstrap.Modal.getOrCreateInstance(modalElemento).hide();
    };

    bootstrap.Modal.getOrCreateInstance(modalElemento).show();
}
function mostrarModalPerfil() {
    const sesion = obtenerSesion();
    if (!sesion) {
        return;
    }

    document.querySelector('#perfil-auth-nombre').textContent = sesion.nombre || '—';
    document.querySelector('#perfil-auth-apellido').textContent = sesion.apellido || '—';
    document.querySelector('#perfil-auth-correo').textContent = sesion.correo || '—';
    document.querySelector('#perfil-auth-celular').textContent = sesion.celular || '—';
    const modalPerfil = document.querySelector('#modal-auth-perfil');
    if (modalPerfil) {
        bootstrap.Modal.getOrCreateInstance(modalPerfil).show();
    }
}

function conectarControlesVisibilidad(formulario) {
    const botones = formulario.querySelectorAll('[data-toggle-password]');

    botones.forEach((boton) => {
        if (boton.dataset.passwordConectado) {
            return;
        }
        boton.dataset.passwordConectado = 'true';

        boton.addEventListener('click', () => {
            const campo = boton.previousElementSibling;
            const icono = boton.querySelector('i');

            if (!campo || campo.tagName !== 'INPUT' || !icono) {
                return;
            }

            if (campo.type === 'password') {
                campo.type = 'text';
                boton.setAttribute('aria-label', 'Ocultar contraseña');
                boton.setAttribute('title', 'Ocultar contraseña');
                boton.setAttribute('aria-pressed', 'true');
                icono.className = 'bi bi-eye-fill';
            } else {
                campo.type = 'password';
                boton.setAttribute('aria-label', 'Mostrar contraseña');
                boton.setAttribute('title', 'Mostrar contraseña');
                boton.setAttribute('aria-pressed', 'false');
                icono.className = 'bi bi-eye';
            }
        });
    });

    formulario.addEventListener('reset', () => {
        botones.forEach((boton) => {
            const campo = boton.previousElementSibling;
            const icono = boton.querySelector('i');

            if (!campo || !icono) {
                return;
            }

            campo.type = 'password';
            boton.setAttribute('aria-label', 'Mostrar contraseña');
            boton.setAttribute('title', 'Mostrar contraseña');
            boton.setAttribute('aria-pressed', 'false');
            icono.className = 'bi bi-eye';
        });
    });
}

function conectarFormularioRegistro(navegar) {
    const formulario = document.querySelector('.registro-formulario');
    if (!formulario) {
        return;
    }

    if (formulario.dataset.authConectado) {
        return;
    }
    formulario.dataset.authConectado = 'true';
    conectarControlesVisibilidad(formulario);

    const campoContrasena = formulario.elements.contrasena;
    const campoConfirmar = formulario.elements.confirmar;
    function validarConfirmacionContrasena() {
        if (campoConfirmar.value && campoConfirmar.value !== campoContrasena.value) {
            campoConfirmar.setCustomValidity('Las contraseñas no coinciden.');
        } else {
            campoConfirmar.setCustomValidity('');
        }
    }

    campoConfirmar.addEventListener('input', validarConfirmacionContrasena);
    campoContrasena.addEventListener('input', validarConfirmacionContrasena);

    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        if (campoConfirmar.value !== campoContrasena.value) {
            campoConfirmar.setCustomValidity('Las contraseñas no coinciden.');
        } else {
            campoConfirmar.setCustomValidity('');
        }
        if (!formulario.reportValidity()) return;

        try {
        await registrarUsuario({
            nombre: formulario.elements.nombre.value,
            apellido: formulario.elements.apellido.value,
            correo: formulario.elements.correo.value,
            celular: formulario.elements.celular.value,
            contrasena: campoContrasena.value
        });

        formulario.reset();
        mostrarModalMensaje(
            'Cuenta creada',
            'Ahora inicia sesión con tu correo y contraseña.',
            'success',
            () => navegar('login')
        );
        } catch (error) {
            mostrarModalMensaje('No se pudo crear la cuenta', error.message, 'error');
        }
    });
}

function conectarFormularioLogin(navegar) {
    const formulario = document.querySelector('.login-formulario');
    if (!formulario) {
        return;
    }

    if (formulario.dataset.authConectado) {
        return;
    }
    formulario.dataset.authConectado = 'true';
    conectarControlesVisibilidad(formulario);

    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        if (!formulario.reportValidity()) return;

        try {
        const resultado = await iniciarSesion(
            formulario.elements.correo.value,
            formulario.elements.contrasena.value
        );
        actualizarNavegacionAuth();
        const esAdmin = esRolAdministrador(resultado.usuario.rol);
        mostrarModalMensaje(
            'Sesión iniciada',
            esAdmin
                ? `¡Bienvenido/a, ${resultado.usuario.nombre}! Le llevamos al panel de administración.`
                : `¡Bienvenido/a, ${resultado.usuario.nombre}!`,
            'success',
            () => {
                if (esAdmin) window.location.assign('admin.html?page=panelAdmin');
                else navegar('inicio');
            }
        );
        } catch (error) {
            mostrarModalMensaje('No se pudo iniciar sesión', error.message, 'error');
        }
    });
}

export function inicializarAuth(navegar) {
    if (!hayToken()) localStorage.removeItem(CLAVE_SESION);
    actualizarNavegacionAuth();
    conectarFormularioRegistro(navegar);
    conectarFormularioLogin(navegar);

    if (eventosGlobalesConectados) return;
    eventosGlobalesConectados = true;
    document.addEventListener('click', (evento) => {
        if (evento.target.closest('[data-auth-cerrar]')) {
            cerrarSesion();
            actualizarNavegacionAuth();
            if (typeof navegar === 'function') navegar('inicio');
            else window.location.replace('index.html?page=inicio');
        }
        const enlacePerfil = evento.target.closest('[data-auth-perfil]');
        if (enlacePerfil) {
            const seccion = enlacePerfil.dataset.authPerfil;
            if (typeof navegar === 'function') {
                navegar('perfil').then(() => {
                    const pestana = document.querySelector(`[data-pestana="${seccion}"]`);
                    if (pestana) pestana.click();
                });
            } else {
                window.location.href = `index.html?page=perfil&seccion=${encodeURIComponent(seccion)}`;
            }
        }
    });

    window.addEventListener('storage', (evento) => {
        if (evento.key === CLAVE_SESION) {
            actualizarNavegacionAuth();
        }
    });
    window.addEventListener('raton:sesion-expirada', () => {
        cerrarSesion();
        actualizarNavegacionAuth();
    });
}
