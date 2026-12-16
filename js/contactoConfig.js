export const CONTACTO = {
    correo: 'contacto@ratondebiblioteca.co',
    instagram: '',
    facebook: '',
    whatsapp: ''
};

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
        const aviso = enlace.querySelector('.visually-hidden');
        if (aviso) aviso.hidden = !url;
    });
    document.querySelectorAll('footer [data-correo]').forEach((enlace) => {
        enlace.href = `mailto:${CONTACTO.correo}`;
        const texto = enlace.querySelector('span');
        if (texto) texto.textContent = CONTACTO.correo;
    });
}
