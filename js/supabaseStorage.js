/**
 * Sube portadas al bucket público de Supabase Storage.
 * Configura window.SUPABASE_STORAGE_CONFIG antes de cargar appAdmin.js:
 * { url, publishableKey, bucket }
 */
function obtenerConfiguracion() {
    const configuracion = window.SUPABASE_STORAGE_CONFIG || {};
    const url = String(configuracion.url || '').trim().replace(/\/+$/, '');
    const publishableKey = String(configuracion.publishableKey || '').trim();
    const bucket = String(configuracion.bucket || '').trim();

    if (!url || !publishableKey || !bucket) {
        throw new Error('Falta configurar la URL, la clave pública y el bucket de Supabase Storage.');
    }
    return { url, publishableKey, bucket };
}

function normalizarNombreArchivo(nombre) {
    const normalizado = String(nombre || 'portada')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Za-z0-9._-]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^[.-]+|[.-]+$/g, '');
    return normalizado || 'portada';
}

function codificarRuta(ruta) {
    return ruta.split('/').map(encodeURIComponent).join('/');
}

export async function subirPortadaSupabase(archivo) {
    if (!(archivo instanceof File)) {
        throw new Error('Selecciona una imagen para la portada.');
    }
    if (!archivo.type.startsWith('image/')) {
        throw new Error('El archivo debe ser una imagen.');
    }

    const { url, publishableKey, bucket } = obtenerConfiguracion();
    const nombre = normalizarNombreArchivo(archivo.name);
    const identificador = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const ruta = `portadas/${identificador}-${nombre}`;
    const endpoint = `${url}/storage/v1/object/${encodeURIComponent(bucket)}/${codificarRuta(ruta)}`;
    const respuesta = await fetch(endpoint, {
        method: 'POST',
        headers: {
            apikey: publishableKey,
            Authorization: `Bearer ${publishableKey}`,
            'Content-Type': archivo.type,
            'x-upsert': 'false'
        },
        body: archivo
    });

    if (!respuesta.ok) {
        const cuerpo = await respuesta.text();
        let datos = null;
        try {
            datos = cuerpo ? JSON.parse(cuerpo) : null;
        } catch { /* respuesta no JSON */ }
        const detalle = datos?.message || datos?.error || datos?.statusCode || cuerpo;
        throw new Error(detalle || `Supabase rechazó la imagen (${respuesta.status}).`);
    }

    return `${url}/storage/v1/object/public/${encodeURIComponent(bucket)}/${codificarRuta(ruta)}`;
}
