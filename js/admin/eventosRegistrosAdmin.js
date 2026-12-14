/**
 * eventosRegistrosAdmin.js - Admin · Registros
 * Alta de clientes y administradores (POST /api/usuarios) y activar o desactivar cuentas
 * (PATCH /api/usuarios/{id}/activar|desactivar). Todo sale y se guarda en el backend.
 */
import { pedir } from '../api.js';
import { formatearFecha } from '../pedidosFormato.js';
import { avisar, confirmarAdmin, mensajeDeError, mostrarClaveTemporal, idAdminActual } from './uiAdmin.js';
import { pintarComunidad, pintarCargando, pintarError } from './estadisticasAdmin.js';

const USUARIOS_POR_PAGINA = 10;
const ROLES = { user: 'Cliente', admin: 'Administrador' };
const FILTROS = [['todos', 'Todos'], ['clientes', 'Clientes'], ['administradores', 'Administradores'], ['inactivos', 'Inactivos']];
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function crear(etiqueta, clase, texto) {
    const el = document.createElement(etiqueta);
    if (clase) el.className = clase;
    if (texto !== undefined) el.textContent = texto;
    return el;
}

function normalizarTexto(texto) {
    return String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('es');
}

const rolDe = (u) => (String(u.rol).toLowerCase() === 'admin' ? 'admin' : 'user');
const estaActivo = (u) => u.activo !== false;
const nombreDe = (u) => `${u.nombres || ''} ${u.apellidos || ''}`.trim() || u.correo;
const idVisible = (u) => `#USR-${String(u.idUsuario).padStart(3, '0')}`;

