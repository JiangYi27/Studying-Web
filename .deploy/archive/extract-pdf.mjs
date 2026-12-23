import fs from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function extract(pdfPath, outPath) {
  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const doc = await getDocument({ data }).promise;
  const out = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    // 按行聚类：y 坐标相近视为同一行，保持横向顺序
    const lines = [];
    let curY = null;
    let cur = [];
    for (const it of tc.items) {
      if (!it.str) continue;
      const y = Math.round(it.transform[5]);
      if (curY !== null && Math.abs(y - curY) > 2) {
        lines.push(cur.map((x) => x.str).join(' '));
        cur = [];
      }
      curY = y;
      cur.push(it);
    }
    if (cur.length) lines.push(cur.map((x) => x.str).join(' '));
    out.push(`\n===== PAGE ${i} =====\n${lines.join('\n')}`);
  }
  fs.writeFileSync(outPath, out.join(''), 'utf8');
  console.log('done', pdfPath, doc.numPages, 'pages ->', outPath);
}

(async () => {
  await extract('knowledge/词根词缀高频版.pdf', 'knowledge/_extract_词根词缀.txt');
  await extract('knowledge/写作口语高频短语.pdf', 'knowledge/_extract_写作口语.txt');
  process.exit(0);
})();