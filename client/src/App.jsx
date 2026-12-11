import ComparisonTable from "./ComparisonTable";
import {
  useEffect,
  useMemo,
  useState,
  useRef
} from "react";

import {
  Search,
  BookOpen,
  CheckSquare,
  Square,
  FileText,
  BarChart3,
  GitBranch,
  Download,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Loader2,
  Copy,
  FileSpreadsheet,
  FileDown,
  RefreshCw
} from "lucide-react";

import * as XLSX from "xlsx";

import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType
} from "docx";

import { jsPDF } from "jspdf";

import "./index.css";


/* =========================================================
   CONFIGURACIÓN
========================================================= */

const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3000";


/* =========================================================
   OPCIONES DE GENERACIÓN
========================================================= */

const generationOptions = [

  {
    id: "paragraph",
    label: "Párrafo académico",
    icon: FileText
  },

  {
    id: "summary",
    label: "Resumen",
    icon: BookOpen
  },

  {
    id: "introduction",
    label: "Introducción",
    icon: FileText
  },

  {
    id: "background",
    label: "Antecedentes",
    icon: BookOpen
  },

  {
    id: "state",
    label: "Estado del arte",
    icon: BookOpen
  },

  {
    id: "statistics",
    label: "Estadísticas",
    icon: BarChart3
  },

  {
    id: "comparison",
    label: "Comparación de estudios",
    icon: BarChart3
  },

  {
    id: "gaps",
    label: "Vacíos de investigación",
    icon: Search
  },

  {
    id: "methodology",
    label: "Metodología",
    icon: FileText
  },

  {
    id: "pipeline",
    label: "Pipeline",
    icon: GitBranch
  },

  {
    id: "conclusions",
    label: "Conclusiones",
    icon: FileText
  },

  {
    id: "apa",
    label: "Referencias APA 7",
    icon: BookOpen
  }

];


/* =========================================================
   COMPONENTE PRINCIPAL
========================================================= */