export async function inicializarRegistrosAdmin() {
    const tbody = document.querySelector('#tabla-usuarios');
    const formulario = document.querySelector('#form-usuario');
    if (!tbody || !formulario) return;

    const errorFormulario = document.querySelector('#form-usuario-error');
    const botonGuardar = document.querySelector('#boton-guardar-usuario');
    const botonLimpiar = document.querySelector('#boton-limpiar-usuario');
    const buscador = document.querySelector('#buscar-usuario');
    const botonActualizar = document.querySelector('#boton-actualizar-usuarios');
    const contador = document.querySelector('#contador-usuarios');
    const filtros = document.querySelector('#filtros-usuarios');
    const paginacion = document.querySelector('#admin-paginas');
    const listaCiudades = document.querySelector('#ciudades-registradas');
    const lateral = document.querySelector('#admin-panel-lateral');

    let usuarios = [];
    let estadoLista = 'cargando'; // cargando | listo | error
    let errorLista = null;
    let filtro = 'todos';
    let busqueda = '';
    let pagina = 1;
    let guardando = false;

    /* ----- formulario ----- */

    function limpiarErrores() {
        errorFormulario.hidden = true;
        errorFormulario.textContent = '';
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

    function validar() {
        limpiarErrores();
        const v = (n) => formulario.elements[n].value.trim();
        let primero = null;
        const falla = (nombre, mensaje) => { errorDeCampo(nombre, mensaje); primero ??= nombre; };
        if (!v('nombres')) falla('nombres', 'Escribe los nombres.');
        if (!v('apellidos')) falla('apellidos', 'Escribe los apellidos.');
        if (!v('correo')) falla('correo', 'Escribe el correo.');
        else if (!CORREO.test(v('correo'))) falla('correo', 'El correo no parece válido.');
        if (v('telefono') && !/^\d{10}$/.test(v('telefono'))) falla('telefono', 'El teléfono debe tener 10 dígitos.');
        const clave = formulario.elements.password.value;
        if (clave && (clave.length < 8 || clave.length > 72)) falla('password', 'La contraseña debe tener entre 8 y 72 caracteres.');
        else if (clave && !(/\p{L}/u.test(clave) && /\d/.test(clave))) falla('password', 'Debe incluir al menos una letra y un número.');
        if (primero) { formulario.elements[primero].focus(); return null; }
        return {
            nombres: v('nombres'),
            apellidos: v('apellidos'),
            correo: v('correo').toLowerCase(),
            telefono: v('telefono'),
            ciudad: v('ciudad'),
            rol: formulario.elements.rol.value,
            ...(clave ? { password: clave } : {})
        };
    }

    function bloquear(bloqueado) {
        guardando = bloqueado;
        botonGuardar.disabled = bloqueado;
        botonLimpiar.disabled = bloqueado;
        botonGuardar.textContent = bloqueado ? 'Creando…' : 'Crear registro';
        formulario.setAttribute('aria-busy', String(bloqueado));
    }

    formulario.addEventListener('reset', limpiarErrores);

    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        if (guardando) return;
        const datos = validar();
        if (!datos) return;

        if (datos.rol === 'admin') {
            const ok = await confirmarAdmin({
                titulo: 'Crear administrador',
                mensaje: `${datos.nombres} ${datos.apellidos} tendrá acceso completo al panel: libros, pedidos y usuarios. ¿Confirmas que debe ser administrador?`,
                textoConfirmar: 'Crear administrador'
            });
            if (!ok) return;
        }

        bloquear(true);
        let respuesta;
        try {
            respuesta = await pedir('/api/usuarios', { metodo: 'POST', cuerpo: datos });
        } catch (error) {
            console.error('No se pudo crear el usuario:', error);
            bloquear(false);
            if (error?.status === 401) return;
            manejarErrorAlta(error);
            return;
        }
        bloquear(false);

        const creado = respuesta?.usuario;
        if (creado) usuarios = [{ totalPedidos: 0, ...creado }, ...usuarios.filter((u) => u.idUsuario !== creado.idUsuario)];
        const nombre = creado ? nombreDe(creado) : `${datos.nombres} ${datos.apellidos}`;
        formulario.reset();
        busqueda = ''; buscador.value = ''; filtro = 'todos'; pagina = 1;
        avisar(`Creaste la cuenta de ${nombre}.`, 'exito');
        pintarTodo();
        if (respuesta?.passwordTemporal) {
            await mostrarClaveTemporal({ nombre, correo: creado?.correo || datos.correo, clave: respuesta.passwordTemporal });
        }
        // se vuelve a pedir la lista para tener los datos exactos del servidor
        void cargarUsuarios({ silencioso: true });
    });

    /** Errores del servidor: 400 con campos (mapa campo→mensaje), 409 de correo repetido, etc. */
    function manejarErrorAlta(error) {
        if (error?.status === 409) {
            errorDeCampo('correo', 'Ya existe una cuenta con este correo.');
            formulario.elements.correo.focus();
            return;
        }
        const campos = error?.status === 400 && error.data && typeof error.data === 'object' && !error.data.message ? error.data : null;
        if (campos) {
            let alguno = false;
            Object.entries(campos).forEach(([campo, mensaje]) => { alguno = errorDeCampo(campo, String(mensaje)) || alguno; });
            if (alguno) return;
        }
        errorFormulario.textContent = mensajeDeError(error, 'crear usuarios');
        errorFormulario.hidden = false;
        errorFormulario.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    /* ----- datos ----- */

    function pintarLateral() {
        if (!lateral) return;
        lateral.dataset.panel = 'usuarios';
        if (estadoLista === 'cargando' && usuarios.length === 0) pintarCargando(lateral, 'Comunidad Lectora');
        else if (estadoLista === 'error') pintarError(lateral, errorLista, () => { void cargarUsuarios(); }, 'Comunidad Lectora');
        else pintarComunidad(lateral, usuarios);
    }

    function pintarCiudades() {
        const ciudades = [...new Set(usuarios.map((u) => (u.ciudad || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
        listaCiudades.replaceChildren(...ciudades.map((c) => { const o = document.createElement('option'); o.value = c; return o; }));
    }

    async function cargarUsuarios({ silencioso = false } = {}) {
        if (!silencioso) { estadoLista = 'cargando'; errorLista = null; }
        botonActualizar.disabled = true;
        if (!silencioso) pintarTodo();
        try {
            const respuesta = await pedir('/api/usuarios');
            usuarios = (Array.isArray(respuesta) ? respuesta : (respuesta?.content || []))
                .sort((a, b) => Number(b.idUsuario) - Number(a.idUsuario));
            estadoLista = 'listo';
            errorLista = null;
        } catch (error) {
            console.error('No se pudieron cargar los usuarios:', error);
            if (!silencioso) { estadoLista = 'error'; errorLista = error; }
        } finally {
            botonActualizar.disabled = false;
        }
        pintarTodo();
    }

    /* ----- tabla ----- */

    function filtrados() {
        const consulta = normalizarTexto(busqueda.trim()).replace(/^#/, '');
        return usuarios.filter((u) => {
            if (filtro === 'clientes' && !(rolDe(u) === 'user' && estaActivo(u))) return false;
            if (filtro === 'administradores' && !(rolDe(u) === 'admin' && estaActivo(u))) return false;
            if (filtro === 'inactivos' && estaActivo(u)) return false;
            if (!consulta) return true;
            return [nombreDe(u), u.correo, u.ciudad, idVisible(u), u.idUsuario].some((c) => normalizarTexto(c).includes(consulta));
        });
    }

    function pintarFiltros() {
        filtros.replaceChildren();
        const cuentas = {
            todos: usuarios.length,
            clientes: usuarios.filter((u) => rolDe(u) === 'user' && estaActivo(u)).length,
            administradores: usuarios.filter((u) => rolDe(u) === 'admin' && estaActivo(u)).length,
            inactivos: usuarios.filter((u) => !estaActivo(u)).length
        };
        FILTROS.forEach(([clave, texto]) => {
            const b = crear('button', `admin-filtro${filtro === clave ? ' admin-filtro-activo' : ''}`);
            b.type = 'button';
            b.dataset.filtroUsuarios = clave;
            b.setAttribute('aria-pressed', String(filtro === clave));
            b.append(texto, crear('span', 'admin-filtro-cuenta', String(cuentas[clave])));
            filtros.appendChild(b);
        });
    }

    function filaMensaje(contenido, clase) {
        const fila = crear('tr', 'admin-fila-mensaje');
        const celda = crear('td', clase);
        celda.colSpan = 8;
        if (typeof contenido === 'string') celda.textContent = contenido; else celda.append(...contenido);
        fila.appendChild(celda);
        return fila;
    }

    function filaDeUsuario(u) {
        const fila = crear('tr', estaActivo(u) ? '' : 'admin-fila-inactiva');
        fila.appendChild(crear('td', 'admin-celda-id', idVisible(u)));

        const cNombre = crear('td', 'admin-celda-nombre');
        const nombre = crear('strong', '', nombreDe(u));
        if (String(u.idUsuario) === String(idAdminActual())) nombre.append(' ', crear('span', 'admin-pastilla admin-pastilla-ok admin-pastilla-yo', 'Tú'));
        cNombre.append(nombre, crear('span', '', u.correo || ''));
        fila.appendChild(cNombre);

        const cRol = crear('td');
        cRol.appendChild(crear('span', `admin-pastilla ${rolDe(u) === 'admin' ? 'admin-pastilla-aviso' : 'admin-pastilla-categoria'}`, ROLES[rolDe(u)]));
        fila.appendChild(cRol);

        fila.appendChild(crear('td', '', u.ciudad || '—'));
        fila.appendChild(crear('td', 'admin-celda-fecha', formatearFecha(u.fechaRegistro)));
        fila.appendChild(crear('td', 'admin-celda-pedidos', u.totalPedidos === null || u.totalPedidos === undefined ? '—' : String(u.totalPedidos)));

        const cEstado = crear('td');
        cEstado.appendChild(crear('span', `admin-pastilla ${estaActivo(u) ? 'admin-pastilla-ok' : 'admin-pastilla-neutra'}`, estaActivo(u) ? 'Activo' : 'Inactivo'));
        fila.appendChild(cEstado);

        const cAcc = crear('td');
        const propio = String(u.idUsuario) === String(idAdminActual());
        const activo = estaActivo(u);
        const b = crear('button', 'admin-accion');
        b.type = 'button';
        b.dataset.accionUsuario = activo ? 'desactivar' : 'activar';
        b.dataset.idUsuario = u.idUsuario;
        const icono = crear('i', `bi ${activo ? 'bi-person-dash' : 'bi-person-check'}`);
        icono.setAttribute('aria-hidden', 'true');
        b.append(icono, activo ? ' Desactivar' : ' Reactivar');
        b.setAttribute('aria-label', `${activo ? 'Desactivar' : 'Reactivar'}: ${nombreDe(u)}`);
        if (propio && activo) {
            b.disabled = true;
            b.title = 'No puedes desactivar tu propia cuenta desde el panel.';
        }
        cAcc.appendChild(b);
        fila.appendChild(cAcc);
        return fila;
    }

    function pintarPaginacion(total) {
        paginacion.replaceChildren();
        if (total <= 1) return;
        const agregar = (texto, destino, { activo = false, desactivado = false, etiqueta = '' } = {}) => {
            const li = crear('li');
            const b = crear('button', `admin-pagina${activo ? ' admin-pagina-activa' : ''}`, texto);
            b.type = 'button';
            b.dataset.paginaAdmin = destino;
            b.disabled = desactivado;
            if (etiqueta) b.setAttribute('aria-label', etiqueta);
            if (activo) b.setAttribute('aria-current', 'page');
            li.appendChild(b);
            paginacion.appendChild(li);
        };
        agregar('Anterior', pagina - 1, { desactivado: pagina === 1 });
        for (let n = 1; n <= total; n += 1) agregar(String(n), n, { activo: n === pagina, etiqueta: `Página ${n}` });
        agregar('Siguiente', pagina + 1, { desactivado: pagina === total });
    }

    function pintarTabla() {
        tbody.replaceChildren();
        tbody.closest('table').setAttribute('aria-busy', String(estadoLista === 'cargando'));
        if (estadoLista === 'cargando' && usuarios.length === 0) {
            contador.textContent = '…';
            filtros.replaceChildren();
            tbody.appendChild(filaMensaje('Cargando usuarios…', 'admin-mensaje-carga'));
            pintarPaginacion(0);
            return;
        }
        if (estadoLista === 'error') {
            contador.textContent = '—';
            filtros.replaceChildren();
            const texto = crear('span', '', mensajeDeError(errorLista, 'ver los usuarios'));
            texto.setAttribute('role', 'alert');
            const contenido = [texto];
            if (![401, 403].includes(Number(errorLista?.status))) {
                const r = crear('button', 'admin-boton admin-boton-dorado admin-boton-chico', 'Reintentar');
                r.type = 'button';
                r.dataset.reintentar = 'usuarios';
                contenido.push(r);
            }
            tbody.appendChild(filaMensaje(contenido, 'admin-mensaje-error'));
            pintarPaginacion(0);
            return;
        }
        contador.textContent = `${usuarios.length} ${usuarios.length === 1 ? 'registro' : 'registros'}`;
        pintarFiltros();
        const lista = filtrados();
        if (lista.length === 0) {
            tbody.appendChild(filaMensaje(
                usuarios.length === 0 ? 'Todavía no hay usuarios registrados.' : 'Ningún usuario coincide con tu búsqueda o filtro.',
                'admin-mensaje-vacio'
            ));
            pintarPaginacion(0);
            return;
        }
        const total = Math.max(1, Math.ceil(lista.length / USUARIOS_POR_PAGINA));
        pagina = Math.min(Math.max(1, pagina), total);
        const inicio = (pagina - 1) * USUARIOS_POR_PAGINA;
        lista.slice(inicio, inicio + USUARIOS_POR_PAGINA).forEach((u) => tbody.appendChild(filaDeUsuario(u)));
        pintarPaginacion(total);
    }

    function pintarTodo() {
        pintarTabla();
        pintarLateral();
        pintarCiudades();
    }

    /* ----- activar / desactivar ----- */

    async function cambiarEstado(usuario, accion) {
        if (accion === 'desactivar') {
            const ok = await confirmarAdmin({
                titulo: 'Desactivar cuenta',
                mensaje: `${nombreDe(usuario)} no podrá iniciar sesión mientras esté inactiva. Sus pedidos y datos se conservan y puedes reactivarla cuando quieras.`,
                textoConfirmar: 'Desactivar',
                peligro: true
            });
            if (!ok) return;
        }
        try {
            const actualizado = await pedir(`/api/usuarios/${encodeURIComponent(usuario.idUsuario)}/${accion}`, { metodo: 'PATCH' });
            const i = usuarios.findIndex((u) => u.idUsuario === usuario.idUsuario);
            // la respuesta de estos endpoints no trae el total de pedidos: se conserva el que ya teníamos
            if (i >= 0) usuarios[i] = { ...usuarios[i], ...(actualizado || {}), totalPedidos: usuarios[i].totalPedidos, activo: accion === 'activar' };
            avisar(accion === 'desactivar' ? `Desactivaste la cuenta de ${nombreDe(usuario)}.` : `Reactivaste la cuenta de ${nombreDe(usuario)}.`, 'exito');
            pintarTodo();
        } catch (error) {
            console.error(`No se pudo ${accion} la cuenta:`, error);
            if (error?.status === 401) return;
            avisar(mensajeDeError(error, `${accion} cuentas`), 'error');
            if (error?.status === 404) await cargarUsuarios();
        }
    }

    /* ----- eventos ----- */

    buscador.addEventListener('input', (e) => { busqueda = e.target.value; pagina = 1; pintarTabla(); });

    filtros.addEventListener('click', (e) => {
        const b = e.target.closest('[data-filtro-usuarios]');
        if (!b) return;
        filtro = b.dataset.filtroUsuarios;
        pagina = 1;
        pintarTabla();
        filtros.querySelector('[aria-pressed="true"]')?.focus();
    });

    paginacion.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pagina-admin]');
        if (!b || b.disabled) return;
        pagina = Number(b.dataset.paginaAdmin);
        pintarTabla();
        document.querySelector('#admin-lista-titulo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    botonActualizar.addEventListener('click', () => { void cargarUsuarios(); });

    tbody.addEventListener('click', (e) => {
        if (e.target.closest('[data-reintentar]')) { void cargarUsuarios(); return; }
        const b = e.target.closest('[data-accion-usuario]');
        if (!b || b.disabled) return;
        const usuario = usuarios.find((u) => String(u.idUsuario) === b.dataset.idUsuario);
        if (usuario) void cambiarEstado(usuario, b.dataset.accionUsuario);
    });

    await cargarUsuarios();
}
