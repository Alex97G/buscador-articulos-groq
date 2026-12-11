import * as XLSX from "xlsx";

export function descargarExcel({
  articles = [],
  generated = [],
  topic = "",
}) {
  if (!articles.length) {
    alert("No hay artículos seleccionados para exportar.");
    return;
  }

  const libro = XLSX.utils.book_new();

  /* ==========================================
     HOJA 1: ARTÍCULOS
  ========================================== */

  const articulosExcel = articles.map(
    (article, index) => ({
      "#": index + 1,

      "Título":
        article.titulo || "",

      "Autores":
        Array.isArray(article.autores)
          ? article.autores.join(", ")
          : article.autores || "",

      "Año":
        article.anio || "",

      "Revista":
        article.revista || "",

      "DOI":
        article.doi || "",

      "URL":
        article.url || "",

      "Citas":
        article.citas ?? "",

      "Idioma":
        article.idioma || "",

      "Fuente":
        article.fuente || "Crossref",
    })
  );

  const hojaArticulos =
    XLSX.utils.json_to_sheet(
      articulosExcel
    );

  hojaArticulos["!cols"] = [
    { wch: 5 },
    { wch: 55 },
    { wch: 35 },
    { wch: 10 },
    { wch: 30 },
    { wch: 30 },
    { wch: 45 },
    { wch: 10 },
    { wch: 12 },
    { wch: 15 },
  ];

  XLSX.utils.book_append_sheet(
    libro,
    hojaArticulos,
    "Artículos"
  );


  /* ==========================================
     HOJA 2: ESTADÍSTICAS
  ========================================== */

  const publicacionesPorAnio = {};

  let totalCitas = 0;

  articles.forEach((article) => {
    const year =
      article.anio || "Sin año";

    publicacionesPorAnio[year] =
      (publicacionesPorAnio[year] || 0) + 1;

    totalCitas +=
      Number(article.citas || 0);
  });

  const estadisticas = [
    {
      Indicador:
        "Tema de investigación",

      Valor:
        topic,
    },

    {
      Indicador:
        "Artículos seleccionados",

      Valor:
        articles.length,
    },

    {
      Indicador:
        "Total de citas registradas",

      Valor:
        totalCitas,
    },

    {
      Indicador:
        "Promedio de citas",

      Valor:
        articles.length
          ? (
              totalCitas /
              articles.length
            ).toFixed(2)
          : 0,
    },
  ];

  Object.entries(
    publicacionesPorAnio
  )
    .sort(
      ([a], [b]) =>
        Number(a) - Number(b)
    )
    .forEach(
      ([year, count]) => {
        estadisticas.push({
          Indicador:
            `Publicaciones ${year}`,

          Valor:
            count,
        });
      }
    );

  const hojaEstadisticas =
    XLSX.utils.json_to_sheet(
      estadisticas
    );

  hojaEstadisticas["!cols"] = [
    { wch: 35 },
    { wch: 45 },
  ];

  XLSX.utils.book_append_sheet(
    libro,
    hojaEstadisticas,
    "Estadísticas"
  );


  /* ==========================================
     HOJA 3: CONTENIDO GENERADO
  ========================================== */

  if (generated.length > 0) {
    const contenido = generated.map(
      (section) => ({
        Sección:
          section.title || "",

        Contenido:
          section.content || "",
      })
    );

    const hojaContenido =
      XLSX.utils.json_to_sheet(
        contenido
      );

    hojaContenido["!cols"] = [
      { wch: 30 },
      { wch: 100 },
    ];

    XLSX.utils.book_append_sheet(
      libro,
      hojaContenido,
      "Contenido generado"
    );
  }


  /* ==========================================
     HOJA 4: REFERENCIAS
  ========================================== */

  const referencias = articles.map(
    (article, index) => ({
      "#":
        index + 1,

      Referencia:
        construirReferencia(
          article
        ),
    })
  );

  const hojaReferencias =
    XLSX.utils.json_to_sheet(
      referencias
    );

  hojaReferencias["!cols"] = [
    { wch: 5 },
    { wch: 120 },
  ];

  XLSX.utils.book_append_sheet(
    libro,
    hojaReferencias,
    "Referencias"
  );


  /* ==========================================
     DESCARGAR
  ========================================== */

  const fecha =
    new Date()
      .toISOString()
      .slice(0, 10);

  XLSX.writeFile(
    libro,
    `investigacion_${fecha}.xlsx`
  );
}


function construirReferencia(
  article
) {
  const autores =
    Array.isArray(article.autores)
      ? article.autores.join(", ")
      : article.autores || "";

  const year =
    article.anio
      ? `(${article.anio}).`
      : "";

  const titulo =
    article.titulo
      ? `${article.titulo}.`
      : "";

  const revista =
    article.revista
      ? `${article.revista}.`
      : "";

  const doi =
    article.doi
      ? `https://doi.org/${article.doi}`
      : article.url || "";

  return [
    autores,
    year,
    titulo,
    revista,
    doi,
  ]
    .filter(Boolean)
    .join(" ");
}