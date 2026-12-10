# Guía de integración del backend

Este documento describe cómo funciona hoy la persistencia del frontend y propone una API para sustituirla por un backend y una base de datos. **Los endpoints de esta guía son una propuesta: todavía no están implementados ni conectados al frontend.**

## Estado actual

El proyecto es un frontend estático con JavaScript ES Modules. `localStorage` es el almacenamiento permanente actual para cuentas, sesión, carrito, favoritos, pedidos y cambios del catálogo. Esos datos existen únicamente en el navegador y perfil donde se guardaron; no se comparten entre dispositivos ni usuarios. No hay un servidor de aplicación que los valide o sincronice.

El frontend sí hace `fetch()` para cargar sus fragmentos HTML y envía los formularios de contacto y suscripción a Formspree. Esas llamadas no son una API propia del proyecto.

## Qué guarda hoy el navegador

| Clave | Contenido actual | Comportamiento |
| --- | --- | --- |
| `ratonBiblioteca_usuarios` | Arreglo de cuentas con nombre, apellido, correo, celular y contraseña | El registro busca correos duplicados en ese arreglo y agrega la cuenta localmente. |
| `ratonBiblioteca_sesion` | Datos básicos de la cuenta activa: ID, nombre, apellido, correo y celular | El login compara correo y contraseña con las cuentas locales. Cerrar sesión elimina esta clave. |
| `carritoBiblioteca` | Arreglo de productos con datos visibles y cantidad | Agregar, quitar, cambiar cantidad y vaciar solo modifican el navegador. El carrito no se separa por usuario. |
| `ratonBiblioteca_favoritos_<id>` | Favoritos de una cuenta | Se selecciona usando el ID de la sesión. |
| `ratonBiblioteca_favoritos_visitante` | Favoritos sin sesión | Son independientes de las cuentas y no se migran al iniciar sesión. |
| `ratonBiblioteca_pedidos` | Arreglo de pedidos | Al confirmar la compra se guarda una copia local del carrito vinculada al ID y correo de la sesión. |
| `ratonBiblioteca_productos` | Productos creados desde el panel | El catálogo los agrega a los productos base definidos en el HTML. |
| `ratonBiblioteca_ajustesCatalogo` | Cambios y marcas de eliminación de productos base | El panel guarda los cambios por ID sin modificar el HTML de catálogo. |

El formulario del panel obtiene los datos de libro siguientes: nombre, autor, editorial, categoría, región, año, formato, páginas, idioma, descripción, precio, stock e imagen. Al crear un libro, el frontend calcula un ID numérico según el mayor ID que encuentre en la lista combinada. La portada se convierte a Data URL y queda guardada dentro de `localStorage`.

El catálogo y la ficha combinan los productos del HTML con los cambios locales. Los productos base no se crean ni se consultan desde una base de datos; el HTML es hoy su fuente original. El administrador puede editar y eliminar productos base, pero la eliminación se representa mediante `eliminado: true` en los ajustes. Los nuevos productos se agregan en otra clave.

## Consideraciones antes de conectar una API

- **No migrar la autenticación actual tal cual:** la contraseña se almacena en texto legible en `localStorage`. El backend debe guardar únicamente un hash seguro y verificar credenciales en el servidor.
- **El frontend no es una autoridad:** validar en backend correo único, permisos, campos, precios, disponibilidad, stock, cantidades y propiedad de los recursos.
- **No confiar en precios ni totales enviados por el navegador:** al crear el pedido, el backend debe consultar los productos actuales, validar stock y calcular el total.
- **Proteger el panel:** las operaciones de creación, edición y eliminación de libros requieren autenticación y autorización administrativa en el servidor. Ocultar controles en la interfaz no es autorización.
- **Cambiar el modelo de imágenes:** no almacenar portadas como Data URL en filas JSON ni en `localStorage`. Subirlas como archivo (`multipart/form-data`) y guardar en la base de datos una URL o identificador de almacenamiento.
- **Usar IDs estables:** UUID o IDs generados por el servidor, no el mayor ID calculado en el cliente. Definir una migración para conservar o mapear los IDs del HTML actual.
- **Elegir cómo manejar el carrito:** si se necesita persistencia entre dispositivos, guardar el carrito en servidor asociado a la cuenta. Si solo se necesita durante la navegación, puede seguir temporalmente en memoria o en almacenamiento local; el backend siempre debe recalcular la compra.
- **Definir sesión segura:** se recomienda cookie `HttpOnly`, `Secure` y `SameSite` con protección CSRF apropiada para la arquitectura desplegada. No guardar contraseñas ni tokens sensibles en `localStorage`.

