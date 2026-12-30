# Mi Plato

Aplicación web para registrar comidas, calorías y macros. Está pensada para usarse en el celular, en español de Colombia. Los datos se guardan cifrados en el teléfono. No necesita una cuenta ni un servidor de pago.

## Qué hace

- Pide un PIN o una frase al empezar y cifra el registro, el perfil, el peso, las recetas y la clave de la foto.
- Busca alimentos de la base incluida y calcula kcal, proteína, carbohidratos y grasa según los gramos.
- Incluye recetas de referencia de platos colombianos, armadas con ingredientes USDA. Puedes cambiar ingredientes y gramos. No son un análisis de laboratorio del plato.
- Distingue crudo y cocido cuando la fuente lo trae por separado.
- Permite crear alimentos con los datos de una etiqueta.
- Permite armar recetas: se pesan los ingredientes, se anota el peso ya cocido y luego los gramos que se comieron.
- Estima una meta con Mifflin-St Jeor, muestra IMC y guarda el peso en el tiempo.
- Lleva el día por comidas, una meta diaria, el historial y la edición o borrado de registros.
- Abre la cámara del teléfono para la foto del plato y para el código de barras. Si no hay permiso, puedes usar la galería o escribir el código.
- Puede buscar productos en Open Food Facts. Esos datos son colaborativos.
- La foto del plato solo propone nombres de alimentos. Tú confirmas cada uno y escribes los gramos. La app no muestra calorías estimadas por la foto.
- Funciona sin internet después de la primera carga, salvo la foto, el código de barras y la búsqueda de productos.
- Exporta e importa una copia cifrada. La clave de la foto no va en la copia.
- En **Más → Apariencia** puedes elegir tema, modo claro u oscuro, acento, tipografía, tamaño del texto, el nombre del encabezado y si se reducen las animaciones. El aspecto inicial es urbano, con muro oscuro y letra de marcador en los títulos. Siguen disponibles los temas anteriores. Las letras y el arte van incluidos en la app y funcionan sin internet.

## Privacidad

El aviso de privacidad aparece antes de usar la app. La foto solo se envía a Google después de un permiso explícito. En el nivel gratuito, Google indica que ese contenido puede usarse para mejorar sus productos. El peso, el perfil y el historial no se envían.

Si olvidas el PIN o la frase, los datos no se pueden recuperar.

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

La foto usa la API de Google Gemini, modelo `gemini-3.5-flash-lite`, con una clave que cada persona crea en Google AI Studio. La clave se guarda cifrada solo en el teléfono y se envía en un encabezado, no en la dirección. Sin clave, el resto de la app sigue funcionando.

En Ajustes hay instrucciones para crear la clave, restringirla si Google lo permite y quedarse en el nivel gratuito. El cupo se ve en AI Studio.

## Copia de seguridad

En **Más → Ajustes** puedes exportar un archivo cifrado e importarlo en otro momento o en otro teléfono. Hay que escribir el PIN o la frase. La clave de la foto no se incluye en la copia.
