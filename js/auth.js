// Autenticación simulada con localStorage para el prototipo del sitio.
const CLAVE_USUARIOS = 'ratonBiblioteca_usuarios';
const CLAVE_SESION = 'ratonBiblioteca_sesion';

// roles disponibles: todo registro público nace como "usuario"
export const ROL_USUARIO = 'usuario';
export const ROL_ADMIN = 'administrador';

// cuenta de administrador de prueba (el prototipo no tiene backend; cambie estos datos antes de entregar)
const ADMIN_INICIAL = {
    nombre: 'Administrador',
    apellido: 'Ratón de Biblioteca',
    correo: 'admin@ratondebiblioteca.co',
    celular: '',
    contrasena: 'Admin123*'
};
let eventosGlobalesConectados = false;

function leerJSON(clave, valorInicial) {
    try {
        const valor = localStorage.getItem(clave);
        if (valor) {
            return JSON.parse(valor);
        }

        return valorInicial;
    } catch (error) {
        console.error(`No se pudo leer ${clave} de localStorage:`, error);
        return valorInicial;
    }
}

export function obtenerUsuarios() {
    const usuarios = leerJSON(CLAVE_USUARIOS, []);

    if (Array.isArray(usuarios)) {
        return usuarios;
    }

    return [];
}

export function obtenerSesion() {
    const sesion = leerJSON(CLAVE_SESION, null);

    if (sesion && typeof sesion === 'object') {
        return sesion;
    }

    return null;
}

function normalizarCorreo(correo) {
    return String(correo || '').trim().toLocaleLowerCase('es');
}

function normalizarRol(rol) {
    if (rol === ROL_ADMIN) {
        return ROL_ADMIN;
    }

    return ROL_USUARIO;
}

// crea la cuenta de administrador si todavía no existe ninguna
export function asegurarAdministrador() {
    const usuarios = obtenerUsuarios();
    if (usuarios.some((usuario) => usuario.rol === ROL_ADMIN)) {
        return;
    }

    const correo = normalizarCorreo(ADMIN_INICIAL.correo);
    if (usuarios.some((usuario) => normalizarCorreo(usuario.correo) === correo)) {
        return;
    }

    const administrador = {
        id: 'administrador-inicial',
        ...ADMIN_INICIAL,
        correo: correo,
        rol: ROL_ADMIN
    };

    try {
        localStorage.setItem(CLAVE_USUARIOS, JSON.stringify([...usuarios, administrador]));
    } catch (error) {
        console.error('No se pudo crear la cuenta de administrador:', error);
    }
}

export function registrarUsuario(datos) {
    asegurarAdministrador();
    const usuarios = obtenerUsuarios();
    const correo = normalizarCorreo(datos.correo);

    if (usuarios.some((usuario) => normalizarCorreo(usuario.correo) === correo)) {
        return { correcto: false, mensaje: 'Ya existe una cuenta registrada con ese correo.' };
    }

    let id;
    if (globalThis.crypto && globalThis.crypto.randomUUID) {
        id = globalThis.crypto.randomUUID();
    } else {
        id = `usuario-${Date.now()}`;
    }

    const usuario = {
        id: id,
        nombre: String(datos.nombre || '').trim(),
        apellido: String(datos.apellido || '').trim(),
        correo: correo,
        celular: String(datos.celular || '').trim(),
        contrasena: String(datos.contrasena || ''),
        rol: ROL_USUARIO
    };

    try {
        localStorage.setItem(CLAVE_USUARIOS, JSON.stringify([...usuarios, usuario]));
        return { correcto: true, usuario };
    } catch (error) {
        console.error('No se pudo guardar el usuario:', error);
        return { correcto: false, mensaje: 'No se pudo guardar la cuenta en este navegador.' };
    }
}

