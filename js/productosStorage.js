import { pedir } from './api.js';

export async function obtenerLibrosApi({ incluirInactivos = false } = {}) {
    const query = new URLSearchParams({ pagina: '0', tamano: '100' });
    if (incluirInactivos) query.set('incluirInactivos', 'true');
    const respuesta = await pedir(`/api/libros?${query}`);
    const libros = Array.isArray(respuesta) ? respuesta : [...(respuesta?.content || [])];
    if (!Array.isArray(respuesta) && respuesta?.totalPages > 1) {
        const paginas = await Promise.all(Array.from({ length: respuesta.totalPages - 1 }, (_, indice) => {
            const params = new URLSearchParams(query);
            params.set('pagina', String(indice + 1));
            return pedir(`/api/libros?${params}`);
        }));
        paginas.forEach((pagina) => libros.push(...(pagina?.content || [])));
    }
    const categorias = {
        literatura_colombiana: 'clasica', poesía_colombiana: 'poesia',
        historia_y_crónicas_de_colombia: 'historia', literatura_infantil_y_juvenil_colombiana: 'infantil',
        literatura_contemporánea: 'contemporanea', realismo_mágico: 'realismo-magico'
    };
    return libros.map((libro) => ({
        ...libro,
        id: libro.idLibro,
        nombre: libro.titulo,
        categoria: categorias[String(libro.categoria || '').toLocaleLowerCase('es')] || String(libro.categoria || '').toLocaleLowerCase('es'),
        categorias: categorias[String(libro.categoria || '').toLocaleLowerCase('es')] || String(libro.categoria || '').toLocaleLowerCase('es'),
        region: String(libro.region || '').toLocaleLowerCase('es').replaceAll('_', '-'),
        imagen: libro.imagenUrl || '',
        anio: libro['año'] || libro.anio || (libro.fechaPublicacion ? Number(libro.fechaPublicacion.slice(0, 4)) : ''),
        stock: Number(libro.stock) || 0
    }));
}
