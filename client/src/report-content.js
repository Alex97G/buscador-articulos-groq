export const fieldNames = {
  modelo: 'Modelo', metodologia: 'Metodología', resultados: 'Resultados',
  hipotesis: 'Hipótesis', formulas: 'Fórmulas'
};

export function referenceParts(a) {
  const apa = a.autoresAPA || [];
  const authors = apa.length > 20 ? [...apa.slice(0, 19), '…', apa.at(-1)].join(', ')
    : apa.length > 1 ? apa.slice(0, -1).join(', ') + ', & ' + apa.at(-1) : apa[0];
  const fallback = Array.isArray(a.autores) ? a.autores.join(', ') : '';
  const author = authors || fallback;
  const doi = String(a.doi || '').replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '');
  const parts = [{ text: `${author || a.titulo} (${a.anio || 's. f.'}). ` }];
  if (author) parts.push({ text: `${a.titulo}. ` });
  if (a.revista) parts.push({ text: a.revista, italics: true });
  if (a.volumen) parts.push({ text: `${a.revista ? ', ' : ''}${a.volumen}`, italics: true });
  if (a.numero) parts.push({ text: `(${a.numero})` });
  if (a.paginas || a.numeroArticulo) parts.push({ text: `, ${a.paginas || 'Artículo ' + a.numeroArticulo}` });
  if (a.revista || a.volumen || a.numero || a.paginas || a.numeroArticulo) parts.push({ text: '. ' });
  if (doi) parts.push({ text: 'https://doi.org/' + doi });
  return parts;
}

export const articleReference = a => referenceParts(a).map(p => p.text).join('').trim();

export function sourceSections(sources, extracted = []) {
  const byId = new Map(extracted.map(a => [a.id, a]));
  return sources.flatMap((a, i) => {
    const text = a.resumen || byId.get(a.id)?.textoFuente || '';
    const sections = [
      { title: `${i + 1}. ${a.titulo}`, level: 2, text: articleReference(a) },
      { title: 'Resumen original', level: 3, kind: text ? 'quote' : 'body',
        text: text || 'Sin resumen original disponible para esta fuente.' }
    ];
    if (a.sintesis) sections.push({ title: 'Síntesis generada en la búsqueda', level: 3, text: a.sintesis });
    return sections;
  });
}

export function extractionSections(extractions) {
  return extractions.flatMap((a, i) => [
    { title: `${i + 1}. ${a.titulo}`, level: 2, text: `${articleReference(a)}\n${a.aviso || ''}` },
    ...Object.entries(fieldNames).flatMap(([key, label]) => {
      const field = a.campos?.[key] || {};
      const sections = [{ title: label, level: 3, text: field.valor || 'No identificado en el texto disponible.' }];
      if (field.evidencia) sections.push({ title: 'Evidencia textual', level: 4, kind: 'quote', text: field.evidencia });
      return sections;
    })
  ]);
}

export function comparisonSections(comparison, articles, pairs = []) {
  const names = new Map(articles.map(a => [a.id, articleReference(a)]));
  const table = [
    ['Artículo y autores', ...Object.values(fieldNames)],
    ...articles.map(a => [articleReference(a), ...Object.keys(fieldNames).map(key =>
      a.campos?.[key]?.valor || 'No identificado en el texto disponible.')])
  ];
  const sections = [{
    title: 'Tabla comparativa', kind: 'table', table,
    note: 'Elaboración a partir de las extracciones del agente 2. No identificado describe la cobertura del texto disponible, no el contenido completo de la publicación.',
    text: table.map(row => row.join('\t')).join('\n')
  }, {
    title: 'Coincidencias detectadas',
    text: pairs.length ? pairs.map(p => `${articleReference(p.a)}\n${articleReference(p.b)}\nMenciones compartidas: ${p.shared.join(', ')}`).join('\n\n')
      : 'Sin menciones compartidas en el vocabulario disponible.'
  }];
  (comparison?.partes || []).forEach((p, i) => {
    sections.push({ title: `Comparación del grupo ${i + 1}`, text: p.comparacion });
    (p.respuestas || []).forEach(r => sections.push({
      title: r.pregunta, level: 2,
      text: `${r.respuesta}\nFuentes: ${(r.fuentes || []).map(id => names.get(id)).filter(Boolean).join('\n') || 'Sin fuente identificada.'}`
    }));
  });
  return sections;
}

// Preserve previous outputs verbatim. The model only writes the synthesis/conclusions.
export function integratedSections({ sources, extracted, comparison, pairs, finalReport, generated = [] }) {
  if (!finalReport || !comparison) return [];
  const references = [...new Map(sources.map(a => [a.doi || a.id, a])).values()]
    .sort((a, b) => articleReference(a).localeCompare(articleReference(b), 'es'));
  return [
    { title: 'Resumen', kind: 'abstract', text: finalReport.resumen },
    { title: 'Fuentes y resúmenes del agente 1', text: `${sources.length} artículos seleccionados. Los resúmenes originales se conservan como texto de la fuente.` },
    ...sourceSections(sources, extracted),
    ...generated.map(s => ({ title: `Agente 1 · ${s.title}`, text: s.content })),
    { title: 'Extracción del agente 2', text: `${extracted.length} fuentes procesadas; ${extracted.filter(a => a.status === 'completo').length} con texto original disponible.` },
    ...extractionSections(extracted),
    { title: 'Comparación y preguntas del agente 3', text: comparison.preguntas || '' },
    ...comparisonSections(comparison, extracted, pairs),
    { title: 'Conclusiones', text: finalReport.conclusiones },
    { title: 'Limitaciones de la evidencia', text: finalReport.limitaciones },
    { title: 'Referencias', kind: 'references', references, text: references.map(articleReference).join('\n\n') }
  ];
}
