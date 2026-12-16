import { pedir, guardarToken, hayToken } from './api.js';

const CLAVE_SESION = 'ratonBiblioteca_sesion';
const CLAVE_RETORNO = 'ratonBiblioteca_retorno';
const VIGENCIA_RETORNO = 30 * 60 * 1000;
let eventosGlobalesConectados = false;
let correoTemporal = '';

function guardarDestinoRetorno() {
    const parametros = new URLSearchParams(location.search);
    const page = parametros.get('page') || location.hash.replace('#', '') || 'inicio';
    if (page === 'login' || page === 'registro') return;

    const destino = {
        page,
        producto: parametros.get('producto'),
        categoria: parametros.get('categoria'),
        abrirCarrito: true,
        vence: Date.now() + VIGENCIA_RETORNO
    };

    try {
        sessionStorage.setItem(CLAVE_RETORNO, JSON.stringify(destino));
    } catch (error) {
        console.error('No se pudo guardar el punto de retorno:', error);
    }
}

function tomarDestinoRetorno() {
    let destino;
    try {
        destino = JSON.parse(sessionStorage.getItem(CLAVE_RETORNO));
        sessionStorage.removeItem(CLAVE_RETORNO);
    } catch {
        return null;
    }

    if (!destino || typeof destino.page !== 'string' || destino.vence < Date.now()) {
        return null;
    }
    return destino;
}

export function limpiarEstadoAuth() {
    correoTemporal = '';
    try {
        sessionStorage.removeItem(CLAVE_RETORNO);
    } catch { }
}

async function volverAlDestino(navegar, destino) {
    await navegar(destino.page, destino.producto || null, destino.categoria || null);

    if (destino.abrirCarrito) {
        const panel = document.getElementById('panelCarrito');
        if (panel && window.bootstrap) {
            bootstrap.Offcanvas.getOrCreateInstance(panel).show();
        }
    }
}

export function obtenerSesion() {
    let sesion = null;
    try { sesion = JSON.parse(localStorage.getItem(CLAVE_SESION)); } catch { }

    if (sesion && typeof sesion === 'object') {
        return sesion;
    }

    return null;
}

export function esRolAdministrador(rol) {
    const valor = String(rol || '').trim().toLocaleLowerCase('es');
    return ['admin', 'administrador', 'role_admin', 'role_administrador'].includes(valor);
}

function normalizarCorreo(correo) {
    return String(correo || '').trim().toLocaleLowerCase('es');
}

function registrarUsuario(datos) {
    return pedir('/api/auth/registro', { metodo: 'POST', cuerpo: {
        nombres: datos.nombre, apellidos: datos.apellido, correo: normalizarCorreo(datos.correo),
        telefono: datos.celular, password: datos.contrasena
    } });
}

