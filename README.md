# Mi Plato

Aplicación web para registrar comidas, calorías y macros. Está pensada para usarse en el celular, en español de Colombia. Los datos se guardan cifrados en el teléfono. No necesita una cuenta ni un servidor de pago.

## Qué hace

- Pide un PIN o una frase al empezar y cifra el registro, el perfil, el peso, las recetas y la clave de la foto. Por defecto mantiene la sesión abierta en ese dispositivo: al reabrir entras sin el PIN, y los datos siguen cifrados. El PIN no se guarda. Puedes apagarlo o elegir el tiempo de bloqueo en Ajustes. Bloquear ahora pide el PIN la próxima vez.
- En Hoy puedes pasar al día anterior o siguiente, volver a Hoy y abrir el historial. El historial lista cada día con kcal, proteína, carbohidratos y grasa.
- Busca alimentos de la base incluida y calcula kcal, proteína, carbohidratos y grasa según los gramos.
- Incluye recetas de referencia de platos colombianos, armadas con ingredientes USDA. Puedes cambiar ingredientes y gramos. No son un análisis de laboratorio del plato.
- Distingue crudo y cocido cuando la fuente lo trae por separado.
- Permite crear alimentos con los datos de una etiqueta, armarlos con ingredientes, sumar kcal a mano o, con tu clave de Gemini y tu permiso, pedir una estimación por 100 g. Esa estimación se marca como tal, se puede corregir y se guarda como alimento propio.
- La foto también puede leer una etiqueta nutricional. Tú revisas los números antes de guardar.
- Guarda favoritos y alimentos recientes para registrar más rápido.
- Permite armar recetas: se pesan los ingredientes, se anota el peso ya cocido y luego los gramos que se comieron.
- Estima una meta con Mifflin-St Jeor, muestra IMC y guarda el peso en el tiempo.
- Lleva el día por comidas, una meta diaria, el historial y la edición o borrado de registros.
- Abre la cámara del teléfono para la foto del plato y para el código de barras. Si no hay permiso, puedes usar la galería o escribir el código.
- Puede buscar productos en Open Food Facts. Esos datos son colaborativos.
- La foto del plato propone nombres de alimentos. Tú confirmas cada uno y escribes los gramos. Si pides una estimación de IA, se envía solo el nombre, nunca tu peso, tu perfil ni tu historial.
- Funciona sin internet después de la primera carga, salvo la foto, el código de barras y la búsqueda de productos.
- Exporta e importa una copia cifrada. La clave de la foto no va en la copia.
- En **Más → Apariencia** puedes elegir tema, modo claro u oscuro, acento, tipografía, tamaño del texto, el nombre del encabezado y si se reducen las animaciones. El tema inicial es **Cobalto**. También está **Magenta**. Puedes subir un fondo propio: la app lo reduce, lo vuelve a codificar como JPG y lo guarda en el teléfono, con un control para taparlo. Puedes elegir qué bloques se ven en Hoy. Todo entra en la copia de seguridad. Las letras y el arte van incluidos en la app y funcionan sin internet.
- El código de barras se lee con un lector incluido en la app, también en Safari del iPhone. No se descarga de un CDN.

## Privacidad

El aviso de privacidad aparece antes de usar la app. La foto solo se envía a Google después de un permiso explícito. En el nivel gratuito, Google indica que ese contenido puede usarse para mejorar sus productos. El peso, el perfil y el historial no se envían.

Si olvidas el PIN o la frase, los datos no se pueden recuperar.

La app pide al navegador que no borre el almacenamiento. En iPhone, Safari y la app agregada a la pantalla de inicio no comparten el mismo registro: usa siempre el mismo ícono.

## Fuentes de los números

La base incluida sale de USDA FoodData Central, de dominio público (CC0):

- SR Legacy, abril 2018
- Foundation Foods, octubre 2026
- FNDDS 2021-2023

Cita: U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.

La Tabla de Composición de Alimentos Colombianos del ICBF no está incluida, porque su reproducción requiere autorización del ICBF. No se inventan valores. Si un ingrediente no está en USDA, como la panela o las guascas, la app lo dice y puedes cargarlo desde la etiqueta.

## Publicar en GitHub Pages

La dirección prevista es:

https://espitiayesid05-svg.github.io/app-calorias/

1. Sube este proyecto al repositorio `app-calorias`, en la rama `main`. Incluye la carpeta `.github/workflows`.
2. En el repositorio, entra a **Settings → Pages**.
3. En **Build and deployment**, elige **GitHub Actions**.
4. En la pestaña **Actions**, ejecuta el flujo **Publicar en GitHub Pages**, o haz un push a `main`.
5. Cuando termine, abre https://espitiayesid05-svg.github.io/app-calorias/ en el celular. Usa la barra final.

La compilación, el manifiesto y el service worker usan rutas relativas, así que los archivos se buscan dentro de `/app-calorias/` y no en la raíz del dominio.

Para probarla en el computador:

```bash
npm install
npm test
npm run build
npm run preview
```

La cámara del navegador pide permiso y necesita https o localhost.

## Foto del plato

La foto, la lectura de etiqueta y la estimación usan la API de Google Gemini, modelo `gemini-3.5-flash-lite`, con una clave que cada persona crea en Google AI Studio. La clave se guarda cifrada solo en el teléfono y se envía en un encabezado, no en la dirección. Sin clave, el resto de la app sigue funcionando. Una estimación de IA no es un dato de laboratorio.

En Ajustes hay instrucciones para crear la clave, restringirla si Google lo permite y quedarse en el nivel gratuito. El cupo se ve en AI Studio.

## Copia de seguridad

En **Más → Ajustes** puedes exportar un archivo cifrado e importarlo en otro momento o en otro teléfono. Hay que escribir el PIN o la frase. La clave de la foto no se incluye en la copia.