function App({ onSources, onResearch, agentMode = false }) {

  /* =======================================================
     ESTADO GENERAL
  ======================================================= */

  const [backendOnline, setBackendOnline] =
    useState(false);

  const [checkingBackend, setCheckingBackend] =
    useState(true);

  const [message, setMessage] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  const [generating, setGenerating] =
    useState(false);


  /* =======================================================
     BÚSQUEDA
  ======================================================= */

  const [topic, setTopic] =
    useState("");

  const [yearFrom, setYearFrom] =
    useState(2020);

  const [yearTo, setYearTo] =
    useState(2026);

  const [publicationType, setPublicationType] =
    useState("journal");

  const [language, setLanguage] =
    useState("all");

  const [openAccess, setOpenAccess] =
    useState("all");

  const [minCitations, setMinCitations] =
    useState(0);

  const [author, setAuthor] =
    useState("");

  const [journal, setJournal] =
    useState("");

  const [keywords, setKeywords] =
    useState("");

  const [limit, setLimit] =
    useState(20);

  const [sortBy, setSortBy] =
    useState("relevance");

  const [showFilters, setShowFilters] =
    useState(true);


  /* =======================================================
     RESULTADOS
  ======================================================= */

  const [articles, setArticles] =
    useState([]);

  const [summaryStates, setSummaryStates] = useState({});
  const searchVersion = useRef(0);
  const summaryBusy = useRef(new Set());
  const generationVersion = useRef(0);
  const generatedSourceKey = useRef('');
  const currentSourceKey = useRef('');

  async function loadSummary(article, version = searchVersion.current) {
    const key = `${version}:${article.id}`;
    if (summaryBusy.current.has(key)) return;
    summaryBusy.current.add(key);
    setSummaryStates(current => ({ ...current, [article.id]: { status: 'loading' } }));
    try {
      const response = await fetch(`${API_URL}/api/article-summary`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(240000), body: JSON.stringify({ article })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo cargar el resumen.');
      if (version !== searchVersion.current) return;
      setSummaryStates(current => ({ ...current, [article.id]: data }));
      setArticles(current => current.map(a => a.id === article.id ? { ...a, resumen: data.abstract || a.resumen, sintesis: data.summary || a.sintesis || '' } : a));
    } catch (error) {
      if (version === searchVersion.current) setSummaryStates(current => ({ ...current, [article.id]: { status: 'error', message: error.name === 'TimeoutError' ? 'La solicitud tardó demasiado. Puedes reintentar.' : error.message } }));
    } finally { summaryBusy.current.delete(key); }
  }

  async function loadAllSummaries(items, version) {
    for (const article of items) {
      if (version !== searchVersion.current) break;
      await loadSummary(article, version);
    }
  }

  const [selected, setSelected] =
    useState([]);


  /* =======================================================
     GENERACIÓN
  ======================================================= */

  const [selectedOptions, setSelectedOptions] =
    useState([
      "summary"
    ]);

  const [citationStyle, setCitationStyle] =
    useState("APA 7");

  const [length, setLength] =
    useState("Media");

  const [generated, setGenerated] =
    useState([]);


  /* =======================================================
     ARTÍCULOS SELECCIONADOS
  ======================================================= */

  const selectedArticleData =
    useMemo(
      () =>
        articles.filter(
          article =>
            selected.includes(
              article.id
            )
        ),
      [
        articles,
        selected
      ]
    );


  const selectedSourceKey = JSON.stringify(selectedArticleData.map(a => [a.id, a.resumen, a.sintesis]));
  useEffect(() => {
    currentSourceKey.current = selectedSourceKey;
    generationVersion.current++;
    onSources?.(selectedArticleData);
  }, [onSources, selectedArticleData, selectedSourceKey]);
  useEffect(() => {
    onResearch?.({ topic, sections: generatedSourceKey.current === selectedSourceKey ? generated : [] });
  }, [onResearch, topic, generated, selectedSourceKey]);

  /* =======================================================
     COMPROBAR BACKEND
  ======================================================= */

  async function checkBackend() {

    setCheckingBackend(true);

    try {

      const response =
        await fetch(
          `${API_URL}/api/health`
        );


      if (!response.ok) {
        throw new Error(
          "Backend no disponible"
        );
      }


      const data =
        await response.json();


      setBackendOnline(
        Boolean(data.ok)
      );

    }

    catch {

      setBackendOnline(false);

    }

    finally {

      setCheckingBackend(false);

    }

  }


  useEffect(
    () => {

      checkBackend();

    },
    []
  );


  /* =======================================================
     BUSCAR ARTÍCULOS
  ======================================================= */

  async function searchArticles() {
    if (loading || generating) return;
    const version = ++searchVersion.current;
    generationVersion.current++;
    setSummaryStates({});

    if (
      !topic ||
      topic.trim().length < 3
    ) {

      setMessage(
        "Escribe un tema de investigación."
      );

      return;

    }


    setLoading(true);

    setMessage("");

    setGenerated([]);

    setSelected([]);


    try {

      const response =
        await fetch(
          `${API_URL}/api/search`,
          {
            signal: AbortSignal.timeout(150000),

            method:
              "POST",

            headers: {

              "Content-Type":
                "application/json"

            },

            body:
              JSON.stringify({

                topic:
                  topic.trim(),

                yearFrom:
                  Number(yearFrom),

                yearTo:
                  Number(yearTo),

                publicationType,

                language,

                openAccess,

                minCitations:
                  Number(
                    minCitations
                  ),

                author:
                  author.trim(),

                journal:
                  journal.trim(),

                keywords:
                  keywords.trim(),

                limit:
                  Number(limit),

                sortBy

              })

          }
        );


      const data =
        await response.json();


      if (!response.ok) {

        throw new Error(
          data.error ||
          "No se pudo realizar la búsqueda."
        );

      }


      if (version !== searchVersion.current) return;
      if (!agentMode) loadAllSummaries(data.articles || [], version);
      setArticles(
        Array.isArray(
          data.articles
        )
          ? data.articles
          : []
      );


      if (
        !data.articles ||
        data.articles.length === 0
      ) {

        setMessage(
          "No se encontraron artículos con esos filtros."
        );

      }

      else {

        setMessage(
          `${data.articles.length} artículos encontrados en Crossref.`
        );

      }

    }

    catch (error) {

      console.error(error);

      setArticles([]);

      setMessage(
        error.message ||
        "Error al buscar artículos."
      );

    }

    finally {

      setLoading(false);

    }

  }


  /* =======================================================
     ENTER PARA BUSCAR
  ======================================================= */

  function handleSearchKeyDown(event) {

    if (
      event.key === "Enter"
    ) {

      searchArticles();

    }

  }


  /* =======================================================
     SELECCIONAR ARTÍCULO
  ======================================================= */

  function toggleArticle(id) {

    setSelected(
      current => {

        if (
          current.includes(id)
        ) {

          return current.filter(
            item =>
              item !== id
          );

        }


        return [
          ...current,
          id
        ];

      }
    );

  }


  /* =======================================================
     SELECCIONAR TODOS
  ======================================================= */

  function toggleSelectAll() {

    if (
      selected.length ===
      articles.length
    ) {

      setSelected([]);

    }

    else {

      setSelected(
        articles.map(
          article =>
            article.id
        )
      );

    }

  }


  /* =======================================================
     OPCIONES DE GENERACIÓN
  ======================================================= */

  function toggleGenerationOption(id) {

    setSelectedOptions(
      current => {

        if (
          current.includes(id)
        ) {

          return current.filter(
            option =>
              option !== id
          );

        }


        return [
          ...current,
          id
        ];

      }
    );

  }


  /* =======================================================
     LIMPIAR FILTROS
  ======================================================= */

  function clearFilters() {

    setYearFrom(2020);

    setYearTo(2026);

    setPublicationType(
      "journal"
    );

    setLanguage("all");

    setOpenAccess("all");

    setMinCitations(0);

    setAuthor("");

    setJournal("");

    setKeywords("");

    setLimit(20);

    setSortBy(
      "relevance"
    );

    setMessage(
      "Filtros restablecidos."
    );

  }


  /* =======================================================
     GENERAR CON GROQ
  ======================================================= */

  async function generateContent() {
    const version = ++generationVersion.current;
    if (generatedSourceKey.current !== selectedSourceKey) setGenerated([]);
    generatedSourceKey.current = selectedSourceKey;

    if (
      selectedArticleData.length === 0
    ) {

      setMessage(
        "Selecciona al menos un artículo."
      );

      return;

    }


    if (
      selectedOptions.length === 0
    ) {

      setMessage(
        "Selecciona al menos una opción de generación."
      );

      return;

    }


    setGenerating(true);

    setMessage("");


    try {

      const failures = [];
      for (const option of selectedOptions) {
        const response = await fetch(`${API_URL}/api/generate`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(1800000),
          body: JSON.stringify({ topic, articles: selectedArticleData, options: [option], citationStyle, length })
        });
        const data = await response.json();
        if (version !== generationVersion.current || currentSourceKey.current !== generatedSourceKey.current) return;
        if (Array.isArray(data.sections) && data.sections.length) {
          setGenerated(current => [...current.filter(s => s.id !== option), ...data.sections]);
        }
        if (!response.ok || data.errors?.length) failures.push(`${option}: ${data.error || data.errors?.map(e => e.error).join('; ')}`);
      }
      setMessage(failures.length ? `Se conservaron las secciones completadas. Reintenta las opciones fallidas: ${failures.join(' · ')}` : 'Contenido generado correctamente.');

    }

    catch (error) {

      console.error(error);

      setMessage(
        error.message ||
        "Error al generar contenido."
      );

    }

    finally {

      setGenerating(false);

    }

  }


  /* =======================================================
     COPIAR
  ======================================================= */

  async function copySection(
    content
  ) {

    try {

      await navigator
        .clipboard
        .writeText(
          content
        );


      setMessage(
        "Contenido copiado."
      );

    }

    catch {

      setMessage(
        "No se pudo copiar el contenido."
      );

    }

  }


  /* =======================================================
     DESCARGAR EXCEL
  ======================================================= */

  function downloadExcel() {

    if (
      selectedArticleData.length === 0
    ) {

      setMessage(
        "Selecciona al menos un artículo para exportar."
      );

      return;

    }


    const articulosExcel =
      selectedArticleData.map(
        (
          article,
          index
        ) => ({

          N:
            index + 1,

          Titulo:
            article.titulo ||
            "",

          Autores:
            Array.isArray(
              article.autores
            )
              ?
              article.autores.join(
                "; "
              )
              :
              article.autores ||
              "",

          Año:
            article.anio ||
            "",

          Revista:
            article.revista ||
            "",

          Editorial:
            article.editorial ||
            "",

          Tipo:
            article.tipo ||
            "",

          Idioma:
            article.idioma ||
            "",

          Citas:
            article.citas ??
            0,

          DOI:
            article.doi ||
            "",

          URL:
            article.url ||
            ""

        })
      );


    const hojaArticulos =
      XLSX.utils.json_to_sheet(
        articulosExcel
      );


    hojaArticulos["!cols"] = [

      { wch: 5 },

      { wch: 55 },

      { wch: 40 },

      { wch: 10 },

      { wch: 35 },

      { wch: 30 },

      { wch: 20 },

      { wch: 12 },

      { wch: 10 },

      { wch: 30 },

      { wch: 50 }

    ];


    const cantidadPorAnio = {};


    selectedArticleData.forEach(
      article => {

        const year =
          article.anio ||
          "Sin año";


        cantidadPorAnio[
          year
        ] =
          (
            cantidadPorAnio[
              year
            ] ||
            0
          ) + 1;

      }
    );


    const totalCitas =
      selectedArticleData.reduce(
        (
          total,
          article
        ) =>
          total +
          Number(
            article.citas ||
            0
          ),
        0
      );


    const promedioCitas =
      selectedArticleData.length

        ?

        (
          totalCitas /
          selectedArticleData.length
        ).toFixed(2)

        :

        0;


    const estadisticas = [

      {

        Indicador:
          "Artículos seleccionados",

        Valor:
          selectedArticleData.length

      },

      {

        Indicador:
          "Total de citas registradas",

        Valor:
          totalCitas

      },

      {

        Indicador:
          "Promedio de citas",

        Valor:
          promedioCitas

      },

      {

        Indicador:
          "Tema de búsqueda",

        Valor:
          topic

      },

      {

        Indicador:
          "Rango de años",

        Valor:
          `${yearFrom} - ${yearTo}`

      }

    ];


    const hojaEstadisticas =
      XLSX.utils.json_to_sheet(
        estadisticas
      );


    hojaEstadisticas[
      "!cols"
    ] = [

      { wch: 32 },

      { wch: 55 }

    ];


    const publicacionesPorAnio =
      Object.entries(
        cantidadPorAnio
      )
        .map(
          ([
            anio,
            cantidad
          ]) => ({

            Año:
              anio,

            Publicaciones:
              cantidad

          })
        );


    const hojaAnios =
      XLSX.utils.json_to_sheet(
        publicacionesPorAnio
      );


    const contenidoGenerado =
      generated.length

        ?

        generated.map(
          section => ({

            Seccion:
              section.title,

            Contenido:
              section.content

          })
        )

        :

        [

          {

            Seccion:
              "Sin contenido generado",

            Contenido:
              "No se generó contenido con Groq."

          }

        ];


    const hojaContenido =
      XLSX.utils.json_to_sheet(
        contenidoGenerado
      );


    hojaContenido[
      "!cols"
    ] = [

      { wch: 30 },

      { wch: 100 }

    ];


    const referencias =
      selectedArticleData.map(
        (
          article,
          index
        ) => ({

          N:
            index + 1,

          Titulo:
            article.titulo,

          Autores:
            Array.isArray(
              article.autores
            )
              ?
              article.autores.join(
                "; "
              )
              :
              "",

          Año:
            article.anio,

          Revista:
            article.revista,

          DOI:
            article.doi,

          URL:
            article.url

        })
      );


    const hojaReferencias =
      XLSX.utils.json_to_sheet(
        referencias
      );


    const workbook =
      XLSX.utils.book_new();


    XLSX.utils.book_append_sheet(
      workbook,
      hojaArticulos,
      "Artículos"
    );


    XLSX.utils.book_append_sheet(
      workbook,
      hojaEstadisticas,
      "Estadísticas"
    );


    XLSX.utils.book_append_sheet(
      workbook,
      hojaAnios,
      "Por año"
    );


    XLSX.utils.book_append_sheet(
      workbook,
      hojaContenido,
      "Contenido generado"
    );


    XLSX.utils.book_append_sheet(
      workbook,
      hojaReferencias,
      "Referencias"
    );


    const fecha =
      new Date()
        .toISOString()
        .slice(
          0,
          10
        );


    XLSX.writeFile(
      workbook,
      `revision_bibliografica_${fecha}.xlsx`
    );

  }


  /* =======================================================
     DESCARGAR WORD
  ======================================================= */

  async function downloadWord() {

    if (
      generated.length === 0
    ) {

      setMessage(
        "Primero genera contenido para descargar Word."
      );

      return;

    }


    const contenido = [];


    contenido.push(

      new Paragraph({

        alignment:
          AlignmentType.CENTER,

        spacing: {
          after:
            300
        },

        children: [

          new TextRun({

            text:
              "REVISIÓN BIBLIOGRÁFICA",

            bold:
              true,

            size:
              32,

            font:
              "Times New Roman"

          })

        ]

      })

    );


    contenido.push(

      new Paragraph({

        alignment:
          AlignmentType.CENTER,

        spacing: {
          after:
            500
        },

        children: [

          new TextRun({

            text:
              topic ||
              "Investigación académica",

            italics:
              true,

            size:
              24,

            font:
              "Times New Roman"

          })

        ]

      })

    );


    generated.forEach(
      section => {

        contenido.push(

          new Paragraph({

            heading:
              HeadingLevel.HEADING_1,

            spacing: {

              before:
                300,

              after:
                160

            },

            children: [

              new TextRun({

                text:
                  section.title,

                bold:
                  true,

                size:
                  26,

                font:
                  "Times New Roman"

              })

            ]

          })

        );


        const parrafos =
          String(
            section.content ||
            ""
          )
            .split(
              /\n+/
            )
            .filter(
              Boolean
            );


        parrafos.forEach(
          texto => {

            contenido.push(

              new Paragraph({

                alignment:
                  AlignmentType.JUSTIFIED,

                spacing: {

                  line:
                    360,

                  after:
                    160

                },

                indent: {

                  firstLine:
                    720

                },

                children: [

                  new TextRun({

                    text:
                      texto,

                    size:
                      24,

                    font:
                      "Times New Roman"

                  })

                ]

              })

            );

          }
        );

      }
    );


    contenido.push(

      new Paragraph({

        heading:
          HeadingLevel.HEADING_1,

        spacing: {

          before:
            400,

          after:
            200

        },

        children: [

          new TextRun({

            text:
              "Fuentes seleccionadas",

            bold:
              true,

            size:
              26,

            font:
              "Times New Roman"

          })

        ]

      })

    );


    selectedArticleData.forEach(
      (
        article,
        index
      ) => {

        const autores =
          Array.isArray(
            article.autores
          )
            ?
            article.autores.join(
              ", "
            )
            :
            article.autores ||
            "";


        const referencia =
          `${index + 1}. ` +
          `${autores} ` +
          `(${article.anio || "s.f."}). ` +
          `${article.titulo}. ` +
          `${article.revista || ""}. ` +
          `${
            article.doi
              ?
              `https://doi.org/${article.doi}`
              :
              article.url ||
              ""
          }`;


        contenido.push(

          new Paragraph({

            spacing: {
              after:
                140
            },

            children: [

              new TextRun({

                text:
                  referencia,

                size:
                  22,

                font:
                  "Times New Roman"

              })

            ]

          })

        );

      }
    );


    const documento =
      new Document({

        sections: [

          {

            properties: {

              page: {

                margin: {

                  top:
                    1440,

                  right:
                    1440,

                  bottom:
                    1440,

                  left:
                    1440

                }

              }

            },

            children:
              contenido

          }

        ]

      });


    const blob =
      await Packer.toBlob(
        documento
      );


    const url =
      URL.createObjectURL(
        blob
      );


    const enlace =
      document.createElement(
        "a"
      );


    enlace.href =
      url;


    const fecha =
      new Date()
        .toISOString()
        .slice(
          0,
          10
        );


    enlace.download =
      `revision_bibliografica_${fecha}.docx`;


    document.body.appendChild(
      enlace
    );


    enlace.click();

    enlace.remove();


    URL.revokeObjectURL(
      url
    );

  }


  /* =======================================================
     DESCARGAR PDF
  ======================================================= */

  function downloadPDF() {

    if (
      generated.length === 0
    ) {

      setMessage(
        "Primero genera contenido para descargar PDF."
      );

      return;

    }


    const pdf =
      new jsPDF({

        orientation:
          "portrait",

        unit:
          "mm",

        format:
          "a4"

      });


    const anchoPagina =
      pdf.internal
        .pageSize
        .getWidth();


    const altoPagina =
      pdf.internal
        .pageSize
        .getHeight();


    const margenIzquierdo =
      20;

    const margenDerecho =
      20;

    const margenSuperior =
      20;

    const margenInferior =
      20;


    const anchoTexto =
      anchoPagina -
      margenIzquierdo -
      margenDerecho;


    let y =
      margenSuperior;


    function nuevaPagina(
      espacio = 10
    ) {

      if (
        y + espacio >
        altoPagina -
        margenInferior
      ) {

        pdf.addPage();

        y =
          margenSuperior;

      }

    }


    function escribirTitulo(
      texto,
      size = 15
    ) {

      nuevaPagina(
        15
      );


      pdf.setFont(
        "times",
        "bold"
      );


      pdf.setFontSize(
        size
      );


      const lineas =
        pdf.splitTextToSize(
          texto,
          anchoTexto
        );


      pdf.text(
        lineas,
        margenIzquierdo,
        y
      );


      y +=
        lineas.length *
        7 +
        3;

    }


    function escribirParrafo(
      texto
    ) {

      pdf.setFont(
        "times",
        "normal"
      );


      pdf.setFontSize(
        11
      );


      const lineas =
        pdf.splitTextToSize(
          texto,
          anchoTexto
        );


      lineas.forEach(
        linea => {

          nuevaPagina(
            7
          );


          pdf.text(
            linea,
            margenIzquierdo,
            y
          );


          y +=
            6.2;

        }
      );


      y +=
        2;

    }


    pdf.setFont(
      "times",
      "bold"
    );


    pdf.setFontSize(
      18
    );


    pdf.text(
      "REVISIÓN BIBLIOGRÁFICA",
      anchoPagina / 2,
      y,
      {
        align:
          "center"
      }
    );


    y +=
      11;


    pdf.setFont(
      "times",
      "italic"
    );


    pdf.setFontSize(
      13
    );


    const temaLineas =
      pdf.splitTextToSize(
        topic ||
        "Investigación académica",
        anchoTexto
      );


    pdf.text(
      temaLineas,
      anchoPagina / 2,
      y,
      {
        align:
          "center"
      }
    );


    y +=
      temaLineas.length *
      6 +
      10;


    generated.forEach(
      section => {

        escribirTitulo(
          section.title,
          15
        );


        const parrafos =
          String(
            section.content ||
            ""
          )
            .split(
              /\n+/
            )
            .filter(
              Boolean
            );


        parrafos.forEach(
          texto =>
            escribirParrafo(
              texto
            )
        );


        y +=
          3;

      }
    );


    escribirTitulo(
      "Fuentes seleccionadas",
      15
    );


    selectedArticleData.forEach(
      (
        article,
        index
      ) => {

        const autores =
          Array.isArray(
            article.autores
          )
            ?
            article.autores.join(
              ", "
            )
            :
            article.autores ||
            "";


        const referencia =
          `${index + 1}. ` +
          `${autores} ` +
          `(${article.anio || "s.f."}). ` +
          `${article.titulo}. ` +
          `${article.revista || ""}. ` +
          `${
            article.doi
              ?
              `https://doi.org/${article.doi}`
              :
              article.url ||
              ""
          }`;


        escribirParrafo(
          referencia
        );

      }
    );


    const paginas =
      pdf.getNumberOfPages();


    for (
      let pagina = 1;
      pagina <= paginas;
      pagina++
    ) {

      pdf.setPage(
        pagina
      );


      pdf.setFont(
        "times",
        "normal"
      );


      pdf.setFontSize(
        9
      );


      pdf.text(
        String(pagina),
        anchoPagina / 2,
        altoPagina - 10,
        {
          align:
            "center"
        }
      );

    }


    const fecha =
      new Date()
        .toISOString()
        .slice(
          0,
          10
        );


    pdf.save(
      `revision_bibliografica_${fecha}.pdf`
    );

  }


  /* =======================================================
     UI
  ======================================================= */

  return (

    <>

      {/* ===================================================
          CABECERA
      =================================================== */}

      <header className="header">

        <div className="brand">

          <div className="brandIcon">
            AR
          </div>

          <div>

            <strong>
              Academic Research
            </strong>

            <span>
              Herramienta de investigación académica
            </span>

          </div>

        </div>


        <div
          className={
            `status ${
              backendOnline
                ?
                "online"
                :
                "offline"
            }`
          }
        >

          <span />

          {checkingBackend

            ?

            "Comprobando servidor..."

            :

            backendOnline

              ?

              "Servidor conectado"

              :

              "Servidor desconectado"

          }

        </div>

      </header>


      <main className="container">


        {/* =================================================
            HERO
        ================================================= */}

        <section className="hero">

          <span className="eyebrow">

            BÚSQUEDA Y ANÁLISIS CIENTÍFICO

          </span>


          <h1>

            Busca, selecciona y analiza literatura académica.

          </h1>


          <p>

            Localiza publicaciones científicas reales,
            selecciona las fuentes relevantes y genera
            contenido académico basado exclusivamente en
            los artículos elegidos.

          </p>

        </section>


        {/* =================================================
            BUSCADOR
        ================================================= */}

        <section className="searchArea">

          <div className="mainSearchRow">

            <div className="topicInput">

              <Search
                size={18}
              />

              <input

                value={
                  topic
                }

                onChange={
                  event =>
                    setTopic(
                      event.target.value
                    )
                }

                onKeyDown={
                  handleSearchKeyDown
                }

                placeholder=
                  "Ej. Sentinel-2 NDVI cobertura vegetal"

              />

            </div>


            <button
              className="searchButton"
              onClick={
                searchArticles
              }
              disabled={
                loading
              }
            >

              {loading

                ?

                <Loader2
                  size={16}
                  className="spin"
                />

                :

                <Search
                  size={16}
                />

              }

              {loading
                ?
                "Buscando..."
                :
                "Buscar"
              }

            </button>

          </div>


          <div className="filterToolbar">

            <button
              className="filterToggle"
              onClick={
                () =>
                  setShowFilters(
                    !showFilters
                  )
              }
            >

              <SlidersHorizontal
                size={15}
              />

              Filtros avanzados

              {showFilters

                ?

                <ChevronUp
                  size={14}
                />

                :

                <ChevronDown
                  size={14}
                />

              }

            </button>


            <button
              className="clearFilters"
              onClick={
                clearFilters
              }
            >

              <RefreshCw
                size={13}
                             />

                Restablecer

              </button>

            </div>


            {showFilters && (

              <div className="advancedFilters">

                <FilterField
                  label="Año desde"
                >
                  <input
                    type="number"
                    min="1900"
                    max="2100"
                    value={yearFrom}
                    onChange={
                      event =>
                        setYearFrom(
                          event.target.value
                        )
                    }
                  />
                </FilterField>


                <FilterField
                  label="Año hasta"
                >
                  <input
                    type="number"
                    min="1900"
                    max="2100"
                    value={yearTo}
                    onChange={
                      event =>
                        setYearTo(
                          event.target.value
                        )
                    }
                  />
                </FilterField>


                <FilterField
                  label="Tipo de publicación"
                >
                  <select
                    value={publicationType}
                    onChange={
                      event =>
                        setPublicationType(
                          event.target.value
                        )
                    }
                  >

                    <option value="all">
                      Todos
                    </option>

                    <option value="journal">
                      Artículo científico
                    </option>

                    <option value="review">
                      Revisión
                    </option>

                    <option value="conference">
                      Congreso
                    </option>

                    <option value="thesis">
                      Tesis
                    </option>

                    <option value="book">
                      Libro / capítulo
                    </option>

                    <option value="preprint">
                      Preprint
                    </option>

                  </select>
                </FilterField>


                <FilterField
                  label="Idioma"
                >
                  <select
                    value={language}
                    onChange={
                      event =>
                        setLanguage(
                          event.target.value
                        )
                    }
                  >

                    <option value="all">
                      Todos
                    </option>

                    <option value="es">
                      Español
                    </option>

                    <option value="en">
                      Inglés
                    </option>

                    <option value="pt">
                      Portugués
                    </option>

                    <option value="fr">
                      Francés
                    </option>

                  </select>
                </FilterField>


                <FilterField
                  label="Acceso"
                >
                  <select
                    value={openAccess}
                    onChange={
                      event =>
                        setOpenAccess(
                          event.target.value
                        )
                    }
                  >

                    <option value="all">
                      Todos
                    </option>

                    <option value="open">
                      Acceso abierto
                    </option>

                    <option value="closed">
                      Acceso restringido
                    </option>

                  </select>
                </FilterField>


                <FilterField
                  label="Citas mínimas"
                >
                  <input
                    type="number"
                    min="0"
                    value={minCitations}
                    onChange={
                      event =>
                        setMinCitations(
                          event.target.value
                        )
                    }
                  />
                </FilterField>


                <FilterField
                  label="Autor"
                >
                  <input
                    type="text"
                    value={author}
                    onChange={
                      event =>
                        setAuthor(
                          event.target.value
                        )
                    }
                    placeholder="Ej. García"
                  />
                </FilterField>


                <FilterField
                  label="Revista / fuente"
                >
                  <input
                    type="text"
                    value={journal}
                    onChange={
                      event =>
                        setJournal(
                          event.target.value
                        )
                    }
                    placeholder="Ej. Remote Sensing"
                  />
                </FilterField>


                <FilterField
                  label="Palabras clave"
                >
                  <input
                    type="text"
                    value={keywords}
                    onChange={
                      event =>
                        setKeywords(
                          event.target.value
                        )
                    }
                    placeholder="Ej. NDVI, Sentinel-2"
                  />
                </FilterField>


                <FilterField
                  label="Resultados"
                >
                  <select
                    value={limit}
                    onChange={
                      event =>
                        setLimit(
                          Number(
                            event.target.value
                          )
                        )
                    }
                  >

                    <option value={10}>
                      10
                    </option>

                    <option value={20}>
                      20
                    </option>

                    <option value={30}>
                      30
                    </option>

                    <option value={50}>
                      50
                    </option>

                  </select>
                </FilterField>


                <FilterField
                  label="Ordenar por"
                >
                  <select
                    value={sortBy}
                    onChange={
                      event =>
                        setSortBy(
                          event.target.value
                        )
                    }
                  >

                    <option value="relevance">
                      Relevancia
                    </option>

                    <option value="newest">
                      Más recientes
                    </option>

                    <option value="oldest">
                      Más antiguos
                    </option>

                    <option value="citations">
                      Más citados
                    </option>

                  </select>
                </FilterField>

              </div>

            )}

          </section>


          {/* =================================================
              MENSAJES
          ================================================= */}

          {message && (

            <div className="message">

              {message}

            </div>

          )}


          {/* =================================================
              ESPACIO DE TRABAJO
          ================================================= */}

          <section className="workspace">


            {/* ===============================================
                RESULTADOS
            =============================================== */}

            <div>

              <div className="sectionHeader">

                <div>

                  <span>
                    RESULTADOS
                  </span>

                  <h2>
                    Publicaciones encontradas
                  </h2>

                </div>


                {articles.length > 0 && (

                  <button
                    className="selectAll"
                    onClick={
                      toggleSelectAll
                    }
                  >

                    {selected.length ===
                    articles.length

                      ?

                      <CheckSquare
                        size={16}
                      />

                      :

                      <Square
                        size={16}
                      />

                    }

                    {selected.length ===
                    articles.length

                      ?

                      "Deseleccionar todos"

                      :

                      "Seleccionar todos"

                    }

                  </button>

                )}

              </div>


              {articles.length === 0

                ?

                <div className="empty">

                  <BookOpen
                    size={34}
                  />

                  <h3>
                    Aún no hay resultados
                  </h3>

                  <p>
                    Escribe un tema y realiza
                    una búsqueda académica.
                  </p>

                </div>

                :

                <div className="articleList">

                  {articles.map(
                    article => {

                      const isSelected =
                        selected.includes(
                          article.id
                        );


                      const autoresTexto =
                        Array.isArray(
                          article.autores
                        )

                          ?

                          article.autores.join(
                            ", "
                          )

                          :

                          article.autores ||
                          "Autores no disponibles";


                      return (

                        <article
                          key={article.id}
                          className={
                            `article ${
                              isSelected
                                ?
                                "selected"
                                :
                                ""
                            }`
                          }
                          onClick={
                            () =>
                              toggleArticle(
                                article.id
                              )
                          }
                        >

                          <button
                            type="button"
                            className="checkbox"
                            aria-label={(isSelected ? 'Quitar ' : 'Seleccionar ') + article.titulo}
                            aria-pressed={isSelected}
                            onClick={event => { event.stopPropagation(); toggleArticle(article.id); }}
                          >

                            {isSelected

                              ?

                              <CheckSquare
                                size={18}
                              />

                              :

                              <Square
                                size={18}
                              />

                            }

                          </button>


                          <div>

                            <div className="metadata">

                              {article.anio && (

                                <span>
                                  {article.anio}
                                </span>

                              )}


                              {article.tipo && (

                                <span>
                                  {article.tipo}
                                </span>

                              )}


                              {article.citas !==
                                undefined && (

                                <span>
                                  {article.citas}
                                  {" "}
                                  citas
                                </span>

                              )}

                            </div>


                            <h3>
                              {article.titulo}
                            </h3>


                            <p className="authors">

                              {autoresTexto}

                            </p>


                            {article.revista && (

                              <p className="journal">

                                {article.revista}

                              </p>

                            )}


                            {article.doi && (

                              <div className="doi">

                                DOI:
                                {" "}
                                {article.doi}

                              </div>

                            )}


                            <div className="articleSummary" onClick={event => event.stopPropagation()} aria-live="polite">
                              <strong>Resumen del artículo</strong>
                              <p>{summaryStates[article.id]?.status === 'loading' ? 'Cargando resumen / síntesis…' : summaryStates[article.id]?.message || (summaryStates[article.id]?.status === 'ready' ? 'Síntesis IA basada en el resumen original' : article.resumen ? 'Resumen original · Crossref' : 'Pendiente de recuperar resumen')}</p>
                              {summaryStates[article.id]?.summary && <p>{summaryStates[article.id].summary}</p>}
                              {article.resumen && <details><summary>Ver resumen original</summary><p>{article.resumen}</p></details>}
                              <button disabled={summaryStates[article.id]?.status === 'loading'} onClick={() => loadSummary(article)}>{summaryStates[article.id]?.status === 'error' ? 'Reintentar resumen' : 'Actualizar resumen'}</button>
                            </div>

                            {article.url && (

                              <a
                                className="articleLink"
                                href={article.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={
                                  event =>
                                    event.stopPropagation()
                                }
                              >

                                Abrir publicación

                              </a>

                            )}

                          </div>

                        </article>

                      );

                    }
                  )}

                </div>

              }

            </div>


            {/* ===============================================
                PANEL DE GENERACIÓN
            =============================================== */}

            <aside className="generator">

              <div className="generatorTitle">

                <div>

                  <span>
                    GROQ
                  </span>

                  <h2>
                    Generar contenido
                  </h2>

                </div>


                <strong>
                  {selected.length}
                </strong>

              </div>


              <p className="generatorHelp">

                Selecciona las publicaciones que
                deseas utilizar y marca las
                secciones que quieres generar.

              </p>


              <div className="optionList">

                {generationOptions.map(
                  option => {

                    const Icon =
                      option.icon;


                    const active =
                      selectedOptions.includes(
                        option.id
                      );


                    return (

                      <button
                        key={option.id}
                        className={
                          `option ${
                            active
                              ?
                              "active"
                              :
                              ""
                          }`
                        }
                        onClick={
                          () =>
                            toggleGenerationOption(
                              option.id
                            )
                        }
                      >

                        {active

                          ?

                          <CheckSquare
                            size={15}
                          />

                          :

                          <Square
                            size={15}
                          />

                        }


                        <Icon
                          size={15}
                        />


                        <span>

                          {option.label}

                        </span>

                      </button>

                    );

                  }
                )}

              </div>


              {/* =============================================
                  CONFIGURACIÓN
              ============================================= */}

              <div className="settings">

                <div>

                  <label>
                    Estilo de citación
                  </label>

                  <select
                    value={citationStyle}
                    onChange={
                      event =>
                        setCitationStyle(
                          event.target.value
                        )
                    }
                  >

                    <option value="APA 7">
                      APA 7
                    </option>

                    <option value="IEEE">
                      IEEE
                    </option>

                    <option value="Vancouver">
                      Vancouver
                    </option>

                  </select>

                </div>


                <div>

                  <label>
                    Extensión
                  </label>

                  <select
                    value={length}
                    onChange={
                      event =>
                        setLength(
                          event.target.value
                        )
                    }
                  >

                    <option value="Breve">
                      Breve
                    </option>

                    <option value="Media">
                      Media
                    </option>

                    <option value="Detallada">
                      Detallada
                    </option>

                  </select>

                </div>

              </div>


              <button
                className="generateButton"
                onClick={
                  generateContent
                }
                disabled={
                  generating ||
                  selected.length === 0
                }
              >

                {generating

                  ?

                  <>

                    <Loader2
                      size={16}
                      className="spin"
                    />

                    Generando...

                  </>

                  :

                  <>

                    <FileText
                      size={16}
                    />

                    Generar contenido

                  </>

                }

              </button>


              {/* =============================================
                  EXPORTACIÓN
              ============================================= */}

              <div className="export">

                <div className="exportTitle">

                  <Download
                    size={14}
                  />

                  <span>
                    FORMATOS DE EXPORTACIÓN
                  </span>

                </div>


                <div className="formats">

                  <span>
                    DOCX
                  </span>

                  <span>
                    PDF
                  </span>

                  <span>
                    XLSX
                  </span>

                </div>

              </div>

            </aside>

          </section>


          {/* =================================================
              CONTENIDO GENERADO
          ================================================= */}

          {articles.length > 0 && <ComparisonTable articles={{ items: articles, selected }} />}

          {generated.length > 0 && (

            <section className="generatedSection">

              <div className="generatedHeader">

                <div>

                  <span className="eyebrow">
                    RESULTADO
                  </span>

                  <h2>
                    Contenido generado
                  </h2>

                </div>


                <div className="downloadActions">

                  <button
                    onClick={
                      downloadWord
                    }
                  >

                    <FileDown
                      size={14}
                    />

                    DOCX

                  </button>


                  <button
                    onClick={
                      downloadPDF
                    }
                  >

                    <FileText
                      size={14}
                    />

                    PDF

                  </button>


                  <button
                    onClick={
                      downloadExcel
                    }
                  >

                    <FileSpreadsheet
                      size={14}
                    />

                    XLSX

                  </button>

                </div>

              </div>


              <div className="generatedContent">

                {generated.map(
                  (
                    section,
                    index
                  ) => (

                    <article
                      className="generatedCard"
                      key={
                        section.id ||
                        `${section.title}-${index}`
                      }
                    >

                      <div className="generatedCardHeader">

                        <h3>

                          {section.title}

                        </h3>


                        <button
                          onClick={
                            () =>
                              copySection(
                                section.content
                              )
                          }
                        >

                          <Copy
                            size={13}
                          />

                          Copiar

                        </button>

                      </div>


                      <p>

                        {section.content}

                      </p>

                    </article>

                  )
                )}

              </div>

            </section>

          )}

        </main>

      </>

  );

}


/* =========================================================
   COMPONENTE PARA FILTROS
========================================================= */

function FilterField({
  label,
  children
}) {

  return (

    <div className="filterField">

      <label>

        {label}

      </label>

      {children}

    </div>

  );

}


/* =========================================================
   EXPORTAR APP
========================================================= */

export default App;
