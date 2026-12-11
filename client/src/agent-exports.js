import {
  Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell,
  WidthType, AlignmentType, Header, PageNumber, BorderStyle, PageOrientation, SectionType
} from 'docx';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { referenceParts, sourceSections } from './report-content.js';
export { articleReference, fieldNames, extractionSections, comparisonSections, integratedSections } from './report-content.js';

const FONT = 'Times New Roman';
const DOUBLE = { before: 0, after: 0, line: 480 };
const alignment = options => options.alignment === 'left' ? AlignmentType.LEFT : AlignmentType.JUSTIFIED;
const lines = text => String(text || '').split(/\n+/).filter(s => s.trim());

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function createWordDocument(title, sections, options = {}) {
  const header = () => new Header({ children: [new Paragraph({
    alignment: AlignmentType.RIGHT, children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 24 })]
  })] });
  const page = landscape => ({
    size: { width: 12240, height: 15840, orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
    margin: { top: 1440, right: 1440, bottom: 1440, left: 1440, header: 720, footer: 720 }
  });
  const section = (children, landscape = false) => ({
    properties: { type: SectionType.NEXT_PAGE, page: page(landscape) },
    headers: { default: header() }, children
  });
  const body = (text, opts = {}) => new Paragraph({
    alignment: alignment(options), spacing: DOUBLE, indent: { firstLine: 720 },
    children: [new TextRun({ text, font: FONT, size: 24 })], ...opts
  });
  const heading = (text, level = 1) => new Paragraph({
    heading: level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2,
    alignment: level === 1 ? AlignmentType.CENTER : AlignmentType.LEFT,
    spacing: DOUBLE, keepNext: true, indent: { firstLine: 0 },
    children: [new TextRun({ text, font: FONT, size: 24, bold: true, italics: level >= 3 })]
  });
  let current = [new Paragraph({ alignment: AlignmentType.CENTER, spacing: DOUBLE, keepNext: true,
    children: [new TextRun({ text: title, font: FONT, size: 24, bold: true })] })];
  const result = []; let tableNumber = 0;
  for (const s of sections) {
    if (s.table) {
      if (current.length) result.push(section(current));
      current = [];
      const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
      const rule = { style: BorderStyle.SINGLE, size: 6, color: '000000' };
      const widths = [2700, ...Array(s.table[0].length - 1).fill(10260 / (s.table[0].length - 1))];
      const widthsScaled = widths.map(v => Math.floor(v * 12960 / widths.reduce((a, b) => a + b, 0)));
      const children = [
        body('Tabla ' + (++tableNumber), { alignment: AlignmentType.LEFT, indent: { firstLine: 0 }, keepNext: true,
          children: [new TextRun({ text: 'Tabla ' + tableNumber, bold: true, font: FONT, size: 24 })] }),
        body(s.title, { alignment: AlignmentType.LEFT, indent: { firstLine: 0 }, keepNext: true,
          children: [new TextRun({ text: s.title, italics: true, font: FONT, size: 24 })] }),
        new Table({ width: { size: 12960, type: WidthType.DXA }, columnWidths: widthsScaled,
          borders: { top: rule, bottom: rule, left: none, right: none, insideHorizontal: none, insideVertical: none },
          rows: s.table.map((row, i) => new TableRow({ tableHeader: i === 0,
            children: row.map((value, col) => new TableCell({ width: { size: widthsScaled[col], type: WidthType.DXA },
              margins: { top: 100, bottom: 100, left: 100, right: 100 },
              borders: { top: none, bottom: i === 0 || i === s.table.length - 1 ? rule : none, left: none, right: none },
              children: [new Paragraph({ alignment: i === 0 ? AlignmentType.CENTER : AlignmentType.LEFT,
                spacing: { before: 0, after: 0, line: 240 },
                children: [new TextRun({ text: String(value), font: FONT, size: 20, bold: i === 0 })] })]
            }))
          }))
        }),
        body('Nota. ' + (s.note || 'Comparación de los datos extraídos de las fuentes seleccionadas.'),
          { alignment: AlignmentType.LEFT, indent: { firstLine: 0 } })
      ];
      result.push(section(children, true));
      continue;
    }
    if (s.kind === 'references') {
      if (current.length) result.push(section(current));
      current = [heading(s.title)];
      if (s.references) for (const a of s.references) current.push(new Paragraph({
        alignment: AlignmentType.LEFT, spacing: DOUBLE, indent: { left: 720, hanging: 720 },
        children: referenceParts(a).map(r => new TextRun({ ...r, font: FONT, size: 24 }))
      }));
      else for (const text of lines(s.text)) current.push(body(text, { alignment: AlignmentType.LEFT,
        indent: { left: 720, hanging: 720 } }));
      continue;
    }
    current.push(heading(s.title, s.level));
    for (const text of lines(s.text)) current.push(body(text, s.kind === 'quote'
      ? { indent: { left: 720, firstLine: 0 }, alignment: AlignmentType.LEFT }
      : s.kind === 'abstract' ? { indent: { firstLine: 0 } } : {}));
  }
  if (current.length) result.push(section(current));
  return new Document({ creator: 'Buscador académico', title, styles: { default: {
    document: { run: { font: FONT, size: 24, color: '000000' }, paragraph: { spacing: DOUBLE } },
    heading1: { run: { font: FONT, size: 24, bold: true, color: '000000' }, paragraph: { spacing: DOUBLE } },
    heading2: { run: { font: FONT, size: 24, bold: true, color: '000000' }, paragraph: { spacing: DOUBLE } }
  } }, sections: result });
}

