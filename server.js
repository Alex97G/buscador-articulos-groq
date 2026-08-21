import express from "express";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const GROQ_API_KEY = process.env.GROQ_API_KEY || "";
const CROSSREF_MAILTO = process.env.CROSSREF_MAILTO || "";

app.use(express.json({ limit: "1mb" }));
app.use(express.static("public"));

const allowedTypes = new Set([
  "",
  "journal-article",
  "proceedings-article",
  "book-chapter",
  "dissertation",
  "posted-content"
]);

function cleanText(value = "") {
  return String(value)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getYear(item) {
  const candidates = [
    item?.published?.["date-parts"]?.[0]?.[0],
    item?.["published-online"]?.["date-parts"]?.[0]?.[0],
    item?.["published-print"]?.["date-parts"]?.[0]?.[0],
    item?.issued?.["date-parts"]?.[0]?.[0],
    item?.created?.["date-parts"]?.[0]?.[0],
  ];
  return candidates.find((x) => Number.isInteger(x)) ?? null;
}

function normalizeAuthors(authors = []) {
  return authors
    .map((a) => [a.given, a.family].filter(Boolean).join(" ").trim())
    .filter(Boolean);
}

function normalizeCrossrefItem(item, index) {
  const doi = cleanText(item.DOI || "");
  const title = cleanText(item.title?.[0] || "");
  const authors = normalizeAuthors(item.author);
  const journal = cleanText(item["container-title"]?.[0] || "");
  const year = getYear(item);

  return {
    id: `A${index}`,
    doi,
    doiUrl: doi ? `https://doi.org/${doi}` : "",
    title,
    authors,
    journal,
    publisher: cleanText(item.publisher || ""),
    year,
    type: cleanText(item.type || ""),
    citations: Number(item["is-referenced-by-count"] || 0),
    subjects: Array.isArray(item.subject) ? item.subject.map(cleanText).filter(Boolean) : [],
    abstract: cleanText(item.abstract || ""),
    crossrefUrl: cleanText(item.URL || "")
  };
}

function validateYear(value, fallback) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1800 || n > new Date().getFullYear() + 1) return fallback;
  return n;
}

function buildCrossrefUrl(params) {
  const {
    topic,
    yearFrom,
    yearTo,
    type,
    rows
  } = params;

  const url = new URL("https://api.crossref.org/works");
  url.searchParams.set("query.bibliographic", topic);
  url.searchParams.set("rows", String(Math.min(Math.max(rows * 3, 30), 100)));
  url.searchParams.set("select", [
    "DOI",
    "title",
    "author",
    "published",
    "published-online",
    "published-print",
    "issued",
    "created",
    "container-title",
    "publisher",
    "type",
    "is-referenced-by-count",
    "subject",
    "abstract",
    "URL"
  ].join(","));

  const filters = [];
  if (yearFrom) filters.push(`from-pub-date:${yearFrom}-01-01`);
  if (yearTo) filters.push(`until-pub-date:${yearTo}-12-31`);
  if (type) filters.push(`type:${type}`);
  if (filters.length) url.searchParams.set("filter", filters.join(","));
  if (CROSSREF_MAILTO) url.searchParams.set("mailto", CROSSREF_MAILTO);

  return url;
}

async function searchCrossref(params) {
  const url = buildCrossrefUrl(params);

  const response = await fetch(url, {
    headers: {
      "User-Agent": CROSSREF_MAILTO
        ? `BuscadorArticulosGroq/1.0 (mailto:${CROSSREF_MAILTO})`
        : "BuscadorArticulosGroq/1.0"
    }
  });

  if (!response.ok) {
    throw new Error(`Crossref respondió ${response.status}`);
  }

  const data = await response.json();
  const items = data?.message?.items ?? [];

  return items
    .map(normalizeCrossrefItem)
    // Regla de verificación: solo mostramos registros con DOI y título.
    .filter((x) => x.doi && x.title);
}

