import { registerAgentRoutes } from './agents.js';
import { requestJSON, registerResearchRoutes } from "./research.js";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const GROQ_API_KEY = process.env.GROQ_API_KEY;

app.use(cors());
app.use(express.json({ limit: "2mb" }));
registerAgentRoutes(app);


/* =========================================================
   UTILIDADES
========================================================= */

function limpiarTexto(value = "") {
  return String(value)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}


function obtenerAnio(item) {
  const opciones = [
    item?.published?.["date-parts"]?.[0]?.[0],
    item?.["published-online"]?.["date-parts"]?.[0]?.[0],
    item?.["published-print"]?.["date-parts"]?.[0]?.[0],
    item?.issued?.["date-parts"]?.[0]?.[0],
  ];

  return opciones.find(Number.isInteger) || null;
}


function obtenerAutores(item) {
  if (!Array.isArray(item.author)) {
    return [];
  }

  return item.author
    .map((autor) => {
      return `${autor.given || ""} ${autor.family || ""}`.trim();
    })
    .filter(Boolean);
}


function extraerJSON(texto) {
  if (!texto) {
    throw new Error("Groq no devolvió contenido.");
  }

  const limpio = String(texto)
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  const inicio = limpio.indexOf("{");
  const fin = limpio.lastIndexOf("}");

  if (inicio === -1 || fin === -1) {
    throw new Error("Groq no devolvió JSON válido.");
  }

  return JSON.parse(
    limpio.slice(inicio, fin + 1)
  );
}


/* =========================================================
   HEALTH
========================================================= */

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    groqConfigured: Boolean(GROQ_API_KEY),
    search: "Crossref",
    generation: "Groq",
  });
});


/* =========================================================
   BÚSQUEDA CON CROSSREF
========================================================= */