let fontsPromise;
async function loadFonts() {
  if (!fontsPromise) fontsPromise = Promise.all(['Regular', 'Bold', 'Italic', 'BoldItalic'].map(async style => {
    const response = await fetch((import.meta.env?.BASE_URL || '/') + `fonts/NotoSerif-${style}.ttf`);
    if (!response.ok) throw new Error('No se pudo cargar la fuente del PDF. Intenta nuevamente.');
    return new Uint8Array(await response.arrayBuffer());
  })).catch(error => { fontsPromise = undefined; throw error; });
  return fontsPromise;
}
const base64 = bytes => {
  let result = '';
  for (let start = 0; start < bytes.length; start += 8192) result += String.fromCharCode(...bytes.subarray(start, start + 8192));
  return btoa(result);
};

export async function createPdfDocument(title, sections, options = {}, fontFiles) {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const fonts = fontFiles || await loadFonts();
  ['normal', 'bold', 'italic', 'bolditalic'].forEach((style, i) => {
    const file = `NotoSerif-${style}.ttf`;
    doc.addFileToVFS(file, base64(fonts[i])); doc.addFont(file, 'NotoSerif', style);
  });
  let y = 72, tableNumber = 0;
  const width = () => doc.internal.pageSize.getWidth() - 144;
  const bottom = () => doc.internal.pageSize.getHeight() - 72;
  const font = (size = 12, style = 'normal') => { doc.setFont('NotoSerif', style); doc.setFontSize(size); };
  const newPage = (landscape = false) => { doc.addPage('letter', landscape ? 'landscape' : 'portrait'); y = 72; };
  const ensure = height => { if (y + height > bottom()) newPage(doc.internal.pageSize.getWidth() > doc.internal.pageSize.getHeight()); };
  const wrap = (text, firstWidth, laterWidth = firstWidth) => {
    const result = []; let line = '', available = firstWidth;
    for (const word of String(text).split(/\s+/).filter(Boolean)) {
      if (doc.getTextWidth(line ? line + ' ' + word : word) <= available) { line = line ? line + ' ' + word : word; continue; }
      if (line) { result.push(line); available = laterWidth; }
      if (doc.getTextWidth(word) <= available) line = word;
      else {
        const parts = doc.splitTextToSize(word, available);
        result.push(...parts.slice(0, -1)); line = parts.at(-1) || ''; available = laterWidth;
      }
    }
    if (line) result.push(line);
    return result.length ? result : [''];
  };
  const drawLine = (text, x, baseline, available, justify = false) => {
    const words = text.split(' ');
    if (!justify || words.length < 2) { doc.text(text, x, baseline); return; }
    const gap = (available - words.reduce((sum, word) => sum + doc.getTextWidth(word), 0)) / (words.length - 1);
    let cursor = x;
    words.forEach(word => { doc.text(word, cursor, baseline); cursor += doc.getTextWidth(word) + gap; });
  };
  const paragraph = (text, kind = 'body') => {
    font();
    const quote = kind === 'quote', ref = kind === 'references', abstract = kind === 'abstract';
    const firstIndent = quote ? 36 : ref || abstract ? 0 : 36;
    const laterIndent = quote || ref ? 36 : 0;
    const rows = wrap(text, width() - firstIndent, width() - laterIndent);
    rows.forEach((line, i) => {
      ensure(24); const indent = i === 0 ? firstIndent : laterIndent;
      drawLine(line, 72 + indent, y + 12, width() - indent,
        options.alignment !== 'left' && !quote && !ref && i < rows.length - 1);
      y += 24;
    });
  };
  const referenceParagraph = article => {
    let x = 72, first = true;
    const nextLine = () => { y += 24; ensure(24); first = false; x = 108; };
    ensure(24);
    for (const part of referenceParts(article)) {
      font(12, part.italics ? 'italic' : 'normal');
      for (const token of part.text.match(/\s+|\S+/g) || []) {
        const available = width() - (first ? 0 : 36);
        if (x + doc.getTextWidth(token) > 72 + width() && x > (first ? 72 : 108)) nextLine();
        if (!token.trim() && x === (first ? 72 : 108)) continue;
        const chunks = doc.getTextWidth(token) > available ? doc.splitTextToSize(token, available) : [token];
        chunks.forEach((chunk, i) => {
          if (i) nextLine();
          font(12, part.italics ? 'italic' : 'normal'); doc.text(chunk, x, y + 12); x += doc.getTextWidth(chunk);
        });
      }
    }
    y += 24;
  };
  const heading = (text, level = 1) => {
    font(12, level >= 3 ? 'bolditalic' : 'bold'); const rows = wrap(text, width());
    ensure(rows.length * 24 + 48);
    for (const line of rows) { doc.text(line, level === 1 ? doc.internal.pageSize.getWidth() / 2 : 72, y + 12,
      { align: level === 1 ? 'center' : 'left' }); y += 24; }
  };
  const table = s => {
    newPage(true);
    const number = ++tableNumber;
    const fractions = [0.24, ...Array(s.table[0].length - 1).fill(0.76 / (s.table[0].length - 1))];
    const widths = fractions.map(v => width() * v);
    const label = continued => {
      font(12, 'bold'); doc.text(`Tabla ${number}${continued ? ' (continuación)' : ''}`, 72, y + 12); y += 24;
      font(12, 'italic'); for (const line of wrap(s.title, width())) { doc.text(line, 72, y + 12); y += 24; }
    };
    const rowLines = row => { font(10); return row.map((value, i) => wrap(value, widths[i] - 12)); };
    const draw = (cells, count, header = false) => {
      const height = count * 13 + 12; let x = 72;
      font(10, header ? 'bold' : 'normal');
      cells.forEach((rows, i) => { rows.forEach((line, j) => doc.text(line, x + 6, y + 15 + j * 13)); x += widths[i]; });
      y += height;
      if (header) doc.line(72, y, 72 + width(), y);
    };
    const start = continued => {
      label(continued); doc.setLineWidth(0.6); doc.line(72, y, 72 + width(), y);
      const cells = rowLines(s.table[0]); draw(cells, Math.max(...cells.map(c => c.length)), true);
    };
    start(false);
    for (const row of s.table.slice(1)) {
      const cells = rowLines(row); let offset = 0; const total = Math.max(...cells.map(c => c.length));
      const wholeHeight = total * 13 + 12;
      if (wholeHeight <= bottom() - 170 && y + wholeHeight > bottom()) { newPage(true); start(true); }
      while (offset < total) {
        let fit = Math.floor((bottom() - y - 12) / 13);
        if (fit < 1) { newPage(true); start(true); fit = Math.floor((bottom() - y - 12) / 13); }
        const count = Math.min(fit, total - offset);
        draw(cells.map(c => c.slice(offset, offset + count)), count); offset += count;
        if (offset < total) { newPage(true); start(true); }
      }
    }
    doc.line(72, y, 72 + width(), y); y += 12;
    paragraph('Nota. ' + (s.note || 'Datos extraídos de las fuentes seleccionadas.'), 'abstract');
    newPage();
  };
  heading(title);
  for (const s of sections) {
    if (s.table) { table(s); continue; }
    if (s.kind === 'references') {
      if (y > 72) newPage();
      heading(s.title);
      if (s.references) for (const article of s.references) referenceParagraph(article);
      else for (const text of lines(s.text)) paragraph(text, 'references');
      continue;
    }
    heading(s.title, s.level);
    for (const text of lines(s.text)) paragraph(text, s.kind);
  }
  // Page numbers continue across portrait and landscape pages.
  for (let i = 1; i <= doc.getNumberOfPages(); i++) {
    doc.setPage(i); font(); doc.text(String(i), doc.internal.pageSize.getWidth() - 72, 42, { align: 'right' });
  }
  doc.setProperties({ title, author: 'Buscador académico', subject: 'Informe integrado de fuentes y evidencia' });
  return doc;
}

export async function downloadDocument(title, sections, format, name, options = {}) {
  if (format === 'txt') {
    downloadBlob(new Blob([title + '\n\n' + sections.map(s => s.title + '\n' + s.text).join('\n\n')],
      { type: 'text/plain;charset=utf-8' }), name + '.txt'); return;
  }
  if (format === 'docx') {
    downloadBlob(await Packer.toBlob(createWordDocument(title, sections, options)), name + '.docx'); return;
  }
  const doc = await createPdfDocument(title, sections, options); doc.save(name + '.pdf');
}

export function downloadSources(articles, format) {
  if (format === 'xlsx') {
    const book = XLSX.utils.book_new();
    const rows = articles.map((a, i) => ({ N: i + 1, Título: a.titulo, Autores: (a.autores || []).join('; '),
      Año: a.anio, Revista: a.revista, DOI: a.doi, Enlace: a.doi ? 'https://doi.org/' + a.doi : '',
      Resumen: a.resumen || 'Sin resumen' }));
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), 'Artículos');
    XLSX.writeFile(book, 'agente-1-articulos.xlsx'); return;
  }
  return downloadDocument('Agente 1 Listado de artículos', sourceSections(articles), format, 'agente-1-articulos');
}