## Contrato REST sugerido

Prefijo propuesto: `/api/v1`. Los ejemplos usan JSON, salvo la carga de portadas. Los cuerpos de respuesta son ilustrativos; acordar el formato final, validaciones y códigos de error junto al backend.

### Autenticación y cuenta

| Método y ruta | Acceso | Uso |
| --- | --- | --- |
| `POST /auth/register` | Público | Registrar nombre, apellido, correo, celular y contraseña. El servidor normaliza el correo y rechaza duplicados. |
| `POST /auth/login` | Público | Validar correo y contraseña; establecer una sesión segura. |
| `POST /auth/logout` | Sesión | Invalidar la sesión y limpiar la cookie. |
| `GET /auth/me` | Sesión | Obtener el perfil de la cuenta autenticada y comprobar que la sesión sigue vigente. |
| `PATCH /users/me` | Sesión | Actualizar datos editables del perfil. |

Ejemplo de registro:

```http
POST /api/v1/auth/register
Content-Type: application/json
```

```json
{
  "nombre": "Ana",
  "apellido": "Pérez",
  "correo": "ana@example.com",
  "celular": "3001234567",
  "contrasena": "ejemplo-no-usar-en-produccion"
}
```

El servidor no debe devolver la contraseña ni su hash. Para duplicados puede responder `409 Conflict`; para datos inválidos, `400 Bad Request` o `422 Unprocessable Entity`, según el estándar acordado.

### Catálogo y administración de libros

| Método y ruta | Acceso | Uso |
| --- | --- | --- |
| `GET /products` | Público | Listar productos activos; aceptar filtros como `q`, `categoria`, `region`, `precioMin`, `precioMax`, `page` y `pageSize`. |
| `GET /products/{id}` | Público | Obtener el detalle de un producto activo. |
| `POST /admin/products` | Administrador | Crear un producto. |
| `PATCH /admin/products/{id}` | Administrador | Actualizar campos de un producto existente, incluidos los que hoy son ajustes locales. |
| `DELETE /admin/products/{id}` | Administrador | Desactivar o eliminar lógicamente un producto; definir si se permite eliminarlo cuando aparece en pedidos. |
| `POST /admin/products/{id}/cover` | Administrador | Cargar la portada como archivo y devolver su URL. |

Todos los productos, incluso los diez actualmente declarados en `pages/catalogo.html`, deberían provenir del mismo catálogo backend una vez terminada la migración. El backend debería devolver IDs estables y un esquema uniforme; el frontend no tendrá que combinar productos HTML, productos locales y ajustes.

Ejemplo de representación de producto:

```json
{
  "id": "uuid-del-producto",
  "nombre": "Título del libro",
  "autor": "Nombre del autor",
  "editorial": "Editorial",
  "categoria": "clasica",
  "region": "andina",
  "anio": 2024,
  "formato": "Tapa blanda",
  "paginas": 240,
  "idioma": "Español",
  "descripcion": "Sinopsis del libro.",
  "precio": 45000,
  "stock": 12,
  "imagenUrl": "https://ejemplo.com/portadas/uuid.jpg",
  "activo": true
}
```

Para listados, es útil responder con paginación explícita:

```json
{
  "items": [],
  "page": 1,
  "pageSize": 8,
  "totalItems": 0,
  "totalPages": 0
}
```

### Favoritos

| Método y ruta | Acceso | Uso |
| --- | --- | --- |
| `GET /users/me/favorites` | Sesión | Listar favoritos de la cuenta. |
| `PUT /users/me/favorites/{productId}` | Sesión | Agregar un producto favorito; debe ser idempotente. |
| `DELETE /users/me/favorites/{productId}` | Sesión | Quitar un favorito. |

Actualmente se admiten favoritos de visitante y no existe migración automática al usuario. Para la primera integración se puede pedir inicio de sesión antes de guardar favoritos en backend o conservar los de visitante localmente. Si se desea transferirlos tras el login, definir explícitamente una operación de sincronización, validando cada ID de producto en el servidor.

### Carrito y pedidos

