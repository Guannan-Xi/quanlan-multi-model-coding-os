import { authed } from 'file:///C:/Users/XGN/feishu-direct/feishu-auth.mjs';

const query = process.argv.slice(2).join(' ').trim();
const docxToken = process.env.QUANLAN_PRODUCT_CATALOG_DOCX || 'HTBjdlm8yocN4ExUQPNcqgqHnDh';

if (!query) {
  throw new Error('Usage: node resolve_product_catalog.mjs <model_or_product_name>');
}

function norm(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[\s\-_–—()（）【】\[\]·&+，,。:：;；/\\]/g, '')
    .replace(/系列/g, '')
    .replace(/无线/g, '')
    .replace(/系统/g, '');
}

function splitEntries(raw) {
  const lines = raw.replace(/\r\n/g, '\n').split('\n').map(line => line.trim()).filter(Boolean);
  const entries = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\d+$/.test(line) && i + 2 < lines.length) {
      const window = lines.slice(i, Math.min(lines.length, i + 24)).join('\n');
      if (/产品名称|型号|说明|AR4|ARS|RSC|CNS|X8|A64|LSE|Kindling|C64R/i.test(window)) {
        entries.push({ index: line, text: window });
      }
    }
  }
  return entries;
}

const body = await authed(`/docx/v1/documents/${docxToken}/raw_content`, { method: 'GET' }, 'tenant');
const raw = body.data?.content || body.data?.raw_content || '';
const entries = splitEntries(raw);
const qn = norm(query);

const scored = entries.map(entry => {
  const textNorm = norm(entry.text);
  let score = 0;
  if (textNorm.includes(qn)) score += 10;
  for (const part of query.split(/[\s,，;；/\\]+/).filter(Boolean)) {
    const pn = norm(part);
    if (pn && textNorm.includes(pn)) score += Math.min(6, pn.length);
  }
  return { score, entry };
}).filter(item => item.score > 0)
  .sort((a, b) => b.score - a.score)
  .slice(0, 5);

console.log(JSON.stringify({
  query,
  catalog_docx_token: docxToken,
  matches: scored.map(item => ({
    score: item.score,
    excerpt: item.entry.text,
  })),
}, null, 2));
