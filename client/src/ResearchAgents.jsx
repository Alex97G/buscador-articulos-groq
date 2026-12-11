import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import App from './App';
import { compareArticles } from './comparison';
import { articleReference, comparisonSections, downloadDocument, downloadSources, extractionSections, fieldNames, integratedSections } from './agent-exports';
import './agents.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';
const stages = ['Buscar artículos', 'Extraer información', 'Comparar y preguntar', 'Integrar informe'];

async function post(path, body, signal) {
  try {
  const response = await fetch(API_URL + '/api/agents/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.any([AbortSignal.timeout(120000), signal].filter(Boolean))
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'No se pudo completar la etapa.');
  return result;
  } catch (error) {
    if (error.name === 'TimeoutError') throw new Error('La consulta superó dos minutos. Se conservó lo completado; puedes reintentar los artículos pendientes.');
    if (error instanceof TypeError) throw new Error('Se perdió la conexión con el servidor. Comprueba que siga abierto en el puerto 3000 y reintenta.');
    throw error;
  }
}

function ExportButtons({ onExport, formats = ['docx', 'pdf', 'txt'], disabled = false }) {
  return <div className="agent-actions" aria-label="Descargas">
    {formats.map(format => <button key={format} disabled={disabled} onClick={() => onExport(format)}>
      Descargar {format === 'docx' ? 'Word' : format.toUpperCase()}
    </button>)}
  </div>;
}

