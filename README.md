# ScholarFind — Crossref + Groq

Prototipo de buscador académico que evita que el modelo invente publicaciones.

## Cómo funciona

1. El usuario escribe un tema y filtros.
2. El backend consulta la API pública de Crossref.
3. Solo conserva registros con título y DOI.
4. Opcionalmente envía esos resultados ya existentes a Groq.
5. Groq solo puntúa la relevancia semántica de los resultados recibidos.
6. El navegador muestra título, autores, año, revista, citas y enlace DOI.

## Requisitos

- Node.js 20 o superior
- Una API key de Groq para el ordenamiento semántico
- Internet para consultar Crossref y Groq

## Instalación

```bash
npm install
```

Copia `.env.example` como `.env`:

```env
GROQ_API_KEY=gsk_tu_clave_aqui
PORT=3000
CROSSREF_MAILTO=tu_correo@ejemplo.com
```

Luego:

```bash
npm start
```

Abre:

```text
http://localhost:3000
```

## Importante sobre la API key

No escribas `GROQ_API_KEY` en `public/app.js`, `index.html` ni ningún archivo que llegue al navegador.
La clave solo debe existir en el servidor, mediante `.env` o variables de entorno de tu hosting.

## Qué significa "artículo real" en este prototipo

El sistema no acepta títulos inventados por Groq. Los resultados vienen de Crossref y se muestran
solo si contienen un DOI registrado y un título. El DOI enlaza a `doi.org`.

Esto prioriza verificabilidad. Puede dejar fuera publicaciones reales que no tengan DOI.

## Filtros incluidos

- tema
- año inicial y final
- tipo de publicación
- mínimo de citas
- número de resultados
- solo resultados con autores
- orden por relevancia, citas, fecha reciente o antigua
- DOI obligatorio

## Mejora recomendada

Para una versión de tesis o producción, se puede integrar OpenAlex como segunda fuente para añadir:
idioma, acceso abierto, instituciones, conceptos temáticos y más métricas. Después se puede
deduplicar por DOI y verificar coincidencias entre fuentes.
