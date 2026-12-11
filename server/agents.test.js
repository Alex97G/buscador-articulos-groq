import test from 'node:test';
import assert from 'node:assert/strict';
import { registerAgentRoutes, validateExtraction, validateCitations } from './agents.js';

const article = { id: 'a', titulo: 'Study', autores: ['Ana Autor'], anio: 2025,
  resumen: 'We used Random Forest with Sentinel-2 imagery and obtained 90 percent accuracy.' };

function routes(deps = {}) {
  const handlers = new Map();
  registerAgentRoutes({ post: (path, handler) => handlers.set(path, handler) }, deps);
  return async (path, body) => {
    let status = 200, data;
    const res = { status(value) { status = value; return this; }, json(value) { data = value; return this; } };
    await handlers.get('/api/agents/' + path)({ body }, res);
    return { status, data };
  };
}

test('solo conserva campos con evidencia textual verificable', () => {
  const data = validateExtraction({
    modelo: { valor: 'Random Forest', evidencia: '"We used Random Forest"' },
    resultados: { valor: '100%', evidencia: 'obtained perfect accuracy' },
    hipotesis: { valor: 'Inventada', evidencia: '' }
  }, article.resumen);
  assert.equal(data.modelo.valor, 'Random Forest');
  assert.equal(data.resultados.evidencia, '');
  assert.match(data.hipotesis.valor, /No identificado/);
});

test('sin resumen ni DOI no llama IA ni inventa extracción', async () => {
  const call = routes({ generate: () => { throw Error('No llamar'); } });
  const result = await call('extract', { article: { ...article, resumen: '' } });
  assert.equal(result.data.status, 'sin_texto');
});

test('recupera resumen por DOI y valida la extracción', async () => {
  const call = routes({
    getJSON: async () => ({ message: { abstract: article.resumen } }),
    generate: async () => ({ modelo: { valor: 'Random Forest', evidencia: 'We used Random Forest' } })
  });
  const result = await call('extract', { article: { ...article, resumen: '', doi: '10.1/test' } });
  assert.equal(result.data.campos.modelo.valor, 'Random Forest');
});

test('falla de Groq conserva un error reintentable', async () => {
  const call = routes({ generate: async () => { throw Error('Límite temporal'); } });
  assert.equal((await call('extract', { article })).status, 502);
});

test('comparación procesa todos los artículos en lotes y filtra citas ajenas', async () => {
  let calls = 0;
  const call = routes({ generate: async () => {
    calls++;
    return { comparacion: 'Comparación con evidencia',
      respuestas: [{ pregunta: 'Métodos', respuesta: 'Resultado', fuentes: ['a0', 'ajeno'] }] };
  } });
  const result = await call('compare', {
    articles: Array.from({ length: 12 }, (_, i) => ({ ...article, id: 'a' + i, campos: {} })),
    questions: '¿Qué métodos utilizan?'
  });
  assert.equal(result.data.cobertura, 12);
  assert.equal(calls, 3);
  assert.deepEqual(result.data.partes[0].respuestas[0].fuentes, ['a0']);
  assert.deepEqual(result.data.partes[1].respuestas[0].fuentes, []);
});

test('rechaza comparación vacía y final sin etapas anteriores', async () => {
  const call = routes();
  assert.equal((await call('compare', { articles: [], questions: '' })).status, 400);
  assert.equal((await call('final', { articles: [article] })).status, 400);
});

test('informe final exige resumen, conclusiones y limitaciones', async () => {
  const call = routes({ generate: async () => ({ resumen: 'Parcial' }) });
  const result = await call('final', { articles: [article], comparison: { partes: [{ comparacion: 'A', respuestas: [] }] } });
  assert.equal(result.status, 502);
  assert.deepEqual(validateCitations(['a', 'a', 'b'], new Set(['a'])), ['a']);
});

test('comparación e informe conservan el resumen original y metadatos para contrastar la evidencia', async () => {
  const prompts = [];
  const call = routes({ generate: async prompt => {
    prompts.push(prompt);
    return { comparacion: 'Texto', respuestas: [], resumen: 'Síntesis', conclusiones: 'Conclusión', limitaciones: 'Alcance' };
  } });
  const input = { ...article, resumen: '', textoFuente: 'LANDSAT_EVIDENCIA_5_Y_8.', volumen: '12', numero: '2', paginas: '3–9', campos: {} };
  assert.equal((await call('compare', { articles: [input], questions: '¿Qué satélites utiliza?' })).status, 200);
  assert.equal((await call('final', { articles: [input], comparison: { partes: [{ comparacion: 'Texto', respuestas: [] }] } })).status, 200);
  for (const prompt of prompts) {
    assert.ok(prompt.includes('LANDSAT_EVIDENCIA_5_Y_8.'));
    assert.ok(prompt.includes('"volumen":"12"'));
    assert.ok(prompt.includes('"paginas":"3–9"'));
  }
});
