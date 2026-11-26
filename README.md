# Colector de Polvo de Acopio Fino

Visor de montaje para terreno y seguimiento de faltantes desde oficina. GitHub Pages sirve la aplicación desde `docs/`. Firebase Authentication identifica a cada usuario y Cloud Firestore aloja el registro en vivo.

## Uso

- **Terreno**. Busca el TAG o marca, abre su ficha y pulsa **Marcar montado** o **Marcar faltante**. El registro incluye usuario y fecha. Puedes guardar una observación y una foto.
- **Oficina**. Los faltantes confirmados aparecen en la bandeja de gestión. Registra si la pieza se pidió a bodega, quedó en búsqueda con expedición, se ubicó o se entregó. Puedes agregar contacto, folio y ubicación, y exportar los resultados a Excel mediante CSV.
- Usa **Ver solo estructura**, **Ver equipos + ductería** o **Conjunto completo** para cambiar la vista. Consulta las cotas y la revisión del plano en la ficha.

Las posiciones e identificadores de instancia del modelo requieren cotejo en terreno. Las láminas fuente se consultan desde el visor. Al perder la conexión, el visitante conserva los datos ya cargados y debe volver a guardar los cambios pendientes cuando recupere señal.

## Administración

1. Crea un proyecto Firebase dedicado y una base Cloud Firestore en modo de producción. Habilita el proveedor de autenticación Correo electrónico y contraseña. Agrega `javieraburtosm.github.io` a los dominios autorizados de Firebase Authentication.
2. Registra una app web en Firebase. Coloca su configuración pública de cliente en `docs/publicacion.js`, en la variable `window.COLECTOR_FIREBASE`. Los tokens de administración y las contraseñas se mantienen fuera del repositorio.
3. Ejecuta `firebase deploy --only firestore --project ID_DEL_PROYECTO` desde esta carpeta para aplicar las reglas y los índices.
4. Crea cada usuario en Firebase Authentication. En la colección `members`, crea un documento por usuario con su UID como identificador. Asigna el campo de texto `role` con el valor `terrain` para capataz, `office` para oficina u `owner` para la cuenta del responsable que opera ambas vistas. Elimina el documento para retirar el acceso.
5. Publica GitHub Pages desde la rama `main` y carpeta `/docs`. Verifica desde dos sesiones que una marca de terreno aparezca en oficina y que el guardado se confirme antes de usar la aplicación en faena.

Las colecciones `field` y `requests` guardan estados separados para montaje y gestión. Cada escritura incorpora un evento inmutable en su subcolección `history`. Los usuarios se administran en Firebase y cada rol escribe solamente su parte del registro.
