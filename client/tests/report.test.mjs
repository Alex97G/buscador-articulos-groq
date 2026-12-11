import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { Packer } from 'docx';
import { readFile } from 'node:fs/promises';
import { articleReference } from '../src/report-content.js';
import { createWordDocument, createPdfDocument } from '../src/agent-exports.js';

import { fixture, sources } from './report-fixture.mjs';

test('el informe conserva todas las etapas, tabla, evidencia, resúmenes y preguntas sin reescribirlas', () => {
  const sections = fixture(); const text = sections.map(s => s.text).join('\n');
  for (const phrase of ['RESUMEN ORIGINAL CONSERVADO','RESUMEN RECUPERADO POR DOI','SÍNTESIS DISPONIBLE',
    'SECCIÓN ADICIONAL CONSERVADA','COMPARACIÓN ÍNTEGRA','RESPUESTA ÍNTEGRA','EVIDENCIA ORIGINAL formulas 1','Random Forest']) assert.ok(text.includes(phrase), phrase);
  assert.equal(sections.find(s => s.table).table.length, 3);
  assert.equal(sections.find(s => s.kind === 'references').references[0].id, 'a');
});

test('referencias conservan volumen número páginas DOI y límite APA de autores', () => {
  assert.match(articleReference(sources[0]), /Revista de Prueba, 12\(2\), 30–44\. https:\/\/doi.org\/10.1\/prueba/);
  const a = { titulo: 'Sin autor', doi: 'https://doi.org/10.1/test' };
  assert.equal(articleReference(a), 'Sin autor (s. f.). https://doi.org/10.1/test');
  const many = articleReference({ ...a, autoresAPA: Array.from({length:21}, (_,i)=>`Autor${i}, A.`) });
  assert.ok(many.includes('…')); assert.ok(!many.includes('Autor19,')); assert.ok(many.includes('Autor20,'));
});

test('Word tiene tabla editable y estilos reales de doble espacio márgenes sangrías y justificación', async () => {
  const zip = await JSZip.loadAsync(await Packer.toBuffer(createWordDocument('PRUEBA', fixture())));
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /<w:tbl>/); assert.match(xml, /w:tblHeader/); assert.match(xml, /w:orient="landscape"/);
  assert.match(xml, /w:top="1440"/); assert.match(xml, /w:firstLine="720"/); assert.match(xml, /w:hanging="720"/);
  assert.match(xml, /w:line="480"/); assert.match(xml, /w:jc w:val="both"/); assert.match(xml, /Times New Roman/);
  assert.match(xml, /RESUMEN ORIGINAL CONSERVADO/); assert.match(xml, /COMPARACIÓN ÍNTEGRA/);
  const header = await zip.file('word/header1.xml').async('string'); assert.match(header, /PAGE/);
});

test('PDF incluye tabla con paginación para una celda larga y fuentes Unicode incorporadas', async () => {
  const fontFiles = await Promise.all(['Regular','Bold','Italic','BoldItalic'].map(s => readFile(new URL(`../public/fonts/NotoSerif-${s}.ttf`, import.meta.url))));
  const sections = fixture();
  const table = sections.find(s => s.table); table.table[1][2] = 'Texto largo con α y β. '.repeat(600);
  const pdf = await createPdfDocument('PRUEBA DE TABLA LARGA', sections, { alignment: 'justify' }, fontFiles);
  assert.ok(pdf.getNumberOfPages() >= 5);
  assert.ok(pdf.output('arraybuffer').byteLength > 30000);
});