// datos del usuario que se copian a la sesión (nunca la contraseña)
function crearSesion(usuario) {
    return {
        id: usuario.id,
        nombre: usuario.nombre,
        apellido: usuario.apellido,
        correo: usuario.correo,
        celular: usuario.celular,
        ciudad: usuario.ciudad || '',
        direccion: usuario.direccion || '',
        preferencias: Array.isArray(usuario.preferencias) ? usuario.preferencias : [],
        rol: normalizarRol(usuario.rol)
    };
}

// true solo si la sesión es de administrador y la cuenta guardada sigue teniendo ese rol
export function esAdministrador() {
    const sesion = obtenerSesion();
    if (!sesion || sesion.rol !== ROL_ADMIN) {
        return false;
    }

    return obtenerUsuarios().some((usuario) => usuario.id === sesion.id && usuario.rol === ROL_ADMIN);
}

// guarda los cambios hechos desde la página Mi perfil en la cuenta y en la sesión activa
export function actualizarPerfil(cambios) {
    const sesion = obtenerSesion();
    if (!sesion) {
        return { correcto: false, mensaje: 'Inicie sesión para guardar los cambios.' };
    }

    const usuarios = obtenerUsuarios();
    const indice = usuarios.findIndex((usuario) => usuario.id === sesion.id);
    if (indice === -1) {
        return { correcto: false, mensaje: 'No encontramos su cuenta en este navegador.' };
    }

    const correo = normalizarCorreo(cambios.correo);
    if (usuarios.some((usuario, posicion) => posicion !== indice && normalizarCorreo(usuario.correo) === correo)) {
        return { correcto: false, campo: 'correo', mensaje: 'Ya existe una cuenta registrada con ese correo.' };
    }

    const usuario = {
        ...usuarios[indice],
        nombre: String(cambios.nombre || '').trim(),
        apellido: String(cambios.apellido || '').trim(),
        correo: correo,
        celular: String(cambios.celular || '').trim(),
        ciudad: String(cambios.ciudad || '').trim(),
        direccion: String(cambios.direccion || '').trim(),
        preferencias: Array.isArray(cambios.preferencias) ? cambios.preferencias.map(String) : []
    };

    try {
        const actualizados = [...usuarios];
        actualizados[indice] = usuario;
        localStorage.setItem(CLAVE_USUARIOS, JSON.stringify(actualizados));
        localStorage.setItem(CLAVE_SESION, JSON.stringify(crearSesion(usuario)));
    } catch (error) {
        console.error('No se pudo guardar el perfil:', error);
        return { correcto: false, mensaje: 'No se pudieron guardar los cambios en este navegador.' };
    }

    actualizarNavegacionAuth();
    return { correcto: true, usuario: crearSesion(usuario) };
}

export function iniciarSesion(correo, contrasena) {
    asegurarAdministrador();
    const correoNormalizado = normalizarCorreo(correo);
    const usuario = obtenerUsuarios().find((item) => (
        normalizarCorreo(item.correo) === correoNormalizado
        && item.contrasena === String(contrasena || '')
    ));

    if (!usuario) {
        return { correcto: false, mensaje: 'Correo o contraseña inválidos.' };
    }

    const sesion = crearSesion(usuario);

    try {
        localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
        return { correcto: true, usuario: sesion };
    } catch (error) {
        console.error('No se pudo guardar la sesión:', error);
        return { correcto: false, mensaje: 'No se pudo iniciar sesión en este navegador.' };
    }
}

export function cerrarSesion() {
    localStorage.removeItem(CLAVE_SESION);
}

