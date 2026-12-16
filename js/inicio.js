import { obtenerLibrosApi } from './productosStorage.js';
import { pintarBotonCarrito } from './carrito.js';

/**
 * inicio.js
 * Interactividad de la página de inicio (carrusel de testimonios).
 */

/** Conecta las flechas del carrusel de testimonios. Se llama tras inyectar inicio.html. */
export function initInicio() {
  cargarDestacadosDesdeApi();
  const carrusel = document.querySelector('#carrusel-testimonios');
  const botones = document.querySelectorAll('[data-inicio-carrusel]');
  if (!carrusel || !botones.length) return;

  botones.forEach((boton) => {
    boton.addEventListener('click', () => {
      const direccion = boton.dataset.inicioCarrusel === 'siguiente' ? 1 : -1;
      const tarjeta = carrusel.querySelector('.inicio-testimonio');
      const espacio = parseFloat(getComputedStyle(carrusel).columnGap) || 0;
      const paso = (tarjeta?.getBoundingClientRect().width || 300) + espacio;
      carrusel.scrollBy({ left: direccion * paso, behavior: 'smooth' });
    });
  });
}

// los cuatro populares del diseño, en orden; si alguno no está, se completa con otros del catálogo
const POPULARES = [/nocturno/, /coronel/, /que viva la m/, /cien a.os de soledad edici.n/];

function elegirPopulares(libros) {
  const titulo = (libro) => String(libro.nombre || '').toLocaleLowerCase('es');
  const elegidos = POPULARES.map((patron) => libros.find((libro) => patron.test(titulo(libro)))).filter(Boolean);
  return [...new Set([...elegidos, ...libros])].slice(0, 4);
}

async function cargarDestacadosDesdeApi() {
  const grid = document.querySelector('.inicio-populares-grid');
  if (!grid) return;

  try {
    const libros = await obtenerLibrosApi();
    if (!grid.isConnected) return;
    grid.replaceChildren();
    elegirPopulares(libros).forEach((libro) => {
      const tarjeta = document.createElement('article');
      tarjeta.className = 'inicio-popular';
      tarjeta.dataset.id = libro.id;
      tarjeta.dataset.nombre = libro.nombre;
      tarjeta.dataset.autor = libro.autor || '';
      tarjeta.dataset.precio = String(libro.precio || 0);
      tarjeta.dataset.stock = String(Number(libro.stock) || 0);
      tarjeta.dataset.categorias = libro.categoria || '';
      tarjeta.dataset.region = libro.region || '';
      tarjeta.dataset.stockUnidades = String(Math.max(0, Math.floor(Number(libro.stock) || 0)));

      const portada = document.createElement('img');
      portada.src = libro.imagen || 'img/libro.svg';
      portada.alt = `Portada de ${libro.nombre}`;
      portada.loading = 'lazy';
      portada.decoding = 'async';

      const datos = document.createElement('div');
      datos.className = 'inicio-popular-datos';
      const titulo = document.createElement('h3');
      titulo.textContent = libro.nombre;
      const precio = document.createElement('strong');
      precio.textContent = `$${Number(libro.precio || 0).toLocaleString('es-CO')}`;
      datos.append(titulo, precio);

      const boton = document.createElement('button');
      boton.type = 'button';
      boton.className = 'inicio-btn-carrito';
      pintarBotonCarrito(boton, libro.stock);
      tarjeta.append(portada, datos, boton);
      grid.appendChild(tarjeta);
    });
  } catch (error) {
    console.error('No se pudieron cargar los libros destacados:', error);
    if (grid.isConnected) grid.textContent = 'No se pudieron cargar los libros del catálogo.';
  }
}
