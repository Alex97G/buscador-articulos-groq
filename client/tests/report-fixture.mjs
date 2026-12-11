import { integratedSections } from '../src/report-content.js';
export const sources = [
  { id: 'b', titulo: 'Estudio de vegetación', autoresAPA: ['Zamora, B.'], autores: ['B. Zamora'], anio: 2025,
    revista: 'Revista de Prueba', volumen: '12', numero: '2', paginas: '30–44', doi: '10.1/prueba',
    resumen: 'RESUMEN ORIGINAL CONSERVADO. Modelo de regresión con datos de vegetación.', sintesis: 'SÍNTESIS DISPONIBLE DEL AGENTE UNO.' },
  { id: 'a', titulo: 'Estudio de clasificación', autoresAPA: ['Álvarez, A.'], autores: ['A. Álvarez'], anio: 2024,
    revista: 'Otra Revista', resumen: '' }
];
export const extracted = sources.map((a, i) => ({ ...a, textoFuente: a.resumen || 'RESUMEN RECUPERADO POR DOI.',
  status: 'completo', aviso: 'Fuente de prueba', campos: Object.fromEntries(['modelo','metodologia','resultados','hipotesis','formulas'].map(k =>
    [k, { valor: `${k} fuente ${i}: α = β + 2; R² = 0,85`, evidencia: `EVIDENCIA ORIGINAL ${k} ${i}` }])) }));
export const comparison = { preguntas: '¿Qué métodos usan?', partes: [{ comparacion: 'COMPARACIÓN ÍNTEGRA DEL AGENTE TRES.',
  respuestas: [{ pregunta: '¿Qué métodos usan?', respuesta: 'RESPUESTA ÍNTEGRA A LA PREGUNTA.', fuentes: ['a', 'b'] }] }] };
export const fixture = () => integratedSections({ sources, extracted, comparison,
  pairs: [{ a: extracted[0], b: extracted[1], shared: ['Random Forest'] }],
  generated: [{ title: 'Antecedentes', content: 'SECCIÓN ADICIONAL CONSERVADA.' }],
  finalReport: { resumen: 'Síntesis final de prueba.', conclusiones: 'Conclusión de prueba.', limitaciones: 'Datos ficticios para verificar el formato.' } });

