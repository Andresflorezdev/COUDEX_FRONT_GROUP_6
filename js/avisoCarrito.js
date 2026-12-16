const DURACION = 3500;
let aviso = null;
let temporizador = 0;

const crear = (etiqueta, clase) => Object.assign(document.createElement(etiqueta), { className: clase });

function ocultar() {
  clearTimeout(temporizador);
  aviso?.classList.remove('visible');
}

function programarCierre() {
  clearTimeout(temporizador);
  temporizador = setTimeout(ocultar, DURACION);
}

function crearAviso() {
  aviso = crear('div', 'aviso-carrito');

  const portada = crear('img', 'aviso-carrito-portada');
  portada.alt = '';
  const texto = crear('div', 'aviso-carrito-texto');
  texto.setAttribute('role', 'status');
  texto.append(crear('strong', ''), crear('span', ''));

  const ver = crear('button', 'aviso-carrito-ver');
  ver.type = 'button';
  ver.textContent = 'Ver carrito';
  ver.addEventListener('click', () => {
    ocultar();
    const panel = document.getElementById('panelCarrito');
    if (panel) bootstrap.Offcanvas.getOrCreateInstance(panel).show();
  });

  aviso.append(portada, texto, ver);
  aviso.addEventListener('pointerenter', () => clearTimeout(temporizador));
  aviso.addEventListener('pointerleave', programarCierre);
  aviso.addEventListener('focusin', () => clearTimeout(temporizador));
  aviso.addEventListener('focusout', programarCierre);
  document.body.append(aviso);
  document.addEventListener('show.bs.offcanvas', ocultar);
}

export function mostrarAvisoCarrito(producto, cantidad) {
  if (!aviso) crearAviso();
  const [portada, texto] = aviso.children;
  portada.src = producto.imagen || 'img/libro.svg';
  texto.children[0].textContent = cantidad > 1 ? `${cantidad} libros agregados al carrito` : 'Libro agregado al carrito';
  texto.children[1].textContent = producto.nombre || '';

  aviso.classList.remove('visible');
  void aviso.offsetWidth;
  aviso.classList.add('visible');
  programarCierre();
}