app.post("/api/search", async (req, res) => {
  try {
    const {
      topic,
      yearFrom,
      yearTo,
      publicationType = "journal",
      minCitations = 0,
      author = "",
      journal = "",
      keywords = "",
      limit = 20,
      sortBy = "relevance",
    } = req.body;


    if (!topic || topic.trim().length < 3) {
      return res.status(400).json({
        error: "Escribe un tema de investigación.",
      });
    }


    const desde = Number(yearFrom);
    const hasta = Number(yearTo);

    if (
      !Number.isInteger(desde) ||
      !Number.isInteger(hasta)
    ) {
      return res.status(400).json({
        error: "Los años no son válidos.",
      });
    }

    if (desde > hasta) {
      return res.status(400).json({
        error:
          "El año inicial no puede ser mayor al año final.",
      });
    }


    const cantidad = Math.min(
      Math.max(Number(limit) || 20, 5),
      50
    );


    const typeMap = {
      journal: "journal-article",
      review: "journal-article",
      conference: "proceedings-article",
      thesis: "dissertation",
      book: "book-chapter",
      preprint: "posted-content",
    };


    let busqueda = topic.trim();

    if (keywords.trim()) {
      busqueda += ` ${keywords.trim()}`;
    }


    const url = new URL(
      "https://api.crossref.org/works"
    );

    url.searchParams.set(
      "query.bibliographic",
      busqueda
    );

    url.searchParams.set(
      "rows",
      String(
        Math.min(
          Math.max(cantidad * 4, 40),
          200
        )
      )
    );


    const filtros = [
      `from-pub-date:${desde}-01-01`,
      `until-pub-date:${hasta}-12-31`,
    ];


    if (
      publicationType !== "all" &&
      typeMap[publicationType]
    ) {
      filtros.push(
        `type:${typeMap[publicationType]}`
      );
    }


    url.searchParams.set(
      "filter",
      filtros.join(",")
    );


    console.log("");
    console.log("BÚSQUEDA CROSSREF");
    console.log("Tema:", busqueda);
    console.log("URL:", url.toString());


    const crossrefData = await requestJSON(url, { headers: { "User-Agent": "AcademicResearchApp/1.1" } });

    let articles =
      (crossrefData?.message?.items || [])
        .map((item, index) => {
          const doi =
            limpiarTexto(item.DOI || "");

          return {
            id:
              doi ||
              `article-${index}`,

            titulo:
              limpiarTexto(
                item.title?.[0] || ""
              ),

            autores:
              obtenerAutores(item),

            anio:
              obtenerAnio(item),

            autoresAPA: (item.author || []).map(a => {
              const initials = (a.given || '').split(/[^\p{L}]+/u).filter(Boolean)
                .map(name => name[0].toUpperCase() + '.').join(' ');
              return a.family ? a.family + (initials ? ', ' + initials : '') : (a.name || '');
            }).filter(Boolean),

            revista:
              limpiarTexto(
                item["container-title"]?.[0] || ""
              ),

            volumen: limpiarTexto(item.volume || ''),
            numero: limpiarTexto(item.issue || ''),
            paginas: limpiarTexto(item.page || ''),
            numeroArticulo: limpiarTexto(item['article-number'] || ''),

            editorial:
              limpiarTexto(
                item.publisher || ""
              ),

            tipo:
              limpiarTexto(
                item.type || ""
              ),

            idioma:
              limpiarTexto(
                item.language || ""
              ),

            citas:
              Number(
                item["is-referenced-by-count"] || 0
              ),

            doi,

            url:
              doi
                ? `https://doi.org/${doi}`
                : limpiarTexto(
                    item.URL || ""
                  ),

            resumen:
              limpiarTexto(
                item.abstract || ""
              ),

            relevancia: null,

            fuente: "Crossref",
          };
        })
        .filter((article) => {
          return (
            article.titulo &&
            article.doi &&
            article.anio
          );
        });


    if (author.trim()) {
      const filtroAutor =
        author.trim().toLowerCase();

      articles = articles.filter(
        (article) =>
          article.autores.some((nombre) =>
            nombre
              .toLowerCase()
              .includes(filtroAutor)
          )
      );
    }


    if (journal.trim()) {
      const filtroRevista =
        journal.trim().toLowerCase();

      articles = articles.filter(
        (article) =>
          article.revista
            .toLowerCase()
            .includes(filtroRevista)
      );
    }


    articles = articles.filter(
      (article) =>
        article.citas >=
        Number(minCitations || 0)
    );


    if (sortBy === "newest") {
      articles.sort(
        (a, b) => b.anio - a.anio
      );
    }

    else if (sortBy === "oldest") {
      articles.sort(
        (a, b) => a.anio - b.anio
      );
    }

    else if (sortBy === "citations") {
      articles.sort(
        (a, b) => b.citas - a.citas
      );
    }


    articles = articles.slice(
      0,
      cantidad
    );


    console.log(
      "Artículos encontrados:",
      articles.length
    );


    res.json({
      topic,
      count: articles.length,
      articles,
      source: "Crossref",
    });
  }

  catch (error) {
    console.error(
      "SEARCH ERROR:",
      error
    );

    res.status(500).json({
      error:
        "No se pudo completar la búsqueda.",
      detail:
        error.message,
    });
  }
});


/* =========================================================
   GENERACIÓN CON GROQ
========================================================= */

const nombresSecciones = {
  paragraph: "Párrafo académico",
  summary: "Resumen",
  introduction: "Introducción",
  background: "Antecedentes",
  state: "Estado del arte",
  statistics: "Estadísticas",
  comparison: "Comparación de estudios",
  gaps: "Vacíos de investigación",
  methodology: "Metodología",
  pipeline: "Pipeline",
  conclusions: "Conclusiones",
  apa: "Referencias APA 7",
};


registerResearchRoutes(app, nombresSecciones);

/* =========================================================
   RAÍZ
========================================================= */

app.get("/", (req, res) => {
  res.send(
    "Academic Research API funcionando"
  );
});


/* =========================================================
   ARRANQUE
========================================================= */

app.listen(PORT, () => {
  console.log("");
  console.log(
    "====================================="
  );
  console.log(
    " ACADEMIC RESEARCH API"
  );
  console.log(
    "====================================="
  );
  console.log(
    `Servidor: http://localhost:${PORT}`
  );
  console.log(
    "Búsqueda: Crossref"
  );
  console.log(
    "Generación: Groq"
  );
  console.log("");
});
