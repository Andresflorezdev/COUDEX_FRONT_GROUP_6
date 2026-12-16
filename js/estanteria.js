import { agregarAlCarrito, pintarBotonCarrito } from './carrito.js';

const CATEGORIAS = {
  clasica: ['bi-book-half', 'Literatura clásica'],
  poesia: ['bi-feather', 'Poesía'],
  historia: ['bi-bank', 'Historia y crónicas'],
  infantil: ['bi-balloon', 'Infantil y juvenil'],
  contemporanea: ['bi-vector-pen', 'Contemporánea'],
  'realismo-magico': ['bi-stars', 'Realismo mágico']
};
const COLORES = ['rojo', 'amarillo', 'verde', 'crema', 'cafe', 'petroleo', 'terracota'];
const ABIERTO_AL_INICIO = /^cien a.os de soledad$/i;
const MAXIMO = 16;
const DURACION_GIRO = 750;

const crear = (etiqueta, clase, texto) => {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  if (texto) nodo.textContent = texto;
  return nodo;
};

function grosorLomo(libro) {
  const paginas = Number(libro.paginas) || 220;
  const porPaginas = 3.5 + Math.min(paginas, 500) / 500 * 1.5;
  return Math.max(porPaginas, String(libro.nombre).length > 24 ? 5 : 0);
}

function crearLibro(libro, indice) {
  const [icono] = CATEGORIAS[libro.categoria] || ['bi-book'];
  const item = crear('li', `estante-libro estante-${COLORES[indice % COLORES.length]}`);
  item.style.setProperty('--lomo', `${grosorLomo(libro).toFixed(2)}rem`);
  item.style.setProperty('--alto', [1, .95, .98, .92, .97, .94][indice % 6]);

  const boton = crear('button', 'estante-boton');
  boton.type = 'button';
  boton.setAttribute('aria-expanded', 'false');
  boton.setAttribute('aria-controls', 'estante-ficha');

  const caja = crear('span', 'estante-caja');
  const lomo = crear('span', 'estante-lomo');
  const textos = crear('span', 'estante-textos');
  textos.append(crear('span', 'estante-titulo', libro.nombre), crear('span', 'estante-autor', libro.autor || ''));
  const simbolo = crear('i', `bi ${icono}`);
  simbolo.setAttribute('aria-hidden', 'true');
  lomo.append(textos, simbolo);

  const tapa = crear('span', 'estante-tapa');
  const portada = crear('img');
  portada.src = libro.imagen || 'img/libro.svg';
  portada.alt = '';
  portada.decoding = 'async';
  tapa.append(portada);

  caja.append(lomo, tapa);
  boton.append(caja);
  item.append(boton);
  return item;
}

function pintarFicha(ficha, libro) {
  const datos = crear('div', 'estante-ficha-datos');
  const [, categoria] = CATEGORIAS[libro.categoria] || [];
  const paginas = Number(libro.paginas) ? `${libro.paginas} páginas` : '';
  datos.append(
    crear('h3', '', libro.nombre),
    crear('p', '', [libro.autor, categoria, paginas].filter(Boolean).join(' · '))
  );

  const acciones = crear('div', 'estante-ficha-acciones');
  const precio = crear('strong', '', `$${Number(libro.precio || 0).toLocaleString('es-CO')}`);
  const ver = crear('a', 'estante-ver', 'Ver el libro');
  ver.href = `index.html?page=infoCompra&producto=${encodeURIComponent(libro.id)}`;
  const carrito = crear('button', 'estante-agregar');
  carrito.type = 'button';
  pintarBotonCarrito(carrito, libro.stock);
  carrito.addEventListener('click', () => agregarAlCarrito({
    id: libro.id,
    nombre: libro.nombre,
    autor: libro.autor || '',
    precio: Number(libro.precio) || 0,
    stock: libro.stock,
    categoria: libro.categoria || '',
    region: libro.region || '',
    imagen: libro.imagen || ''
  }));
  acciones.append(precio, ver, carrito);
  ficha.replaceChildren(datos, acciones);
}

export function mostrarAbanico() {
  document.querySelector('.estante')?.setAttribute('hidden', '');
  document.querySelector('.abanico-libros')?.removeAttribute('hidden');
}

export function pintarEstanteria(libros) {
  const lista = document.querySelector('.estante-lista');
  const ficha = document.querySelector('#estante-ficha');
  if (!lista || !ficha) return;
  if (!libros.length) return mostrarAbanico();

  const visibles = libros.slice(0, MAXIMO);
  const items = visibles.map(crearLibro);
  lista.replaceChildren(...items);
  let abierto = -1;

  const animar = (item) => {
    item.classList.add('girando');
    setTimeout(() => item.classList.remove('girando'), DURACION_GIRO + 100);
  };

  const abrir = (indice, { mover = true } = {}) => {
    if (indice === abierto) return;
    if (abierto >= 0) {
      animar(items[abierto]);
      items[abierto].classList.remove('abierto');
      items[abierto].firstElementChild.setAttribute('aria-expanded', 'false');
    }
    abierto = indice;
    const item = items[indice];
    animar(item);
    item.classList.add('abierto');
    item.firstElementChild.setAttribute('aria-expanded', 'true');
    pintarFicha(ficha, visibles[indice]);
    if (!mover) return;
    setTimeout(() => {
      if (!item.isConnected || !item.classList.contains('abierto')) return;
      lista.scrollTo({ left: item.offsetLeft - (lista.clientWidth - item.offsetWidth) / 2, behavior: 'smooth' });
    }, DURACION_GIRO);
  };

  items.forEach((item, indice) => item.firstElementChild.addEventListener('click', () => abrir(indice)));
  lista.addEventListener('keydown', (evento) => {
    const paso = { ArrowRight: 1, ArrowLeft: -1 }[evento.key];
    const actual = items.findIndex((item) => item.contains(document.activeElement));
    if (!paso || actual < 0) return;
    evento.preventDefault();
    items[(actual + paso + items.length) % items.length].firstElementChild.focus();
  });

  const flechas = document.querySelector('.estante-flechas');
  flechas.addEventListener('click', (evento) => {
    const direccion = Number(evento.target.closest('[data-estante]')?.dataset.estante);
    if (direccion) lista.scrollBy({ left: direccion * lista.clientWidth * .7, behavior: 'smooth' });
  });
  const revisarEspacio = () => { flechas.hidden = lista.scrollWidth <= lista.clientWidth + 1; };
  new ResizeObserver(revisarEspacio).observe(lista);
  setTimeout(revisarEspacio, DURACION_GIRO + 50);

  abrir(Math.max(0, visibles.findIndex((libro) => ABIERTO_AL_INICIO.test(libro.nombre))));
}