async function iniciarSesion(correo, contrasena) {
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

export function mostrarModalMensaje(titulo, mensaje, tipo = 'info', alCerrar, opciones = {}) {
    const modalElemento = document.querySelector('#modal-auth-mensaje');
    const tituloElemento = document.querySelector('#modal-auth-titulo');
    const mensajeElemento = document.querySelector('#modal-auth-mensaje-texto');

    if (!modalElemento || !tituloElemento || !mensajeElemento) {
        console.error('No se encontró el componente del modal de autenticación.');
        return;
    }

    const { resaltar = '', boton = 'Entendido', datos = {} } = opciones;
    const icono = opciones.icono || (tipo === 'error' ? 'bi-exclamation-lg' : 'bi-info-lg');

    const inicio = resaltar ? titulo.lastIndexOf(resaltar) : -1;
    if (inicio < 0) {
        tituloElemento.textContent = titulo;
    } else {
        const destacado = document.createElement('span');
        destacado.textContent = resaltar;
        tituloElemento.replaceChildren(titulo.slice(0, inicio), destacado, titulo.slice(inicio + resaltar.length));
    }
    mensajeElemento.textContent = mensaje;
    modalElemento.dataset.tipo = tipo;
    modalElemento.querySelector('.modal-raton-medallon i').className = `bi ${icono}`;
    modalElemento.querySelector('#modal-auth-mensaje-boton').textContent = boton;

    const filas = Object.entries(datos).filter(([, valor]) => valor).map(([etiqueta, valor]) => {
        const fila = document.createElement('div');
        const dt = document.createElement('dt');
        dt.textContent = `${etiqueta}:`;
        const dd = document.createElement('dd');
        dd.textContent = valor;
        fila.append(dt, dd);
        return fila;
    });
    const lista = modalElemento.querySelector('.modal-raton-datos');
    lista.replaceChildren(...filas);
    lista.hidden = filas.length === 0;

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
        guardarDestinoRetorno();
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

function conectarValidacionAlSalir(formulario) {
    const campos = [...formulario.querySelectorAll('.registro-campo, .login-campo')]
        .filter((campo) => campo.querySelector('.estado-correcto, .estado-error'));

    function actualizar(campo) {
        if (!campo.classList.contains('tocado')) return;

        const entradas = [...campo.querySelectorAll('input')];
        const valido = entradas.every((entrada) => entrada.validity.valid);
        campo.dataset.estado = valido ? 'valido' : 'invalido';
        entradas.forEach((entrada) => entrada.setAttribute('aria-invalid', String(!valido)));
    }

    function marcar(campo) {
        campo.classList.add('tocado');
        actualizar(campo);
    }

    campos.forEach((campo) => {
        campo.addEventListener('focusout', (evento) => {
            if (!document.hasFocus()) return;
            const destino = evento.relatedTarget;
            if (destino && !formulario.contains(destino)) return;
            if (campo.querySelectorAll('input').length === 1 && !campo.querySelector('input').value) return;
            marcar(campo);
        });
    });

    formulario.addEventListener('input', () => campos.forEach(actualizar));

    formulario.addEventListener('invalid', (evento) => {
        const campo = evento.target.closest('.registro-campo, .login-campo');
        if (campo && campos.includes(campo)) marcar(campo);
    }, true);
    formulario.addEventListener('submit', () => campos.forEach(marcar), true);

    formulario.addEventListener('reset', () => {
        campos.forEach((campo) => {
            campo.classList.remove('tocado');
            delete campo.dataset.estado;
            campo.querySelectorAll('input').forEach((entrada) => entrada.removeAttribute('aria-invalid'));
        });
    });
}

function prepararCamposAuth(formulario) {
    const correo = formulario.elements.correo;
    if (correo && correoTemporal && !correo.value) {
        correo.value = correoTemporal;
    }

    formulario.addEventListener('input', (evento) => {
        if (evento.target === correo) {
            correoTemporal = correo.value.trim();
        }
    });

    if (window.matchMedia('(pointer: fine)').matches) {
        const primero = [...formulario.querySelectorAll('input')].find((entrada) => !entrada.value);
        if (primero) primero.focus({ preventScroll: true });
    }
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
    conectarValidacionAlSalir(formulario);
    prepararCamposAuth(formulario);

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

        const correo = formulario.elements.correo.value.trim();
        correoTemporal = correo;
        formulario.reset();
        mostrarModalMensaje(
            '¡Su cuenta ya está lista!',
            'Ya hace parte del parche lector. Solo falta iniciar sesión.',
            'success',
            () => navegar('login'),
            { resaltar: 'ya está lista!', boton: 'Iniciar sesión', datos: { Correo: correo } }
        );
        } catch (error) {
            mostrarModalMensaje('No pudimos crear su cuenta', error.message, 'error', null, {
                resaltar: 'crear su cuenta', icono: 'bi-person-x', boton: 'Revisar mis datos'
            });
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
    conectarValidacionAlSalir(formulario);
    prepararCamposAuth(formulario);

    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        if (!formulario.reportValidity()) return;

        try {
        const resultado = await iniciarSesion(
            formulario.elements.correo.value,
            formulario.elements.contrasena.value
        );
        actualizarNavegacionAuth();
        correoTemporal = '';

        const destino = tomarDestinoRetorno();
        const esAdmin = esRolAdministrador(resultado.usuario.rol);
        const nombre = resultado.usuario.nombre || 'de nuevo';
        let mensaje = 'Su sesión ya está abierta. Hay historias nuevas por descubrir.';
        let boton = 'Explorar la librería';
        if (esAdmin) {
            mensaje = 'Su sesión ya está abierta. El panel de administración le espera.';
            boton = 'Ir al panel';
        } else if (destino) {
            mensaje = 'Su sesión ya está abierta y su carrito sigue intacto.';
            boton = 'Volver a mi compra';
        }

        mostrarModalMensaje(
            `¡Qué alegría verle, ${nombre}!`,
            mensaje,
            'success',
            () => {
                if (esAdmin) {
                    window.location.assign('admin.html?page=panelAdmin');
                } else if (destino) {
                    volverAlDestino(navegar, destino);
                } else {
                    navegar('inicio');
                }
            },
            {
                resaltar: `${nombre}!`,
                boton,
                datos: esAdmin ? { Cuenta: resultado.usuario.correo, Acceso: 'Administración' } : {}
            }
        );
        } catch (error) {
            mostrarModalMensaje('No pudimos iniciar su sesión', error.message, 'error', null, {
                resaltar: 'iniciar su sesión', icono: 'bi-lock', boton: 'Intentar de nuevo'
            });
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
