# Buscador académico mejorado

Se conserva la interfaz React/Vite, la búsqueda Crossref, la selección de artículos y las descargas DOCX/PDF/XLSX.

## Iniciar

En una terminal, desde server: `npm install` y `npm run dev`.
En otra terminal, desde client: `npm install` y `npm run dev`.
Abrir la dirección que indique Vite (normalmente http://localhost:5173).
Si ya estaban ejecutándose, reiniciar el servidor y actualizar el navegador.

En una instalación nueva, copiar server/.env.example a server/.env y completar GROQ_API_KEY. La clave existente de la instalación original no fue modificada. Nunca colocar la clave en client.

## Resúmenes

Cada artículo tiene estado pendiente, cargando, disponible, sin resumen o error y un botón de actualización/reintento. Se recupera el resumen original desde Crossref; Groq produce una síntesis en español únicamente cuando existe ese resumen. Si Groq falla, se conserva el original. Si Crossref no tiene resumen, se indica expresamente; no se simula la lectura del texto completo.

Las solicitudes externas tienen tiempo máximo y hasta tres intentos ante errores de red, 408/409/429/5xx. Se respeta Retry-After; esperas superiores a un minuto se devuelven al usuario para reintentar después. Los errores de autenticación no se reintentan automáticamente. Groq usa una cola, deduplica solicitudes simultáneas y conserva respuestas durante una hora en memoria (hasta 200). Una nueva búsqueda ignora las respuestas tardías de la anterior; una llamada ya enviada a Groq puede terminar y consumir cuota.

## Generación

Se incluyen hasta 50 artículos, en grupos de cinco para controlar el contexto, y las secciones se procesan por separado. Para más de cinco fuentes, el contenido identifica los grupos de fuentes; no se presenta como una síntesis global única. Se conserva el contenido completado si otra sección falla. Es posible seleccionar solo las opciones fallidas para reintentar. El contenido académico sigue requiriendo revisión de las fuentes originales.

## Comparación

La tabla aparece debajo del espacio de trabajo y se actualiza al recuperar resúmenes. Compara todos los resultados o solo los seleccionados. Detecta menciones mediante un vocabulario explícito de tecnologías y métodos, con variantes en español/inglés. Incluye autores, disponibilidad del resumen, fragmentos de evidencia, pares de artículos y términos compartidos. La descarga XLSX incluye hojas Artículos y Pares.

Se detectan menciones, no se certifica que un método haya sido utilizado: un artículo puede mencionarlo como antecedente o descartarlo. No detectar un término no prueba ausencia. Los resultados dependen de los títulos/resúmenes disponibles y del vocabulario de client/src/comparison.js. No se analiza el texto completo.

## Comprobaciones

- server: `npm test` (reintentos, autenticación, fallos de red, evidencia, 20 artículos y ausencia de resumen).
- client: `npm run lint` y `npm run build`.
- Prueba real realizada con Crossref y Groq: cinco resultados recuperados y una síntesis generada con éxito a partir de un resumen original.

El paquete excluye claves privadas, node_modules y dist. Instalar las dependencias en una copia nueva. Se mantienen las dependencias y archivos de bloqueo existentes.