Si el carrito debe sincronizarse entre dispositivos, se puede añadir:

| Método y ruta | Acceso | Uso |
| --- | --- | --- |
| `GET /users/me/cart` | Sesión | Recuperar el carrito de la cuenta. |
| `PUT /users/me/cart/items/{productId}` | Sesión | Crear o actualizar la cantidad de un artículo. |
| `DELETE /users/me/cart/items/{productId}` | Sesión | Quitar un artículo. |
| `DELETE /users/me/cart` | Sesión | Vaciarlo. |

Para una primera versión más simple, el carrito puede seguir siendo temporal en el frontend y enviarse al confirmar. En ambos enfoques, el servidor debe validar IDs y cantidades, consultar precios/stock vigentes y calcular el total antes de crear el pedido.

| Método y ruta | Acceso | Uso |
| --- | --- | --- |
| `POST /orders` | Sesión | Crear un pedido usando los artículos del carrito actual o una lista de IDs y cantidades. |
| `GET /users/me/orders` | Sesión | Consultar los pedidos de la cuenta. |
| `GET /users/me/orders/{id}` | Sesión | Ver un pedido propio. |
| `GET /admin/orders` | Administrador | Consultar pedidos para gestión. |
| `PATCH /admin/orders/{id}` | Administrador | Cambiar estado del pedido con transiciones permitidas. |

Ejemplo de solicitud para crear un pedido:

```json
{
  "items": [
    { "productId": "uuid-del-producto", "cantidad": 2 }
  ]
}
```

El servidor debe asignar ID, usuario, fecha, estado inicial (`pendiente` si ese flujo se conserva), precio unitario aplicado y total. Conviene guardar en cada línea una copia histórica del nombre y precio de venta para que un cambio futuro en el catálogo no altere los pedidos existentes. El frontend actual crea esa copia localmente, pero no ofrece una pantalla para consultar pedidos.

### Contacto y suscripción

Los formularios actuales envían directamente a Formspree mediante el atributo `action`:

- Contacto: `pages/contactanos.html`.
- Suscripción al parche lector: `pages/catalogo.html`.

Si se desea que el backend propio reciba esos datos, reemplazar Formspree por `POST /contact-messages` y `POST /newsletter/subscriptions`, respectivamente. Validar entradas y aplicar protección contra spam/rate limiting en el servidor. No es necesario migrarlos para implementar autenticación, catálogo o pedidos.

## Orden sugerido de implementación

1. **Productos:** crear catálogo persistente y endpoints públicos; migrar los productos base del HTML y retirar la combinación con `ratonBiblioteca_productos` y `ratonBiblioteca_ajustesCatalogo`.
2. **Autenticación:** implementar registro, login, sesión, perfil y cierre; reemplazar `ratonBiblioteca_usuarios` y `ratonBiblioteca_sesion`. Proteger también rutas administrativas en backend.
3. **Pedidos:** crear `POST /orders` con validación de stock y cálculo de precios en servidor; reemplazar la escritura local de `ratonBiblioteca_pedidos`.
4. **Administración:** conectar el formulario del panel a operaciones CRUD y subir portadas al almacenamiento de archivos.
5. **Favoritos y carrito:** decidir si serán persistentes y por cuenta; conectar los endpoints correspondientes o documentar que el carrito de visitante solo vive en el navegador.
6. **Formularios externos:** decidir si contacto y suscripción siguen en Formspree o pasan al backend propio.

Durante la transición no conviene mantener simultáneamente dos fuentes de verdad. Una vez que un flujo lea y escriba la API, eliminar su persistencia local o implementar una migración temporal explícita; no asumir que la información de `localStorage` está disponible para el servidor.

## Archivos del frontend relacionados

- `js/auth.js`: registro, login, sesión y perfil local.
- `js/carrito.js`: estado del carrito y confirmación de compra.
- `js/pedidosStorage.js`: creación y lectura local de pedidos.
- `js/favoritosStorage.js`: favoritos por usuario o visitante.
- `js/productosStorage.js`: productos nuevos y ajustes del catálogo.
- `js/admin/eventosAdmin.js`: operaciones de administración actualmente locales.
- `js/catalogo.js`: catálogo, favoritos, productos guardados y suscripción.
- `js/infoCompra.js`: detalle de producto y favoritos.
- `js/eventos.js`: formulario de contacto.
