# Buscador académico con cuatro agentes

Proyecto existente de React/Vite y Node/Express, con Crossref y Groq.

## Iniciar

Primera terminal:
cd C:\Users\guamb\Desktop\academic-research-app\server
npm install
npm run dev

Segunda terminal:
cd C:\Users\guamb\Desktop\academic-research-app\client
npm install
npm run dev -- --port 5174

Abrir http://localhost:5174. La API escucha en 3000.
En una instalación nueva, copiar server/.env.example a server/.env y completar GROQ_API_KEY.
La clave debe permanecer en server. No se incluye en el paquete.

## Recorrido

1. Buscar artículos y seleccionar los que se van a analizar. Descargar el listado en XLSX, Word, TXT o PDF.
2. Pulsar Extraer información. Se procesan modelos, metodología, resultados, hipótesis y fórmulas sobre el resumen original. Cada campo aceptado requiere una cita textual verificable. Cuando no hay texto o falla la IA, la pantalla informa y conserva los demás artículos. Descargar el documento de extracción.
3. Escribir preguntas de investigación, una por línea, y pulsar Comparar y responder. Se muestra la tabla comparativa, las menciones compartidas y las respuestas por grupos de fuentes. Descargar Word, TXT o PDF. El Word contiene una tabla real.
4. Generar el informe final. Incluye resumen, extracción del agente 2, tabla y respuestas del agente 3, conclusiones, limitaciones y referencias.

El selector conserva la búsqueda y los resultados al cambiar de etapa durante la sesión.
Cambiar artículos seleccionados o su resumen invalida las etapas derivadas. Cambiar preguntas invalida comparación e informe.
Si una extracción falla, Reintentar artículos pendientes conserva las extracciones completadas.
Al recargar la página se inicia una nueva sesión.

## Alcance de las fuentes

Crossref entrega metadatos y, cuando existe, un resumen. El DOI abre la publicación.
La aplicación no descarga automáticamente el texto completo. Algunas hipótesis y fórmulas solo aparecen en el texto completo.
Las referencias se arman con autores, fecha, título, revista y DOI disponibles, siguiendo la estructura bibliográfica de APA 7. Revisar los metadatos antes de una entrega académica.
Las coincidencias indican menciones en los títulos y resúmenes disponibles.
La comparación procesa todas las extracciones en grupos de cinco y presenta las respuestas de cada grupo.
El PDF incorpora Noto Serif (licencia OFL incluida) y conserva caracteres científicos compatibles, sin reemplazarlos por signos de interrogación. Word usa Times New Roman de 12 puntos. Revisar símbolos especiales del documento final.

## Comprobaciones

server: npm test
client: npm run lint
client: npm run build

Se incorporaron pruebas de evidencia textual, ausencia de resumen, fallos de IA, lotes de comparación, referencias y validación del informe.

## Informe integrado ampliado · 27 de noviembre de 2026

El agente 4 conserva los artículos seleccionados, sus resúmenes originales (incluidos los recuperados por DOI), las síntesis y secciones adicionales generadas en la búsqueda, los cinco campos extraídos con evidencia, la tabla comparativa, coincidencias, comparaciones por grupo y todas las preguntas respondidas. Añade la síntesis final, conclusiones, limitaciones y referencias ordenadas alfabéticamente. No pide a la IA reescribir los entregables anteriores.

Word y PDF: letra serif de 12 puntos, doble interlineado, márgenes de 2,54 cm, primera línea de 1,27 cm, numeración de página y referencias con sangría francesa. La tabla comparativa usa páginas horizontales, encabezados repetidos y tamaño de 10 puntos para facilitar la lectura. Word conserva la tabla editable. TXT conserva contenido y columnas separadas por tabulación, pero no los estilos.

El cuerpo queda **justificado** de forma predeterminada por solicitud del usuario. APA 7 indica alineación a la izquierda; el selector del agente 4 permite elegirla. Referencias y citas en bloque permanecen alineadas a la izquierda. Las referencias utilizan volumen, número, páginas o número de artículo cuando Crossref los aporta; la revista y el volumen van en cursiva. No se inventan los metadatos ausentes.

Después de cambiar fuentes, sus resúmenes, las preguntas o las secciones adicionales, generar nuevamente el informe. Cambiar solo la alineación permite volver a descargar sin solicitar otra generación. Al recargar se pierde el estado de sesión: descargar antes los entregables que se necesiten conservar.

Verificación del exportador: `cd client` y `npm test`. Incluye conservación de contenido, metadatos bibliográficos, formato real del Word y paginación de celdas largas en PDF.

Referencias de formato: https://apastyle.apa.org/style-grammar-guidelines/paper-format/ y https://apastyle.apa.org/style-grammar-guidelines/tables-figures/tables .

## Preguntas de investigación sugeridas

En el agente 3, después de extraer los artículos, pulsa **Generar al menos 3 preguntas**. El sistema propone entre tres y cinco preguntas vinculadas a las fuentes. Conserva las preguntas escritas anteriormente, permite editarlas o añadir otras y vuelve a habilitar la comparación con la lista completa. Las preguntas y sus respuestas se incorporan al agente 4. Esta actualización se aplicó sin ejecutar pruebas adicionales, por solicitud del usuario.

## Extracción y esperas

El encabezado indica el tiempo transcurrido y el artículo que se procesa. **Detener proceso** cancela la petición del navegador y conserva las extracciones completadas. Cada consulta de IA tiene un límite de 90 segundos, incluida la espera en cola; el navegador limita la petición a dos minutos. Un fallo de conexión muestra un mensaje para revisar el servidor y reintentar los pendientes.
