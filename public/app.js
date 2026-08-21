const currentYear = new Date().getFullYear();

const form = document.querySelector("#searchForm");
const topic = document.querySelector("#topic");
const yearFrom = document.querySelector("#yearFrom");
const yearTo = document.querySelector("#yearTo");
const type = document.querySelector("#type");
const minCitations = document.querySelector("#minCitations");
const rows = document.querySelector("#rows");
const sort = document.querySelector("#sort");
const requireAuthors = document.querySelector("#requireAuthors");
const useGroq = document.querySelector("#useGroq");
const searchButton = document.querySelector("#searchButton");
const results = document.querySelector("#results");
const resultsSection = document.querySelector("#resultsSection");
const resultsTitle = document.querySelector("#resultsTitle");
const message = document.querySelector("#message");
const apiStatus = document.querySelector("#apiStatus");
const template = document.querySelector("#articleTemplate");

yearFrom.value = Math.max(2000, currentYear - 10);
yearTo.value = currentYear;
yearFrom.max = currentYear + 1;
yearTo.max = currentYear + 1;

function showMessage(text, error = false) {
  message.textContent = text;
  message.classList.remove("hidden", "error");
  if (error) message.classList.add("error");
}

function hideMessage() {
  message.classList.add("hidden");
}

function typeLabel(value) {
  const labels = {
    "journal-article": "Revista",
    "proceedings-article": "Congreso",
    "book-chapter": "Capítulo",
    "dissertation": "Tesis",
    "posted-content": "Preprint / publicado"
  };
  return labels[value] || value || "Publicación";
}

function renderArticles(payload) {
  results.innerHTML = "";
  resultsSection.classList.remove("hidden");
  resultsTitle.textContent = `${payload.count} artículo${payload.count === 1 ? "" : "s"} encontrado${payload.count === 1 ? "" : "s"}`;

  if (payload.count === 0) {
    showMessage("No hubo resultados con esos filtros. Prueba ampliando el rango de años o quitando el mínimo de citas.");
    return;
  }

  payload.articles.forEach((article) => {
    const node = template.content.cloneNode(true);

    node.querySelector(".year").textContent = article.year ?? "Año s/d";
    node.querySelector(".type").textContent = typeLabel(article.type);
    node.querySelector(".citations").textContent = `${article.citations} cita${article.citations === 1 ? "" : "s"}`;

    const titleEl = node.querySelector(".title");
    titleEl.textContent = article.title;

    node.querySelector(".authors").textContent =
      article.authors.length > 0 ? article.authors.join(", ") : "Autores no informados";

    node.querySelector(".journal").textContent =
      [article.journal, article.publisher].filter(Boolean).join(" · ") || "Fuente no informada";

    node.querySelector(".doi").textContent = `DOI: ${article.doi}`;

    const link = node.querySelector(".doi-link");
    link.href = article.doiUrl;

    if (article.aiScore !== null && article.aiScore !== undefined) {
      const score = node.querySelector(".ai-score");
      score.textContent = `Relevancia IA ${article.aiScore}/100`;
      score.classList.remove("hidden");
    }

    if (article.aiReason) {
      const reason = node.querySelector(".ai-reason");
      reason.textContent = article.aiReason;
      reason.classList.remove("hidden");
    }

    results.appendChild(node);
  });

  if (payload.warning) {
    showMessage(payload.warning);
  } else {
    hideMessage();
  }
}

async function checkHealth() {
  try {
    const response = await fetch("/api/health");
    const data = await response.json();
    apiStatus.textContent = data.groqConfigured
      ? "✓ Crossref conectado · Groq configurado"
      : "✓ Crossref conectado · agrega GROQ_API_KEY";
    apiStatus.classList.add("ok");
  } catch {
    apiStatus.textContent = "Servidor no disponible";
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideMessage();
  resultsSection.classList.add("hidden");
  searchButton.disabled = true;
  searchButton.textContent = "Buscando…";

  const body = {
    topic: topic.value,
    yearFrom: Number(yearFrom.value),
    yearTo: Number(yearTo.value),
    type: type.value,
    minCitations: Number(minCitations.value),
    rows: Number(rows.value),
    sort: sort.value,
    requireAuthors: requireAuthors.checked,
    useGroq: useGroq.checked
  };

  try {
    const response = await fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.detail || payload.error || "Error en la búsqueda");
    }

    renderArticles(payload);
  } catch (error) {
    showMessage(error.message, true);
  } finally {
    searchButton.disabled = false;
    searchButton.textContent = "Buscar artículos";
  }
});

checkHealth();
