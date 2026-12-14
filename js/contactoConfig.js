/**
 * contactoConfig.js
 * Datos de contacto y redes del sitio. Un valor vacío ('') oculta ese enlace del pie de página,
 * así nunca se muestra un enlace inventado.
 *
 * PENDIENTE (los debe entregar el negocio):
 *   - instagram: URL completa del perfil, ej. 'https://www.instagram.com/<usuario>/'
 *   - facebook:  URL completa de la página, ej. 'https://www.facebook.com/<pagina>'
 *   - whatsapp:  solo dígitos con indicativo de país, sin + ni espacios, ej. '573001234567'
 */
export const CONTACTO = {
    correo: 'contacto@ratondebiblioteca.co',
    instagram: '',
    facebook: '',
    whatsapp: ''
};

/** Conecta el pie de página con CONTACTO. Se llama después de inyectar components/footer.html. */
export function initFooter() {
    const urls = {
        instagram: CONTACTO.instagram,
        facebook: CONTACTO.facebook,
        whatsapp: /^\d{8,15}$/.test(CONTACTO.whatsapp) ? `https://wa.me/${CONTACTO.whatsapp}` : ''
    };
    document.querySelectorAll('footer [data-red]').forEach((enlace) => {
        const url = urls[enlace.dataset.red];
        if (url) {
            enlace.href = url;
            enlace.hidden = false;
        } else {
            enlace.hidden = true;
            enlace.removeAttribute('href');
        }
    });
    document.querySelectorAll('footer [data-correo]').forEach((enlace) => {
        enlace.href = `mailto:${CONTACTO.correo}`;
        const texto = enlace.querySelector('span');
        if (texto) texto.textContent = CONTACTO.correo;
    });
}
