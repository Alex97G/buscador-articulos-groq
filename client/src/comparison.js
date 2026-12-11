export const vocabulary = [
  ['Sentinel-2', /\bsentinel[\s-]*2\b/gi], ['Sentinel-1', /\bsentinel[\s-]*1\b/gi],
  ['Landsat', /\blandsat(?:[\s-]*\d+)?\b/gi], ['NDVI', /\bndvi\b|\bnormalized difference vegetation index\b|\bíndice de vegetación de diferencia normalizada\b/gi],
  ['Random Forest', /\brandom forests?\b|\bbosques? aleatorios?\b/gi],
  ['CNN', /\bcnn[s]?\b|\bconvolutional neural networks?\b|\bredes? neuronales? convolucionales?\b/gi],
  ['SVM', /\bsvm\b|\bsupport vector machines?\b/gi], ['MODIS', /\bmodis\b/gi],
  ['Google Earth Engine', /\bgoogle earth engine\b|\bgee\b/gi], ['U-Net', /\bu[\s-]*net\b/gi],
  ['Deep Learning', /\bdeep learning\b|\baprendizaje profundo\b/gi], ['Machine Learning', /\bmachine learning\b|\baprendizaje autom[aá]tico\b/gi],
  ['LiDAR', /\blidar\b/gi], ['SAR', /\bsar\b|\bsynthetic aperture radar\b/gi], ['NDWI', /\bndwi\b/gi], ['EVI', /\bevi\b/gi],
  ['Regresión logística', /\blogistic regression\b|\bregresi[oó]n log[ií]stica\b/gi], ['PCA', /\bpca\b|\bprincipal component analysis\b/gi]
];
export function compareArticles(articles) {
  const rows = articles.map(article => {
    const evidence = vocabulary.flatMap(([term, pattern]) => {
      for (const [source, text] of [['Título', article.titulo || ''], ['Resumen', article.resumen || '']]) {
        pattern.lastIndex = 0;
        const match = pattern.exec(text);
        if (match) return [{ term, source, excerpt: text.slice(Math.max(0, match.index - 65), match.index + match[0].length + 100) }];
      }
      return [];
    });
    return { ...article, evidence };
  });
  const groups = vocabulary.map(([term]) => ({ term, articles: rows.filter(a => a.evidence.some(e => e.term === term)) })).filter(g => g.articles.length > 1);
  const pairs = [];
  rows.forEach((a,i) => rows.slice(i+1).forEach(b => {
    const shared = a.evidence.filter(e => b.evidence.some(f => f.term === e.term)).map(e => e.term);
    if (shared.length) pairs.push({ a, b, shared });
  }));
  return { rows, groups, pairs };
}