export function actualizarNavegacionAuth() {
    const sesion = obtenerSesion();
    const enlaceRegistro = document.querySelector('#nav-registrar');
    const enlaceLogin = document.querySelector('#nav-login');
    const menuCuenta = document.querySelector('#nav-cuenta');
    const nombreCuenta = document.querySelector('#nav-cuenta-nombre');
    const opcionesUsuario = document.querySelectorAll('[data-rol-usuario]');
    const opcionesAdmin = document.querySelectorAll('[data-rol-admin]');
    const sesionAdmin = Boolean(sesion) && esAdministrador();

    // las opciones del menú de cuenta cambian según el rol
    opcionesUsuario.forEach((opcion) => {
        opcion.classList.toggle('d-none', sesionAdmin);
    });
    opcionesAdmin.forEach((opcion) => {
        opcion.classList.toggle('d-none', !sesionAdmin);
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
            nombreCuenta.textContent = 'lector';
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
// espera a que perfil.js termine de dibujar la página para que el desplazamiento llegue al sitio correcto
function esperarPerfilListo() {
    return new Promise((resolver) => {
        const raiz = document.querySelector('#perfil');
        if (!raiz || raiz.dataset.listo) {
            resolver();
            return;
        }

        const terminar = () => {
            clearTimeout(limite);
            document.removeEventListener('perfil:listo', terminar);
            resolver();
        };
        const limite = setTimeout(terminar, 3000);
        document.addEventListener('perfil:listo', terminar);
    });
}

// abre la página de la cuenta; con "pedidos", "perfil" o "favoritos" muestra esa pestaña
async function irAPerfil(navegar, pestana) {
    if (typeof navegar !== 'function') {
        window.location.href = 'index.html?page=perfil';
        return;
    }

    await navegar('perfil');
    await esperarPerfilListo();
    if (pestana) {
        document.dispatchEvent(new CustomEvent('perfil:pestana', { detail: { pestana } }));
    }

    const destino = pestana ? document.getElementById('panel-barra') : null;
    if (destino) {
        destino.scrollIntoView({ behavior: 'smooth' });
    } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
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

        const resultado = registrarUsuario({
            nombre: formulario.elements.nombre.value,
            apellido: formulario.elements.apellido.value,
            correo: formulario.elements.correo.value,
            celular: formulario.elements.celular.value,
            contrasena: campoContrasena.value
        });

        if (!resultado.correcto) {
            mostrarModalMensaje('No se pudo crear la cuenta', resultado.mensaje, 'error');
            return;
        }

        formulario.reset();
        mostrarModalMensaje(
            'Cuenta creada',
            'Ahora inicia sesión con tu correo y contraseña.',
            'success',
            () => navegar('login')
        );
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

        const resultado = iniciarSesion(
            formulario.elements.correo.value,
            formulario.elements.contrasena.value
        );
        if (!resultado.correcto) {
            mostrarModalMensaje('No se pudo iniciar sesión', resultado.mensaje, 'error');
            return;
        }

        actualizarNavegacionAuth();

        // el administrador entra a su panel; el usuario normal sigue en el sitio
        if (resultado.usuario.rol === ROL_ADMIN) {
            mostrarModalMensaje(
                'Sesión iniciada',
                `¡Bienvenido/a, ${resultado.usuario.nombre}! Le llevamos al panel de administración.`,
                'success',
                () => { window.location.href = 'admin.html?page=panelAdmin'; }
            );
            return;
        }

        mostrarModalMensaje(
            'Sesión iniciada',
            `¡Bienvenido/a, ${resultado.usuario.nombre}!`,
            'success',
            () => navegar('inicio')
        );
    });
}

export function inicializarAuth(navegar) {
    actualizarNavegacionAuth();
    conectarFormularioRegistro(navegar);
    conectarFormularioLogin(navegar);

    if (eventosGlobalesConectados) return;
    eventosGlobalesConectados = true;
    document.addEventListener('click', (evento) => {
        if (evento.target.closest('[data-auth-cerrar]')) {
            cerrarSesion();
            actualizarNavegacionAuth();
            document.dispatchEvent(new CustomEvent('auth:sesion-cambio'));
        }
        const enlacePerfil = evento.target.closest('[data-auth-perfil]');
        if (enlacePerfil) {
            irAPerfil(navegar, enlacePerfil.dataset.authPerfil);
        }
    });

    window.addEventListener('storage', (evento) => {
        if (evento.key === CLAVE_SESION || evento.key === CLAVE_USUARIOS) {
            actualizarNavegacionAuth();
        }
    });
}