async function rankWithGroq(topic, articles) {
  if (!GROQ_API_KEY || articles.length === 0) {
    return { articles, usedGroq: false, warning: !GROQ_API_KEY ? "Groq no configurado; se conserva el orden de Crossref." : "" };
  }

const compact = articles
    .slice(0, 15)
    .map((a) => ({
        id: a.id,
        title: a.title,
        year: a.year,
        journal: a.journal,
        type: a.type,
        subjects: a.subjects.slice(0, 3),
        abstract: a.abstract.slice(0, 400)
    }));

  const schema = {
    name: "article_ranking",
    strict: true,
    schema: {
      type: "object",
      properties: {
        ranking: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              score: { type: "integer", minimum: 0, maximum: 100 },
              reason: { type: "string" }
            },
            required: ["id", "score", "reason"],
            additionalProperties: false
          }
        }
      },
      required: ["ranking"],
      additionalProperties: false
    }
  };

  const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${GROQ_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: "openai/gpt-oss-20b",
      reasoning_effort: "low",
      temperature: 0,
      max_completion_tokens: 2500,
      response_format: {
        type: "json_schema",
        json_schema: schema
      },
      messages: [
        {
          role: "system",
          content:
            "Eres un clasificador de relevancia académica. SOLO puedes puntuar los artículos que recibes. " +
            "No inventes artículos, DOI, títulos ni IDs. Evalúa la relación semántica con el tema del usuario. " +
            "Devuelve todos los IDs recibidos, exactamente una vez."
        },
        {
          role: "user",
          content: JSON.stringify({ topic, articles: compact })
        }
      ]
    })
  });

  if (!groqResponse.ok) {
    const detail = await groqResponse.text();
    throw new Error(`Groq respondió ${groqResponse.status}: ${detail.slice(0, 240)}`);
  }

  const payload = await groqResponse.json();
  const text = payload?.choices?.[0]?.message?.content;
  const parsed = JSON.parse(text);
  const scores = new Map(
    (parsed?.ranking ?? []).map((r) => [
      r.id,
      {
        score: Number(r.score ?? 0),
        reason: cleanText(r.reason || "")
      }
    ])
  );

  const ranked = articles
    .map((a) => ({
      ...a,
      aiScore: scores.get(a.id)?.score ?? null,
      aiReason: scores.get(a.id)?.reason ?? ""
    }))
    .sort((a, b) => (b.aiScore ?? -1) - (a.aiScore ?? -1));

  return { articles: ranked, usedGroq: true, warning: "" };
}

function sortArticles(articles, sort) {
  const copy = [...articles];

  if (sort === "citations") {
    copy.sort((a, b) => b.citations - a.citations);
  } else if (sort === "newest") {
    copy.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  } else if (sort === "oldest") {
    copy.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
  }

  return copy;
}

app.post("/api/search", async (req, res) => {
  try {
    const topic = cleanText(req.body?.topic || "");
    if (topic.length < 3) {
      return res.status(400).json({ error: "Escribe un tema de al menos 3 caracteres." });
    }

    const currentYear = new Date().getFullYear();
    const yearFrom = validateYear(req.body?.yearFrom, 2000);
    const yearTo = validateYear(req.body?.yearTo, currentYear);
    if (yearFrom > yearTo) {
      return res.status(400).json({ error: "El año inicial no puede ser mayor al año final." });
    }

    const type = allowedTypes.has(req.body?.type) ? req.body.type : "journal-article";
    const rows = Math.min(Math.max(Number(req.body?.rows) || 20, 5), 30);
    const minCitations = Math.min(Math.max(Number(req.body?.minCitations) || 0, 0), 1000000);
    const requireAuthors = Boolean(req.body?.requireAuthors);
    const useGroq = req.body?.useGroq !== false;
    const sort = ["relevance", "citations", "newest", "oldest"].includes(req.body?.sort)
      ? req.body.sort
      : "relevance";

    let articles = await searchCrossref({ topic, yearFrom, yearTo, type, rows });

    articles = articles.filter((a) => {
      if (a.citations < minCitations) return false;
      if (requireAuthors && a.authors.length === 0) return false;
      return true;
    });

    // Limitamos antes de Groq para mantener la petición pequeña y controlable.
    articles = articles.slice(0, 15);

    let usedGroq = false;
    let warning = "";

    if (useGroq && sort === "relevance") {
      try {
        const ranked = await rankWithGroq(topic, articles);
        articles = ranked.articles;
        usedGroq = ranked.usedGroq;
        warning = ranked.warning;
      } catch (error) {
        warning = `No se pudo usar Groq; se muestran resultados verificados de Crossref. ${error.message}`;
      }
    } else {
      articles = sortArticles(articles, sort);
    }

    articles = articles.slice(0, rows);

    res.json({
      query: {
        topic,
        yearFrom,
        yearTo,
        type: type || "todos",
        minCitations,
        sort
      },
      source: "Crossref",
      verification: "Solo registros con DOI y título recuperados desde Crossref.",
      usedGroq,
      warning,
      count: articles.length,
      articles
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "No se pudo completar la búsqueda.",
      detail: error.message
    });
  }
});

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    groqConfigured: Boolean(GROQ_API_KEY),
    source: "Crossref"
  });
});

app.listen(PORT, () => {
  console.log(`Servidor en http://localhost:${PORT}`);
});
