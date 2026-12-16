/**
 * contactoConfig.js
 * Datos de contacto y redes del sitio. Con un valor vacío ('') Instagram y Facebook se ven como en el
 * diseño pero sin enlace, y WhatsApp se oculta: así nunca se publica un enlace inventado.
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

/** Conecta con CONTACTO las redes del pie de página y las de la vista Contáctanos. */
export function pintarRedes() {
    const urls = {
        instagram: CONTACTO.instagram,
        facebook: CONTACTO.facebook,
        whatsapp: /^\d{8,15}$/.test(CONTACTO.whatsapp) ? `https://wa.me/${CONTACTO.whatsapp}` : ''
    };
    document.querySelectorAll('[data-red]').forEach((enlace) => {
        const url = urls[enlace.dataset.red];
        if (url) enlace.href = url;
        else enlace.removeAttribute('href');
        enlace.hidden = !url && enlace.dataset.red === 'whatsapp';
        // el aviso de "otra pestaña" solo tiene sentido si hay enlace
        const aviso = enlace.querySelector('.visually-hidden');
        if (aviso) aviso.hidden = !url;
    });
    document.querySelectorAll('footer [data-correo]').forEach((enlace) => {
        enlace.href = `mailto:${CONTACTO.correo}`;
        const texto = enlace.querySelector('span');
        if (texto) texto.textContent = CONTACTO.correo;
    });
}