export default function ResearchAgents() {
  const [stage, setStage] = useState(1);
  const [sources, setSources] = useState([]);
  const [extractions, setExtractions] = useState({});
  const [failures, setFailures] = useState({});
  const [comparison, setComparison] = useState(null);
  const [finalReport, setFinalReport] = useState(null);
  const [questions, setQuestions] = useState('');
  const [busy, setBusy] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const controller = useRef(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [research, setResearch] = useState({ topic: '', sections: [] });
  const [reportAlignment, setReportAlignment] = useState('justify');
  const researchSignature = useRef('');
  const signature = useRef('');
  const job = useRef(0);

  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => setElapsed(value => value + 1), 1000);
    return () => clearInterval(timer);
  }, [busy]);

  useEffect(() => () => controller.current?.abort(), []);

  const stop = () => {
    controller.current?.abort();
    job.current++;
    setBusy('');
    setError('');
    setMessage('Proceso detenido. Los artículos ya extraídos se conservan; puedes reintentar los pendientes.');
  };

  const receiveSources = useCallback(selected => {
    const key = JSON.stringify(selected.map(a => [a.id, a.titulo, a.autores, a.autoresAPA, a.anio, a.revista, a.volumen, a.numero, a.paginas, a.numeroArticulo, a.doi, a.resumen, a.sintesis]));
    if (key === signature.current) return;
    signature.current = key;
    controller.current?.abort();
    job.current++;
    setSources(selected);
    setExtractions({});
    setFailures({});
    setComparison(null);
    setFinalReport(null);
    setBusy('');
    setMessage('');
    setError('');
  }, []);

  const extracted = useMemo(() => sources.map(a => extractions[a.id]).filter(Boolean), [sources, extractions]);
  const evidenceSources = extracted.filter(a => a.status === 'completo');
  const ready = sources.length > 0 && extracted.length === sources.length && evidenceSources.length > 0;
  const pairs = useMemo(() => compareArticles(extracted.map(a => ({ ...a, resumen: a.textoFuente }))).pairs, [extracted]);

  const run = async (name, action) => {
    if (busy) return;
    const version = ++job.current;
    controller.current?.abort();
    controller.current = new AbortController();
    setElapsed(0);
    setBusy(name);
    setMessage('');
    setError('');
    try { await action(version, controller.current.signal); }
    catch (err) { if (version === job.current) setError(err.message); }
    finally { if (version === job.current) setBusy(''); }
  };

  const extract = () => run('Extrayendo', async (version, signal) => {
    setComparison(null);
    setFinalReport(null);
    for (const a of sources) {
      if (version !== job.current) return;
      if (extractions[a.id]) continue;
      setMessage('Artículo ' + (sources.indexOf(a) + 1) + ' de ' + sources.length + ': ' + a.titulo);
      try {
        const data = await post('extract', { article: a }, signal);
        if (version !== job.current) return;
        setExtractions(prev => ({ ...prev, [a.id]: data }));
        setFailures(prev => { const next = { ...prev }; delete next[a.id]; return next; });
      } catch (err) {
        if (version !== job.current) return;
        setFailures(prev => ({ ...prev, [a.id]: err.message }));
      }
    }
    if (version === job.current) setMessage('Extracción terminada. Revisa la cobertura y los artículos con errores.');
  });

  const generateQuestions = () => run('Generando preguntas', async (version, signal) => {
    const data = await post('questions', { articles: extracted, topic: research.topic }, signal);
    if (version !== job.current) return;
    const current = questions.split('\n').map(q => q.trim()).filter(Boolean);
    const combined = [...new Set([...current, ...data.preguntas])];
    const merged = combined.join('\n');
    if (merged.length > 6000) throw new Error('Las preguntas superan el espacio disponible. Acorta la lista antes de añadir nuevas sugerencias.');
    setQuestions(merged);
    setComparison(null);
    setFinalReport(null);
    setMessage('Preguntas de investigación generadas. Puedes editarlas o añadir las tuyas antes de comparar.');
  });

  const compare = () => run('Comparando', async (version, signal) => {
    const data = await post('compare', { articles: extracted, questions }, signal);
    if (version !== job.current) return;
    setComparison(data);
    setFinalReport(null);
    setMessage('Comparación y respuestas disponibles.');
  });

  const integrate = () => run('Integrando', async (version, signal) => {
    const data = await post('final', { articles: extracted, comparison }, signal);
    if (version !== job.current) return;
    setFinalReport(data);
    setMessage('Informe integrado disponible.');
  });

  const exportSafe = action => async format => {
    try { await action(format); }
    catch (err) { setError('No se pudo descargar. ' + err.message); }
  };

  const receiveResearch = useCallback(value => {
    const key = JSON.stringify(value);
    if (key === researchSignature.current) return;
    researchSignature.current = key;
    controller.current?.abort();
    setResearch(value);
    setFinalReport(null);
    job.current++;
    setBusy('');
  }, []);

  const fullSections = () => integratedSections({ sources, extracted, comparison, pairs,
    finalReport, generated: research.sections });
  const reportTitle = research.topic.trim() || 'Informe de investigación académica';

  return <>
    <header className="agents-header">
      <div className="agents-intro"><div><p className="eyebrow">BUSCADOR ACADÉMICO</p><h1>Cuatro agentes, una investigación</h1></div>
        <span>{sources.length} artículos seleccionados</span></div>
      <nav className="agents-switch" aria-label="Selector de agentes">
        {stages.map((label, i) => <button key={label} className={stage === i + 1 ? 'active' : ''}
          aria-current={stage === i + 1 ? 'step' : undefined} onClick={() => setStage(i + 1)}>
          <span>{i + 1}</span><strong>{label}</strong>
        </button>)}
      </nav>
      {busy && <div className="agent-progress" role="status">
        <p>{busy}… {Math.floor(elapsed / 60)} min {elapsed % 60} s. {extracted.length} de {sources.length} artículos extraídos.</p>
        <button type="button" onClick={stop}>Detener proceso</button>
      </div>}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert" className="agent-error">{error}</p>}
    </header>

    <div hidden={stage !== 1}>
      <section className="agents-panel agent-handoff">
        <h2>Agente 1 · Búsqueda y listado</h2>
        <p>Busca con Crossref y selecciona los artículos que quieres enviar al agente 2.</p>
        <ExportButtons disabled={!sources.length} formats={['xlsx', 'docx', 'txt', 'pdf']}
          onExport={exportSafe(format => downloadSources(sources, format))} />
        <button disabled={!sources.length || !!busy} className="agent-primary" onClick={() => setStage(2)}>Continuar con la extracción</button>
      </section>
      <App onSources={receiveSources} onResearch={receiveResearch} agentMode />
    </div>

    {stage === 2 && <section className="agents-panel">
      <h2>Agente 2 · Modelos, metodología y resultados</h2>
      <p>Se analiza el resumen original disponible en Crossref. Cada dato extraído incluye su evidencia textual. Las hipótesis y fórmulas ausentes quedan señaladas.</p>
      {!sources.length && <p>Selecciona artículos en el agente 1 para comenzar.</p>}
      <div className="agent-actions">
        <button className="agent-primary" disabled={!sources.length || !!busy || extracted.length === sources.length} onClick={extract}>
          {Object.keys(failures).length ? 'Reintentar artículos pendientes' : 'Extraer información'}
        </button>
        <button disabled={!ready || !!busy} onClick={() => setStage(3)}>Continuar con la comparación</button>
      </div>
      <p>{extracted.length} de {sources.length} procesados · {evidenceSources.length} con texto original · {Object.keys(failures).length} con error</p>
      <ExportButtons disabled={!extracted.length} onExport={exportSafe(format =>
        downloadDocument('Agente 2 Extracción académica', extractionSections(extracted), format, 'agente-2-extraccion'))} />
      {sources.map(a => <article className="agent-card" key={a.id}>
        <h3>{a.titulo}</h3><p>{articleReference(a)}</p>
        {failures[a.id] && <p role="alert" className="agent-error">{failures[a.id]}</p>}
        {!extractions[a.id] ? <p>Pendiente de extracción.</p> : <>
          <p>{extractions[a.id].aviso}</p>
          <dl>{Object.entries(fieldNames).map(([key, label]) => <div key={key}>
            <dt>{label}</dt><dd>{extractions[a.id].campos[key].valor}</dd>
            {extractions[a.id].campos[key].evidencia && <dd><blockquote>{extractions[a.id].campos[key].evidencia}</blockquote></dd>}
          </div>)}</dl>
        </>}
      </article>)}
    </section>}

    {stage === 3 && <section className="agents-panel">
      <h2>Agente 3 · Comparación y preguntas de investigación</h2>
      {!ready && <p>Completa la extracción de los artículos en el agente 2. Se necesita al menos una fuente con texto.</p>}
      <div className="agent-actions">
        <button className="agent-primary" disabled={!ready || !!busy} onClick={generateQuestions}>Generar al menos 3 preguntas</button>
      </div>
      <p>Genera preguntas basadas en los artículos seleccionados. Se añadirán a las que ya escribiste y podrás editarlas.</p>
      <label className="agent-field">Preguntas de investigación
        <textarea value={questions} maxLength={6000} rows={4} placeholder="Escribe una pregunta por línea. Por ejemplo: ¿Qué métodos utilizan y qué resultados reportan?"
          onChange={e => { setQuestions(e.target.value); setComparison(null); setFinalReport(null); controller.current?.abort(); job.current++; setBusy(''); }} />
      </label>
      <button className="agent-primary" disabled={!ready || !!busy || !questions.trim()} onClick={compare}>Comparar y responder</button>
      <div className="comparisonScroll"><table><thead><tr><th>Artículo y autores</th>
        {Object.values(fieldNames).map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{extracted.map(a => <tr key={a.id}><td>{articleReference(a)}</td>
          {Object.keys(fieldNames).map(key => <td key={key}>{a.campos[key].valor}</td>)}</tr>)}</tbody></table></div>
      <h3>Coincidencias en el texto disponible</h3>
      {pairs.length ? pairs.map(pair => <p key={pair.a.id + pair.b.id}>
        <strong>{(pair.a.autores || []).join(', ') || pair.a.titulo}</strong> y <strong>{(pair.b.autores || []).join(', ') || pair.b.titulo}</strong>
        {' · ' + pair.shared.join(', ')}
      </p>) : <p>Sin menciones compartidas en el vocabulario de comparación disponible.</p>}
      {comparison && <>
        {comparison.partes.map((part, i) => <article className="agent-card" key={i}><h3>Comparación · Grupo {i + 1}</h3><p className="agent-prose">{part.comparacion}</p>
          {part.respuestas.map((r, j) => <div key={j}><h4>{r.pregunta}</h4><p>{r.respuesta}</p>
            <small>{r.fuentes.map(id => sources.find(a => a.id === id)).filter(Boolean).map(articleReference).join(' · ')}</small></div>)}
        </article>)}
        <ExportButtons onExport={exportSafe(format => downloadDocument('Agente 3 Comparación y respuestas',
          comparisonSections(comparison, extracted, pairs), format, 'agente-3-comparacion'))} />
        <button disabled={!!busy} onClick={() => setStage(4)}>Continuar con el informe</button>
      </>}
    </section>}

    {stage === 4 && <section className="agents-panel">
      <h2>Agente 4 · Informe integrado</h2>
      <p>Incluye los artículos y sus resúmenes, las secciones generadas en la búsqueda, toda la extracción con evidencia, la tabla comparativa y las respuestas del agente 3, más la síntesis final y las referencias.</p>
      {!comparison && <p>Completa la comparación y las preguntas del agente 3 para generar el informe.</p>}
      <button className="agent-primary" disabled={!comparison || !!busy} onClick={integrate}>{finalReport ? 'Regenerar informe' : 'Generar informe final'}</button>
      <label className="agent-field report-format">Alineación del informe
        <select value={reportAlignment} onChange={e => setReportAlignment(e.target.value)}>
          <option value="justify">Justificado</option>
          <option value="left">Alineado a la izquierda · APA 7</option>
        </select>
      </label>
      <p className="report-format-note">Letra serif de 12 puntos, doble interlineado, márgenes de 2,54 cm, sangría de primera línea de 1,27 cm y referencias con sangría francesa. APA indica alineación a la izquierda; Justificado aplica tu preferencia al cuerpo del texto. La tabla se descarga en página horizontal.</p>
      {finalReport && <>
        <ExportButtons onExport={exportSafe(format => downloadDocument(reportTitle,
          fullSections(), format, 'agente-4-informe-integrado', { alignment: reportAlignment }))} />
        <div className={'integrated-report ' + (reportAlignment === 'justify' ? 'report-justified' : '')}>
          <h2>{reportTitle}</h2>
          {fullSections().map((section, i) => <article className={'report-section report-' + (section.kind || 'body')} key={i}>
            <h3>{section.title}</h3>
            {section.table ? <>
              <p className="report-table-number">Tabla 1</p>
              <div className="comparisonScroll"><table className="report-table" aria-label="Tabla comparativa integrada">
                <thead><tr>{section.table[0].map((cell, c) => <th key={c}>{cell}</th>)}</tr></thead>
                <tbody>{section.table.slice(1).map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c}>{cell}</td>)}</tr>)}</tbody>
              </table></div><p className="report-note">Nota. {section.note}</p>
            </> : section.text.split(/\n+/).filter(Boolean).map((text, line) => <p key={line}>{text}</p>)}
          </article>)}
        </div>
      </>}
    </section>}
  </>;
}
