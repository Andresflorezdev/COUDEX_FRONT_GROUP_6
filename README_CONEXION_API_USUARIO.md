# Conexión del frontend con la API — experiencia de usuario

Este documento describe las conexiones que usa actualmente la experiencia de usuario de Ratón de Biblioteca. Incluye autenticación, consulta del catálogo y creación de pedidos. **No documenta la administración de libros ni otras funciones del panel admin.**

## Dirección de la API

El cliente compartido está en `js/api.js`. Usa `http://localhost:8080` por defecto y permite configurar otra dirección antes de cargar los módulos del frontend:

```html
<script>
  window.BIBLIOTECA_API_URL = 'https://api.ejemplo.com';
</script>
<script type="module" src="js/app.js"></script>
```

En desarrollo, inicia el backend en `http://localhost:8080` y abre el frontend desde un servidor HTTP local. No abras `index.html` con `file://`. El backend debe permitir por CORS el origen exacto del frontend, incluido el puerto, por ejemplo `http://localhost:5500`.

## Cliente HTTP compartido

Las páginas llaman a `pedir()` desde `js/api.js`, usando rutas relativas a la dirección base. El helper:

- Convierte los cuerpos de solicitud a JSON y establece `Content-Type: application/json`.
- Envía `Authorization: Bearer <token>` cuando existe un JWT.
- Devuelve `null` ante respuestas `204`.
- Convierte respuestas HTTP no exitosas y errores de conexión en `ErrorApi`.
- Ante `401`, elimina el JWT y el perfil local de sesión, y avisa a la aplicación para que actualice su estado.

El helper busca el mensaje de error en `message`, `mensaje` o `error`.

## Registro e inicio de sesión

El formulario de registro de `pages/registro.html` usa `POST /api/auth/registro`. `js/auth.js` adapta los nombres de los campos del formulario al contrato de la API:

```json
{
  "nombres": "Ana",
  "apellidos": "García",
  "correo": "ana@example.com",
  "telefono": "3001234567",
  "password": "clave123"
}
```

El login usa `POST /api/auth/login` y envía `{ "correo": "ana@example.com", "password": "clave123" }`. La respuesta contiene un `token`. El frontend lo guarda en `sessionStorage` con la clave `ratonBiblioteca_token` y después consulta `GET /api/auth/me` para obtener el perfil actual. El perfil visual se guarda en `localStorage` con la clave `ratonBiblioteca_sesion`; la contraseña no se guarda en el navegador.

El botón **Cerrar sesión** elimina el JWT y el perfil local, actualiza el menú y devuelve al usuario a la página principal. No se llama a una ruta de logout porque el JWT funciona sin estado en el backend.

## Catálogo y ficha de libro

`js/productosStorage.js` obtiene los libros con `GET /api/libros?pagina=0&tamano=100`. Si la respuesta es paginada y trae más páginas, solicita las páginas restantes. El catálogo se muestra en `pages/catalogo.html`; la ficha del libro toma sus datos de la misma colección consultada por `js/infoCompra.js`.

El adaptador convierte algunos campos de la respuesta para la interfaz, por ejemplo `idLibro` a `id`, `titulo` a `nombre` e `imagenUrl` a `imagen`. También traduce los enums de categoría del backend a los valores de filtro del catálogo. Las portadas se cargan desde `imagenUrl`; esa dirección debe apuntar a una imagen publicada y accesible para evitar respuestas `404`.

## Crear un pedido

Al pulsar **Comprar**, `js/carrito.js` envía el carrito a `POST /api/pedidos`. Se requiere una sesión iniciada. El cuerpo contiene el identificador del libro y la cantidad de cada línea:

```json
{
  "productos": [
    { "id_libro": "LIB001", "cantidad": 2 }
  ]
}
```

El backend obtiene el usuario autenticado desde el JWT y valida libros, existencias y precios. Si la solicitud termina correctamente, el frontend vacía el carrito y muestra:

> **Pedido recibido**  
> Gracias por realizar tu compra. Nos pondremos en contacto contigo.

Si falla, el carrito se conserva y se muestra el mensaje de error.

## Endpoints incluidos

| Funcionalidad de usuario | Método y ruta | Acceso |
| --- | --- | --- |
| Registrar cuenta | `POST /api/auth/registro` | Público |
| Iniciar sesión | `POST /api/auth/login` | Público |
| Obtener perfil actual | `GET /api/auth/me` | JWT |
| Listar libros | `GET /api/libros` | Público |
| Crear pedido | `POST /api/pedidos` | JWT |

El backend sigue siendo responsable de validar el JWT y autorizar cada operación protegida. Ocultar elementos en la interfaz no sustituye la autorización del servidor.

## Prueba local

1. Inicia el backend y confirma que responde en `http://localhost:8080`.
2. Sirve el frontend desde un origen HTTP local permitido por CORS.
3. Prueba registro, inicio de sesión, catálogo y una compra.
4. Si algo falla, revisa la pestaña **Network** del navegador: confirma la URL, el estado HTTP y el cuerpo de la respuesta. Para errores de portadas, revisa por separado la URL de `imagenUrl`.
