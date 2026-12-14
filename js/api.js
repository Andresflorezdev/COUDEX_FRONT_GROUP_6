// Cambia a 'local' para usar el backend de tu computador.
const ENTORNO_API = 'desplegada';
const URLS_API = {
    local: 'http://localhost:8080',
    desplegada: 'https://coudex-back-end-group-6.onrender.com'
};
const API_BASE_URL = window.BIBLIOTECA_API_URL || URLS_API[ENTORNO_API];
const TOKEN_KEY = 'ratonBiblioteca_token';

export class ErrorApi extends Error {
    constructor(message, status = 0, data = null) {
        super(message);
        this.name = 'ErrorApi';
        this.status = status;
        this.data = data;
    }
}

/**
 * sinSesion: no envía el token y un 401 no cierra la sesión. Sirve para comprobar credenciales
 * (por ejemplo la contraseña actual) sin que un error de clave expulse a quien ya está dentro.
 */
export async function pedir(ruta, { metodo = 'GET', cuerpo, headers = {}, sinSesion = false } = {}) {
    const token = sinSesion ? null : sessionStorage.getItem(TOKEN_KEY);
    const opciones = { method: metodo, headers: { Accept: 'application/json', ...headers } };
    if (cuerpo !== undefined) {
        if (cuerpo instanceof FormData) {
            opciones.body = cuerpo;
        } else {
            opciones.headers['Content-Type'] = 'application/json';
            opciones.body = JSON.stringify(cuerpo);
        }
    }
    if (token) opciones.headers.Authorization = `Bearer ${token}`;

    let respuesta;
    try {
        respuesta = await fetch(`${API_BASE_URL}${ruta}`, opciones);
    } catch (error) {
        throw new ErrorApi('No se pudo conectar con el servidor. Revisa que el backend esté iniciado.', 0, error);
    }
    if (respuesta.status === 401 && token) {
        sessionStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem('ratonBiblioteca_sesion');
        window.dispatchEvent(new CustomEvent('raton:sesion-expirada'));
    }
    if (respuesta.status === 204) return null;
    const texto = await respuesta.text();
    let datos = null;
    try { datos = texto ? JSON.parse(texto) : null; } catch { datos = texto; }
    if (!respuesta.ok) {
        const mensaje = datos?.message || datos?.mensaje || datos?.error || `La solicitud falló (${respuesta.status}).`;
        throw new ErrorApi(mensaje, respuesta.status, datos);
    }
    return datos;
}

export function guardarToken(token) {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
}

export function hayToken() {
    return Boolean(sessionStorage.getItem(TOKEN_KEY));
}
