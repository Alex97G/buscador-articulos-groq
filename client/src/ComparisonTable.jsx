import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { compareArticles } from './comparison';
export default function ComparisonTable({ articles }) {
  const [onlySelected, setOnlySelected] = useState(false);
  const data = useMemo(() => compareArticles(articles.items.filter(a => !onlySelected || articles.selected.includes(a.id))), [articles, onlySelected]);
  function download() {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(data.rows.map(a => ({ DOI: a.doi, Título: a.titulo, Autores: (a.autores || []).join('; '), Año: a.anio, 'Resumen disponible': a.resumen ? 'Sí' : 'No', Coincidencias: a.evidence.map(e => e.term).join('; '), Evidencia: a.evidence.map(e => `${e.term} (${e.source}): ${e.excerpt}`).join('\n') }))), 'Artículos');
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(data.pairs.map(p => ({ 'Artículo A': p.a.titulo, 'Artículo B': p.b.titulo, Coincidencias: p.shared.join('; ') }))), 'Pares');
    XLSX.writeFile(book, 'coincidencias-academicas.xlsx');
  }
  return <section className="generatedSection comparisonPanel">
    <div className="generatedHeader"><div><span className="eyebrow">COINCIDENCIAS</span><h2>Tabla comparativa · {data.rows.length} artículos</h2></div><button onClick={download}>Descargar XLSX</button></div>
    <label><input type="checkbox" checked={onlySelected} onChange={e => setOnlySelected(e.target.checked)} /> Solo seleccionados</label>
    <p>Detección de menciones en títulos y resúmenes originales. Una mención no confirma uso, resultados equivalentes ni acuerdo entre autores. «Sin evidencia» no significa que no se utilice. Vocabulario: Sentinel-1/2, Landsat, NDVI, NDWI, EVI, Random Forest, CNN, SVM, MODIS, GEE, U-Net, LiDAR, SAR, PCA y aprendizaje automático/profundo.</p>
    <p>{data.rows.filter(a => a.resumen).length} con resumen original · {data.groups.length} términos compartidos · {data.pairs.length} pares con coincidencias</p>
    <div className="comparisonScroll"><table><thead><tr><th>Artículo / autores</th><th>Resumen</th><th>Tecnologías y metodologías mencionadas</th><th>Coincide con</th></tr></thead><tbody>{data.rows.map((a,i) => <tr key={a.id}><td><strong>{i+1}. {a.titulo}</strong><br />{(a.autores || []).join(', ')} ({a.anio})</td><td>{a.resumen ? 'Disponible' : 'Sin resumen'}</td><td>{a.evidence.length ? a.evidence.map(e => <details key={e.term}><summary>{e.term} · {e.source}</summary><p>…{e.excerpt}…</p></details>) : 'Sin evidencia en los datos disponibles'}</td><td>{data.pairs.filter(p => p.a.id === a.id || p.b.id === a.id).map(p => { const b = p.a.id === a.id ? p.b : p.a; return <p key={b.id}><strong>{data.rows.findIndex(r => r.id === b.id)+1}. {(b.autores || []).join(', ') || b.titulo}</strong><br />{p.shared.join(', ')}</p>; })}</td></tr>)}</tbody></table></div>
    <h3>Términos compartidos</h3>{data.groups.length ? data.groups.map(g => <p key={g.term}><strong>{g.term} ({g.articles.length})</strong>: {g.articles.map(a => `${data.rows.findIndex(r => r.id === a.id)+1}. ${(a.autores || []).join(', ') || a.titulo}`).join(' · ')}</p>) : <p>No hay términos compartidos en la evidencia disponible.</p>}
  </section>;
}
