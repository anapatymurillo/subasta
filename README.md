# 🛍️ Cosas en subasta

Catálogo de subasta para compartir con amistades. La gente puja sin crear cuenta, y quien ofrezca más al cierre se lleva el artículo. Tú administras todo desde una hoja de Google Sheets.

- **La app** (lo que ven tus amistades): `index.html`, `app.js`, `styles.css`, `config.js`. Se publica gratis en GitHub Pages.
- **El "cerebro"**: `apps-script/Code.gs`. Vive dentro de tu Google Sheets, recibe las pujas y valida las reglas.

Mientras `config.js` no tenga el link de Apps Script, la app funciona en **modo demo** con artículos de ejemplo.

---

## Paso 1 · Preparar tu Google Sheets (≈5 min)

1. Entra a [sheets.new](https://sheets.new) para crear una hoja nueva y nómbrala, por ejemplo, **Subasta**.
2. En el menú, ve a **Extensiones → Apps Script**.
3. Borra lo que aparece en el editor, pega **todo** el contenido de `apps-script/Code.gs` y guarda con el ícono 💾.
4. Arriba, en el selector de funciones, elige **`configurar`** y presiona **▶ Ejecutar**.
   - Google te pedirá permisos: **Revisar permisos** → elige tu cuenta.
   - Si aparece "Google no verificó esta app", es normal porque el script es tuyo: **Configuración avanzada → Ir a … (no seguro) → Permitir**.
5. Regresa a tu hoja. Ahora tiene las pestañas **Artículos, Pujas, Resumen y Configuración**. La pestaña vacía "Hoja 1" la puedes borrar.

## Paso 2 · Activar la conexión (≈3 min)

1. En el editor de Apps Script, ve a **Implementar → Nueva implementación**.
2. En el engrane ⚙️ elige **Aplicación web** y llena:
   - **Ejecutar como:** Yo
   - **Quién tiene acceso:** Cualquier usuario
3. Presiona **Implementar** y copia la **URL de la aplicación web** (termina en `/exec`).

## Paso 3 · Publicar la app en GitHub Pages (≈5 min)

1. En GitHub, crea un repositorio **público** llamado `subasta` (botón **New**).
2. Dentro del repositorio, entra a **Add file → Upload files** y arrastra `index.html`, `app.js`, `styles.css`, `config.js` y `README.md`. Presiona **Commit changes**.
3. Abre `config.js` en GitHub, presiona el lápiz ✏️, pega tu URL entre las comillas y presiona **Commit changes**:
   ```js
   API_URL: 'https://script.google.com/macros/s/XXXXXXXX/exec',
   ```
4. Ve a **Settings → Pages**. En **Source** elige *Deploy from a branch*, rama **main** y carpeta **/ (root)**, y presiona **Save**.
5. En 1 o 2 minutos tu app estará en **`https://TU-USUARIO.github.io/subasta/`**. ¡Ese es el link para compartir! 🎉

---

## Cómo usar tu hoja

### Pestaña **Artículos**: una fila por cosa

| Columna | Qué poner |
|---|---|
| **ID** | Déjalo vacío; se llena solo. No cambies un ID una vez que haya pujas. |
| **Nombre** | Ej. "Lámpara de escritorio". |
| **Descripción** | Medidas, detalles, si tiene algún defecto… |
| **Categoría** | Ej. Muebles, Ropa, Decoración. Se convierten en filtros. |
| **Estado** | Ej. Nuevo, Como nuevo, Buen estado, Usado. |
| **Precio de salida** | Opcional. Vacío = empieza en $10. |
| **Cómpralo ya** | Opcional. Si pones un precio, aparece el botón para llevárselo al instante (deja de mostrarse si las pujas lo superan). |
| **Fotos** | Link de Google Drive (ver abajo). Para varias fotos, sepáralas con comas. |
| **Visible** | Escribe **No** para ocultar un artículo sin borrarlo. |

### Fotos con Google Drive
1. Crea una carpeta en Drive (ej. "Fotos subasta") y sube ahí tus fotos.
2. Comparte la **carpeta**: **Compartir → Acceso general → Cualquier persona con el enlace (Lector)**.
3. Para cada foto, haz clic derecho → **Compartir → Copiar vínculo** y pégalo en la columna **Fotos**.

Tip: las fotos cuadradas o horizontales, con buena luz, se ven mejor.

### Pestaña **Configuración**
- **Título** y **Descripción**: lo que se ve arriba en la app.
- **Fecha de cierre**: cuándo termina la subasta. Puedes cambiarla cuando quieras y la app se actualiza sola.

### Pestaña **Pujas**
Se llena sola con fecha, artículo, nombre, WhatsApp y monto de cada puja. No la edites.

### Pestaña **Resumen**
Se actualiza con cada puja: ganador de cada artículo, monto, WhatsApp y un link **Abrir WhatsApp** con un mensaje listo para coordinar pago y entrega. Arriba aparece el **total recaudado**. Si quieres forzar una actualización: menú **🛍️ Subasta → Actualizar resumen**.

---

## Reglas de la subasta
- La primera puja debe ser al menos el **precio de salida** (o $10 si no hay).
- Cada puja nueva debe superar la actual por al menos **5 %** (mínimo $10, redondeado a $5).
- La subasta cierra a la hora exacta de **Fecha de cierre**, sin prórrogas.
- **Cómpralo ya** cierra el artículo en ese momento.
- El público solo ve el precio actual. Nombres y teléfonos solo los ves tú en la hoja.

## Si cambias el código de Apps Script
Después de editar `Code.gs`, ve a **Implementar → Administrar implementaciones → ✏️ → Versión: Nueva versión → Implementar**. Así el link sigue siendo el mismo.

## Probar en tu computadora
Desde esta carpeta, corre `python3 -m http.server 8765` y abre http://localhost:8765.
