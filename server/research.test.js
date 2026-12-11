import test from 'node:test';
import assert from 'node:assert/strict';
import { requestJSON, registerResearchRoutes } from './research.js';
import { compareArticles } from '../client/src/comparison.js';
test('reintenta 429 respetando Retry-After', async () => {
  let calls = 0; const delays = [];
  const result = await requestJSON('mock', {}, { fetchImpl: async () => ++calls === 1 ? new Response('{}', { status: 429, headers: { 'retry-after': '2' } }) : Response.json({ ok: true }), wait: async ms => delays.push(ms) });
  assert.equal(result.ok, true); assert.equal(calls, 2); assert.deepEqual(delays, [2000]);
});
test('no reintenta errores de autenticación', async () => {
  let calls = 0;
  await assert.rejects(requestJSON('mock', {}, { fetchImpl: async () => { calls++; return new Response('', { status: 401 }); }, wait: async () => {} }), /clave/);
  assert.equal(calls, 1);
});
test('limita fallos de red a tres intentos', async () => {
  let calls = 0;
  await assert.rejects(requestJSON('mock', {}, { fetchImpl: async () => { calls++; throw new Error('network'); }, wait: async () => {} }));
  assert.equal(calls, 3);
});
test('normaliza tecnologías, evita coincidencias falsas y conserva evidencia', () => {
  const data = compareArticles([{ id: 'a', titulo: 'Sentinel 2 and random forest', autores: ['Ana'] }, { id: 'b', titulo: 'Sentinel-2', resumen: 'Random forests for NDVI', autores: ['Luis'] }, { id: 'c', titulo: 'CNNIC landsatellite', autores: [] }]);
  assert.equal(data.pairs.length, 1); assert.deepEqual(data.pairs[0].shared, ['Sentinel-2', 'Random Forest']); assert.equal(data.rows[2].evidence.length, 0); assert.equal(data.rows[1].evidence[1].source, 'Resumen');
});
test('estadísticas incluyen 20 artículos sin necesitar Groq', async () => {
  const handlers = {}; registerResearchRoutes({ post: (path, fn) => { handlers[path] = fn; } }, { statistics: 'Estadísticas' });
  let result;
  const res = { status() { return this; }, json(data) { result = data; } };
  await handlers['/api/generate']({ body: { articles: Array.from({ length: 20 }, (_, i) => ({ titulo: `Study ${i}`, anio: 2025, citas: 2 })), options: ['statistics'] } }, res);
  assert.match(result.sections[0].content, /seleccionados: 20/); assert.match(result.sections[0].content, /registradas: 40/);
});
test('sin resumen no inventa síntesis', async () => {
  const handlers = {}; registerResearchRoutes({ post: (path, fn) => { handlers[path] = fn; } }, {});
  let result; const res = { status() { return this; }, json(data) { result = data; } };
  await handlers['/api/article-summary']({ body: { article: { titulo: 'Solo título' } } }, res);
  assert.equal(result.status, 'unavailable'); assert.equal(result.summary, '');
});
