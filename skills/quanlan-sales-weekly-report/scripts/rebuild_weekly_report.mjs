import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  auditProgressParsing,
  collectProgressEntries,
  hasCommitmentSignal,
  isClosedStage,
  isCommittedOrLater,
  isLanmaoXiaowu,
  largeOrderDecision,
  latestCompletedSalesWeek,
  latestProgressEntry,
} from './weekly-report-rules.mjs';
import {
  applyProjectNumberAssignments,
  planProjectNumbers,
  verifyProjectNumberAssignments,
} from './project-numbering.mjs';

const APPLY = process.argv.includes('--apply');
const REFRESH = !process.argv.includes('--no-refresh');
const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_FEISHU_DIR = 'C:\\Users\\XGN\\feishu-direct';
const FEISHU_DIR = process.env.FEISHU_WORK_DIR || DEFAULT_FEISHU_DIR;
const CRM_CACHE = process.env.CRM_CACHE || path.join(FEISHU_DIR, 'tmp-crm-records-all.json');
const CRM_APP_TOKEN = process.env.CRM_APP_TOKEN || 'D8ADbYXk2a96PKslhWdcnKlAnKe';
const CRM_TABLE_ID = process.env.CRM_TABLE_ID || 'tbl3aE5zOQyC2fSb';
const DOC_ID = process.env.WEEKLY_REPORT_DOC_ID || 'GGgzdMCKgomo9bx39packzcVnVb';
const DEFAULT_WEEK = latestCompletedSalesWeek();
const WEEK_START = process.env.WEEK_START || DEFAULT_WEEK.start;
const WEEK_END = process.env.WEEK_END || DEFAULT_WEEK.end;
const WEEK_LABEL_DATE = process.env.WEEK_LABEL_DATE || DEFAULT_WEEK.label_date;
const FUNNEL_PREVIOUS_CUTOFF = process.env.FUNNEL_PREVIOUS_CUTOFF || addDays(WEEK_START, -1);
const FUNNEL_CURRENT_CUTOFF = process.env.FUNNEL_CURRENT_CUTOFF || WEEK_END;
const DEFAULT_TERMINAL_DATE = addDays(WEEK_START, -7);
const OUTPUT_DIR = process.env.WEEKLY_OUTPUT_DIR || path.join(process.cwd(), 'outputs');
const EXTERNAL_PROJECTS_PATH = process.env.EXTERNAL_PROJECTS_PATH
  || path.join(FEISHU_DIR, 'inputs', 'external-projects-pasted-text.txt');
const AUTH_MODE = process.env.FEISHU_AUTH_MODE || 'tenant';
const SHEET_AUTH_MODE = process.env.FEISHU_SHEET_AUTH_MODE || 'tenant';
const DEFAULT_TABLE_ROW_HEIGHT = 44; // Two lines at the current Feishu sheet font size.
const SECTION_HEADING = process.env.WEEKLY_REPORT_SECTION_HEADING || '';
let INSERT_INDEX = -1;

process.chdir(FEISHU_DIR);
const { authed } = await import(pathToFileURL(path.join(FEISHU_DIR, 'feishu-auth.mjs')).href);

const F = {
  no: '项目编号',
  name: '项目名称',
  stage: '当前阶段',
  budget: '【必填/可随时修改】【销售预测商机】客户预算',
  actual: '实际成交金额',
  weekly: '本周进展',
  history: '进展记录',
  need: '客户需求',
  start: '开始时间',
  update: '更新时间',
  closeDate: '成交\\关闭日期',
  product: '所属产品线',
  owner: '项目负责人',
  source: '客户来源',
  lostReason: '丢单原因',
  customerName: '【必填】客户信息（姓名）',
  customerInstitution: '【必填】客户信息（机构）',
};

const STAGE_ORDER = [
  '获取客户',
  '售前沟通（收集客户信息）',
  '售前沟通（收集需求）',
  '售前沟通（识别可销售产品类型）',
  '售前沟通（介绍产品）',
  '需求分析与异议处理（筛选核心需求与痛点）',
  '需求分析与异议处理（试用或DEMO）',
  '需求分析与异议处理（解决异议）',
  '需求分析与异议处理（提供报价）',
  '达成承诺（文字承诺）',
  '达成承诺（确认成交价格）',
  '达成承诺（签署合同）',
  '达成承诺（达成机构审批流程）',
  '完成销售（合同盖章）',
  '完成销售（交付及验收）',
  '回款与售后（回款）',
];

const LARGE_STAGE_ORDER = [
  '达成承诺（文字承诺）',
  '达成承诺（确认成交价格）',
  '达成承诺（达成机构审批流程）',
  '达成承诺（签署合同）',
  '完成销售（合同盖章）',
  '完成销售（交付及验收）',
  '回款与售后（回款）',
];

function textOf(value) {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean).join('\n');
  if (typeof value === 'object') {
    if ('text' in value) return String(value.text || '');
    if ('name' in value) return String(value.name || '');
    return Object.values(value).map(textOf).filter(Boolean).join(' ');
  }
  return '';
}

function clean(text) {
  return String(text || '')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

function amountOf(fields) {
  const actual = Number(textOf(fields[F.actual]).replace(/[^\d.]/g, ''));
  const budget = Number(textOf(fields[F.budget]).replace(/[^\d.]/g, ''));
  if (Number.isFinite(actual) && actual > 0) return actual;
  if (Number.isFinite(budget) && budget > 0) return budget;
  return 0;
}

function addDays(date, days) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function dateFromValue(value) {
  if (!value) return '';
  if (typeof value === 'number') return new Date(value + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const text = textOf(value);
  const m = text.match(/20\d{2}[-./年]?\d{1,2}[-./月]?\d{0,2}/);
  if (!m) return '';
  const digits = m[0].replace(/[^\d]/g, '');
  if (digits.length >= 8) return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  if (digits.length >= 6) return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-01`;
  return '';
}

function lines(text) {
  return clean(text).split('\n').filter(Boolean);
}

function weeklyEntries(fields) {
  return collectProgressEntries({
    weekly: textOf(fields[F.weekly]),
    history: textOf(fields[F.history]),
    start: WEEK_START,
    end: WEEK_END,
  });
}

function undatedProgressFallback(history, weekly) {
  const w = clean(weekly);
  if (w && !/本周暂无进展|本周无进展|暂无明确进展/.test(w)) return w;
  return lines(history).filter((line) => !/本周暂无进展|本周无进展|暂无明确进展/.test(line)).at(-1) || '';
}

function stageRank(stage, large = false) {
  const order = large ? LARGE_STAGE_ORDER : STAGE_ORDER;
  const exact = order.indexOf(stage);
  if (exact >= 0) return exact;
  if (/达成承诺/.test(stage)) return large ? 20 : 9;
  if (/完成销售/.test(stage)) return large ? 30 : 13;
  if (/回款与售后/.test(stage)) return large ? 40 : 15;
  if (/需求分析/.test(stage)) return 5;
  if (/售前沟通/.test(stage)) return 1;
  if (/获取客户/.test(stage)) return 0;
  return 99;
}

function textElement(content) {
  return { text_run: { content } };
}

function heading1(content, folded = false) {
  return { block_type: 3, heading1: { elements: [textElement(content)], style: { folded } } };
}

function heading2(content, folded = false) {
  return { block_type: 4, heading2: { elements: [textElement(content)], style: { folded } } };
}

function heading3(content, folded = false) {
  return { block_type: 5, heading3: { elements: [textElement(content)], style: { folded } } };
}

function heading4(content, folded = false) {
  return { block_type: 6, heading4: { elements: [textElement(content)], style: { folded } } };
}

function heading5(content, folded = false) {
  return { block_type: 7, heading5: { elements: [textElement(content)], style: { folded } } };
}

function paragraph(content, folded = false) {
  return { block_type: 2, text: { elements: [textElement(content)], style: { folded } } };
}

function bullet(content, folded = false) {
  return { block_type: 12, bullet: { elements: [textElement(content)], style: { folded } } };
}

function blockText(block) {
  const containers = [block.title, block.heading1, block.heading2, block.heading3, block.heading4, block.heading5, block.text, block.bullet, block.ordered];
  for (const c of containers) {
    if (c?.elements) return c.elements.map((e) => e.text_run?.content || '').join('');
  }
  return '';
}

function colName(index) {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function splitSheetToken(token) {
  const idx = String(token).lastIndexOf('_');
  if (idx <= 0) throw new Error(`Unexpected sheet token: ${token}`);
  return { spreadsheetToken: token.slice(0, idx), sheetId: token.slice(idx + 1) };
}

async function sleep(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function callWithRetry(fn) {
  let delay = 1200;
  for (let i = 0; i < 6; i += 1) {
    try {
      return await fn();
    } catch (error) {
      if (!/99991400|frequency limit|429/.test(String(error.message)) || i === 5) throw error;
      await sleep(delay);
      delay *= 2;
    }
  }
}

async function refreshCrm() {
  if (!REFRESH) return { refreshed: false };
  const script = path.join(FEISHU_DIR, 'tmp-fetch-crm-all.mjs');
  try {
    const result = spawnSync('node', [script], { cwd: FEISHU_DIR, encoding: 'utf8', timeout: 120000 });
    if (result.status !== 0) return { refreshed: false, error: result.stderr || result.stdout };
    return { refreshed: true, output: result.stdout.trim() };
  } catch (error) {
    return { refreshed: false, error: error.message };
  }
}

async function backfillProjectNumbers(assignments) {
  if (!assignments.length) return { applied: 0 };
  const records = assignments.map((assignment) => ({
    record_id: assignment.record_id,
    fields: { [F.no]: assignment.project_number },
  }));
  const chunkSize = 500;
  let applied = 0;
  for (let index = 0; index < records.length; index += chunkSize) {
    const chunk = records.slice(index, index + chunkSize);
    await callWithRetry(() => authed(
      `/bitable/v1/apps/${encodeURIComponent(CRM_APP_TOKEN)}/tables/${encodeURIComponent(CRM_TABLE_ID)}/records/batch_update`,
      { method: 'POST', body: JSON.stringify({ records: chunk }) },
      'tenant',
    ));
    applied += chunk.length;
  }
  return { applied };
}

async function fetchRootChildren() {
  const items = [];
  let pageToken = '';
  do {
    const query = new URLSearchParams({
      document_revision_id: '-1',
      page_size: '500',
      ...(pageToken ? { page_token: pageToken } : {}),
    });
    const body = await callWithRetry(() => authed(`/docx/v1/documents/${DOC_ID}/blocks/${DOC_ID}/children?${query}`, { method: 'GET' }, AUTH_MODE));
    items.push(...(body.data?.items || []));
    pageToken = body.data?.page_token || '';
  } while (pageToken);
  return items;
}

async function clearDocument(rootChildren) {
  if (!APPLY || !rootChildren.length) return null;
  await sleep(1200);
  return callWithRetry(() => authed(`/docx/v1/documents/${DOC_ID}/blocks/${DOC_ID}/children/batch_delete?document_revision_id=-1`, {
    method: 'DELETE',
    body: JSON.stringify({ start_index: 0, end_index: rootChildren.length }),
  }, AUTH_MODE));
}

async function insertBlocks(children, index = -1) {
  if (!APPLY || !children.length) return null;
  await sleep(1200);
  const targetIndex = INSERT_INDEX >= 0 ? INSERT_INDEX : index;
  const result = await callWithRetry(() => authed(`/docx/v1/documents/${DOC_ID}/blocks/${DOC_ID}/children?document_revision_id=-1`, {
    method: 'POST',
    body: JSON.stringify({ index: targetIndex, children }),
  }, AUTH_MODE));
  if (INSERT_INDEX >= 0) INSERT_INDEX += children.length;
  return result;
}

async function setDimension(spreadsheetToken, sheetId, majorDimension, startIndex, endIndex, props) {
  await sleep(180);
  return callWithRetry(() => authed(`/sheets/v2/spreadsheets/${spreadsheetToken}/dimension_range`, {
    method: 'PUT',
    body: JSON.stringify({
      dimension: { sheetId, majorDimension, startIndex, endIndex },
      dimensionProperties: props,
    }),
  }, SHEET_AUTH_MODE)).catch(() => null);
}

async function addDimensionRange(spreadsheetToken, sheetId, majorDimension, startIndex, endIndex) {
  await sleep(180);
  return callWithRetry(() => authed(`/sheets/v2/spreadsheets/${spreadsheetToken}/dimension_range`, {
    method: 'POST',
    body: JSON.stringify({
      dimension: { sheetId, majorDimension, length: endIndex - startIndex },
      inheritStyle: 'AFTER',
    }),
  }, SHEET_AUTH_MODE));
}

async function styleRange(spreadsheetToken, range, style) {
  await sleep(180);
  return callWithRetry(() => authed(`/sheets/v2/spreadsheets/${spreadsheetToken}/style`, {
    method: 'PUT',
    body: JSON.stringify({ appendStyle: { range, style: { clean: false, ...style } } }),
  }, SHEET_AUTH_MODE));
}

async function createSheet(values, widths, options = {}) {
  const rowCount = Math.min(Math.max(values.length, 3), 9);
  const columnCount = Math.max(...values.map((row) => row.length));
  const createColumnCount = Math.min(columnCount, 9);
  const created = await insertBlocks([{ block_type: 30, sheet: { row_size: rowCount, column_size: createColumnCount } }]);
  const sheetToken = created?.data?.children?.[0]?.sheet?.token;
  if (!sheetToken) throw new Error(`Cannot find sheet token: ${JSON.stringify(created)}`);
  const { spreadsheetToken, sheetId } = splitSheetToken(sheetToken);
  const lastCol = colName(columnCount - 1);

  await sleep(1200);
  if (values.length > rowCount) {
    await addDimensionRange(spreadsheetToken, sheetId, 'ROWS', rowCount, values.length);
  }
  if (columnCount > createColumnCount) {
    await addDimensionRange(spreadsheetToken, sheetId, 'COLUMNS', createColumnCount, columnCount);
  }
  await callWithRetry(() => authed(`/sheets/v2/spreadsheets/${spreadsheetToken}/values`, {
    method: 'PUT',
    body: JSON.stringify({ valueRange: { range: `${sheetId}!A1:${lastCol}${values.length}`, values } }),
  }, SHEET_AUTH_MODE));

  await styleRange(spreadsheetToken, `${sheetId}!A1:${lastCol}1`, {
    font: { bold: true, clean: false },
    backColor: '#E8F3FF',
    borderType: 'FULL_BORDER',
    borderColor: '#DADDE5',
  });
  await styleRange(spreadsheetToken, `${sheetId}!A1:${lastCol}${values.length}`, {
    borderType: 'FULL_BORDER',
    borderColor: '#DADDE5',
  });
  if (options.format === 'funnel') {
    await styleRange(spreadsheetToken, `${sheetId}!B2:D${values.length}`, { formatter: '0', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!E2:E${values.length}`, { formatter: '0.0%', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!F2:H${values.length}`, { formatter: '0.0', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!I2:I${values.length}`, { formatter: '0.0%', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!A2:I3`, { font: { bold: true, clean: false }, backColor: '#FFF7E6' });
  }
  if (options.format === 'funnelSummary') {
    await styleRange(spreadsheetToken, `${sheetId}!B2:B5`, { formatter: '0.0', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!D2:D5`, { formatter: '0.0', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!F2:F5`, { formatter: '0.0', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!C2:C4`, { formatter: '0.0%', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!E2:E4`, { formatter: '0.0%', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!G2:G5`, { formatter: '0.0%', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!B4:B4`, { formatter: '0.0%', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!D4:D4`, { formatter: '0.0%', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!F4:F4`, { formatter: '0.0%', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!A2:G5`, { borderType: 'FULL_BORDER', borderColor: '#DADDE5' });
    await styleRange(spreadsheetToken, `${sheetId}!A4:G5`, { font: { bold: true, clean: false }, backColor: '#F6FFED' });
  }
  if (options.format === 'funnelSummaryCount') {
    await styleRange(spreadsheetToken, `${sheetId}!B2:B5`, { formatter: '0', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!D2:D5`, { formatter: '0', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!F2:F5`, { formatter: '0', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!C2:C4`, { formatter: '0.0%', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!E2:E4`, { formatter: '0.0%', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!G2:G5`, { formatter: '0.0%', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!B4:B4`, { formatter: '0.0%', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!D4:D4`, { formatter: '0.0%', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!F4:F4`, { formatter: '0.0%', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!A2:G5`, { borderType: 'FULL_BORDER', borderColor: '#DADDE5' });
    await styleRange(spreadsheetToken, `${sheetId}!A4:G5`, { font: { bold: true, clean: false }, backColor: '#F6FFED' });
  }
  if (options.format === 'funnelSummaryWide') {
    const summaryStart = Math.max(values.length - 3, 3);
    await styleRange(spreadsheetToken, `${sheetId}!A1:M2`, { font: { bold: true, clean: false }, backColor: '#E8F3FF', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!D3:D${values.length}`, { formatter: '0', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!H3:H${values.length}`, { formatter: '0', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!L3:L${values.length}`, { formatter: '0', hAlign: 1 });
    await styleRange(spreadsheetToken, `${sheetId}!A3:M4`, { font: { bold: true, clean: false }, backColor: '#FFF7E6' });
    await styleRange(spreadsheetToken, `${sheetId}!A${summaryStart}:M${values.length}`, { font: { bold: true, clean: false }, backColor: '#F6FFED' });
  }
  if (options.format === 'largeOrder') {
    await styleRange(spreadsheetToken, `${sheetId}!D2:D${values.length}`, { hAlign: 1 });
  }

  for (let i = 0; i < widths.length; i += 1) {
    await setDimension(spreadsheetToken, sheetId, 'COLUMNS', i + 1, i + 1, { visible: true, fixedSize: widths[i] });
  }
  await setDimension(spreadsheetToken, sheetId, 'ROWS', 1, Math.min(values.length, 80), { visible: true, fixedSize: options.rowHeight || DEFAULT_TABLE_ROW_HEIGHT });
  if (options.hideLastColumn) {
    const last = columnCount - 1;
    await setDimension(spreadsheetToken, sheetId, 'COLUMNS', last + 1, last + 1, { hidden: true });
  }
  if (options.collapseFromRow && options.collapseFromRow <= values.length) {
    await setDimension(spreadsheetToken, sheetId, 'ROWS', options.collapseFromRow, values.length, { hidden: true });
  }
  return { sheetToken, spreadsheetToken, sheetId, range: `${sheetId}!A1:${lastCol}${values.length}` };
}

function splitSheetValues(values, maxRows = 9) {
  if (values.length <= maxRows) return [values];
  const header = values[0];
  const rows = values.slice(1);
  const chunkSize = Math.max(maxRows - 1, 1);
  const chunks = [];
  for (let i = 0; i < rows.length; i += chunkSize) {
    chunks.push([header, ...rows.slice(i, i + chunkSize)]);
  }
  return chunks;
}

function offsetFormulaRows(values, startDataIndex) {
  const offset = startDataIndex;
  if (!offset) return values;
  return values.map((row, rowIndex) => row.map((cell) => {
    if (!cell || typeof cell !== 'object' || cell.type !== 'formula') return cell;
    return { ...cell, text: cell.text.replace(/([A-Z]+)(\d+)/g, (_, col, n) => `${col}${Number(n) - offset}`) };
  }));
}

async function createSplitSheets({ values, widths, options = {}, writtenSheets, meta, headingForPart }) {
  const header = values[0];
  const rows = values.slice(1);
  const chunkSize = 8;
  const chunks = [];
  for (let i = 0; i < rows.length; i += chunkSize) {
    chunks.push([header, ...rows.slice(i, i + chunkSize)]);
  }
  if (!chunks.length) chunks.push(values);
  for (let i = 0; i < chunks.length; i += 1) {
    if (chunks.length > 1 && i > 0 && headingForPart) await insertBlocks([headingForPart(i + 1, chunks.length)]);
    const adjusted = offsetFormulaRows(chunks[i], i * chunkSize);
    writtenSheets.push({
      ...meta,
      part: chunks.length > 1 ? `${i + 1}/${chunks.length}` : undefined,
      part_count: chunks.length > 1 ? chunks.length : undefined,
      ...(await createSheet(adjusted, widths, options)),
    });
  }
}

function buildRecords(raw) {
  const records = (raw.items || []).map((record) => {
    const fields = record.fields || {};
    const rawWeekly = clean(textOf(fields[F.weekly]));
    const history = clean(textOf(fields[F.history]));
    const progressParsingAudit = auditProgressParsing({ weekly: rawWeekly, history });
    const progressEntries = weeklyEntries(fields);
    const weekly = progressEntries.map((entry) => entry.text).join('\n') || `${WEEK_LABEL_DATE} 本周暂无进展`;
    const latest = latestProgressEntry({ weekly: rawWeekly, history })?.text || undatedProgressFallback(history, rawWeekly);
    const stage = textOf(fields[F.stage]) || '未填写阶段';
    const closeDate = dateFromValue(fields[F.closeDate]);
    return {
      record_id: record.record_id,
      original_no: textOf(fields[F.no]),
      no: textOf(fields[F.no]),
      name: textOf(fields[F.name]),
      stage,
      amount: amountOf(fields),
      raw_weekly: rawWeekly,
      weekly,
      weekly_progress_entries: progressEntries,
      has_in_week_progress: progressEntries.length > 0,
      history,
      need: clean(textOf(fields[F.need])),
      product: textOf(fields[F.product]),
      owner: textOf(fields[F.owner]),
      source: textOf(fields[F.source]),
      lost_reason: clean(textOf(fields[F.lostReason])),
      customer_name: clean(textOf(fields[F.customerName])),
      customer_institution: clean(textOf(fields[F.customerInstitution])),
      start_date: dateFromValue(fields[F.start]),
      updated_date: dateFromValue(fields[F.update]),
      close_date: closeDate,
      latest,
      progress_parsing_audit: progressParsingAudit,
    };
  });
  return applyLatestProjectNumbers(records);
}

function parseExternalRows(text) {
  const rows = [];
  const re = /"([^"]+)"|([^\t\r\n]+)/g;
  const fields = [];
  let m;
  while ((m = re.exec(text)) !== null) fields.push((m[1] ?? m[2] ?? '').trim());
  for (let i = 0; i + 3 < fields.length; i += 4) {
    const name = fields[i];
    const amount = Number(String(fields[i + 1]).replace(/[^\d.]/g, ''));
    const paid = Number(String(fields[i + 2]).replace(/[^\d.]/g, '')) || 0;
    const history = clean(fields[i + 3]);
    if (!name || !Number.isFinite(amount)) continue;
    const signedOrReceivable = /已签合同|签署合同|签订合同|合同已签|合同盖章|已盖章|已回款|回款中|报销中|已交付设备|交付设备|准备交付设备/.test(history);
    const progressEntries = collectProgressEntries({ weekly: history, history: '', start: WEEK_START, end: WEEK_END });
    const latest = latestProgressEntry({ weekly: history, history: '' })?.text || undatedProgressFallback(history, '');
    rows.push({
      record_id: `external-${rows.length + 1}`,
      no: '外部补充',
      name: name.replace(/\s+/g, ' ').trim(),
      stage: paid > 0 || signedOrReceivable ? '完成销售（合同盖章）' : '达成承诺（文字承诺）',
      amount,
      weekly: progressEntries.map((entry) => entry.text).join('\n') || latest,
      weekly_progress_entries: progressEntries,
      has_in_week_progress: progressEntries.length > 0,
      history,
      need: '',
      product: inferProduct(name),
      owner: '',
      source: '外部补充',
      start_date: dateFromValue(history) || WEEK_START,
      updated_date: '',
      close_date: paid > 0 || signedOrReceivable ? (dateFromValue(history) || DEFAULT_TERMINAL_DATE) : '',
      latest,
      external: true,
      paid,
    });
  }
  return rows;
}

async function loadExternalRecords(existingRecords) {
  const existingText = existingRecords.map((row) => row.name).join('\n');
  const text = await fs.readFile(EXTERNAL_PROJECTS_PATH, 'utf8').catch(() => '');
  const parsed = parseExternalRows(text);
  const manual = process.env.INCLUDE_LEGACY_EXTERNAL === '1' ? [{
    record_id: 'external-manual-linchengyu',
    no: '外部补充',
    name: '电子科技大学尧德中团队 - 林诚育 - RSC-64RS - 18万',
    stage: '达成承诺（文字承诺）',
    amount: 18,
    weekly: '2026-05-29 客户收到试用样机，已提交采购申请；若试用无问题，后续无需招标。',
    history: '2026-04-25 客户通过自媒体了解全澜，咨询闭环刺激相关产品；需求为 12Hz 闭环刺激，预算充足。\n2026-05-15 客户决定采购，设备试用和采购流程同步推进，今年先采购 1 台。\n2026-05-22 准备设备和使用文档，预计寄出。\n2026-05-29 客户收到试用样机，已提交采购申请；若试用无问题，后续无需招标。',
    need: 'RSC-64RS 闭环刺激，12Hz 闭环调控。',
    product: 'RSC-64RS',
    owner: '',
    source: '外部补充',
    start_date: '2026-04-25',
    updated_date: '',
    close_date: '',
    latest: '2026-05-29 客户收到试用样机，已提交采购申请；若试用无问题，后续无需招标。',
    external: true,
    paid: 0,
  }] : [];
  return [...manual, ...parsed]
    .filter((row) => row.amount > 10 && hasCommitmentSignal([row.weekly, row.history, row.latest].join('\n')))
    .filter((row, index, all) => all.findIndex((x) => normalizeProjectName(x.name) === normalizeProjectName(row.name)) === index)
    .filter((row) => !existingText.includes(row.name) && !existingText.includes(row.name.replace(/ - 18万$/, '')));
}

function normalizeProjectName(name) {
  return String(name || '').replace(/【[^】]+】/g, '').replace(/\s+/g, '').replace(/[，,。.\-—_()（）]/g, '').toLowerCase();
}

function recordFreshness(row) {
  return [row.updated_date || '', row.start_date || '', row.record_id || ''].join('|');
}

function applyLatestProjectNumbers(records) {
  const latestByProject = new Map();
  for (const row of records) {
    const key = normalizeProjectName(row.name);
    if (!key || !row.no || row.no === '外部补充') continue;
    const existing = latestByProject.get(key);
    if (!existing || recordFreshness(row) > existing.freshness) {
      latestByProject.set(key, { no: row.no, freshness: recordFreshness(row) });
    }
  }
  return records.map((row) => {
    const latest = latestByProject.get(normalizeProjectName(row.name));
    if (!latest || row.no === latest.no) return row;
    return { ...row, no: latest.no, latest_no: latest.no };
  });
}

function groupByStage(rows) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.stage)) groups.set(row.stage, []);
    groups.get(row.stage).push(row);
  }
  return [...groups.entries()].sort(([a], [b]) => stageRank(a, true) - stageRank(b, true) || a.localeCompare(b));
}

function largeOrderCategory(stage) {
  if (/^完成销售|^回款与售后/.test(stage)) return '待回款';
  return '待成交';
}

function groupLargeOrders(rows) {
  const categories = new Map([
    ['待成交', []],
    ['待回款', []],
  ]);
  for (const row of rows) {
    categories.get(largeOrderCategory(row.stage)).push(row);
  }
  return [...categories.entries()]
    .filter(([, items]) => items.length)
    .map(([category, items]) => ({
      category,
      rows: items,
      total: Number(items.reduce((sum, row) => sum + row.amount, 0).toFixed(2)),
      predicted80: category === '待成交' ? Number((items.reduce((sum, row) => sum + row.amount, 0) * 0.8).toFixed(2)) : null,
      stages: groupByStage(items),
    }));
}

function activeFunnelRows(records) {
  return records.filter((row) => !isClosedStage(row.stage));
}

function sumRows(rows) {
  return {
    count: rows.length,
    amount: Number(rows.reduce((sum, row) => sum + row.amount, 0).toFixed(2)),
  };
}

function stageMap(records) {
  const stages = new Map();
  for (const row of records) {
    if (!stages.has(row.stage)) stages.set(row.stage, { count: 0, amount: 0 });
    const item = stages.get(row.stage);
    item.count += 1;
    item.amount += row.amount;
  }
  return stages;
}

function weekNewRows(records) {
  return records.filter((row) => {
    if (row.start_date < WEEK_START || row.start_date > WEEK_END) return false;
    const terminatedBeforeWeek = isLostStage(row.stage)
      && row.close_date
      && row.close_date < WEEK_START;
    return !terminatedBeforeWeek;
  });
}

function startedByRows(records, cutoff) {
  return records.filter((row) => row.start_date && row.start_date <= cutoff);
}

const FUNNEL_STAGE_ORDER = [
  ...STAGE_ORDER,
  '关闭（客户选择竞对或未采购）',
  '关闭（已回款）',
];

function statsFor(records, predicate = () => true) {
  return sumRows(records.filter(predicate));
}

function statsForStage(map, stage) {
  return map.get(stage) || { count: 0, amount: 0 };
}

function otherStageStats(records) {
  const known = new Set(FUNNEL_STAGE_ORDER);
  return sumRows(records.filter((row) => !known.has(row.stage)));
}

function funnelFormulaRows(rowCount) {
  const rows = [];
  for (let row = 2; row <= rowCount; row += 1) {
    rows.push({
      countDiff: formula(`=B${row}-C${row}`),
      countRatio: formula(`=IF(C${row}=0,"",D${row}/C${row})`),
      amountDiff: formula(`=ROUND(F${row}-G${row},2)`),
      amountRatio: formula(`=IF(G${row}=0,"",H${row}/G${row})`),
    });
  }
  return rows;
}

function formula(text) {
  return { type: 'formula', text };
}

function isWonStage(stage) {
  return /^完成销售/.test(stage) || /^回款与售后/.test(stage) || stage === '关闭（已回款）';
}

function isLostStage(stage) {
  return stage === '关闭（客户选择竞对或未采购）';
}

function stageAtCutoff(row, cutoff) {
  if ((isClosedStage(row.stage) || isWonStage(row.stage)) && row.close_date && row.close_date > cutoff) {
    return '成交/关闭前（未细分）';
  }
  return row.stage;
}

function recordsAtCutoff(records, cutoff) {
  return startedByRows(records, cutoff).map((row) => ({
    ...row,
    stage: stageAtCutoff(row, cutoff),
  }));
}

function isPendingStage(stage) {
  return !isClosedStage(stage) && !isWonStage(stage);
}

function funnelSummaryStats(records) {
  const won = statsFor(records, (row) => isWonStage(row.stage));
  const pending = statsFor(records, (row) => isPendingStage(row.stage));
  const lost = statsFor(records, (row) => isLostStage(row.stage));
  return { won, pending, lost };
}

function funnelSummaryBase(records) {
  const previousRecords = recordsAtCutoff(records, FUNNEL_PREVIOUS_CUTOFF);
  const currentRecords = recordsAtCutoff(records, FUNNEL_CURRENT_CUTOFF);
  const current = funnelSummaryStats(currentRecords);
  const previous = funnelSummaryStats(previousRecords);
  return { current, previous };
}

function funnelRows(records) {
  const previousRecords = recordsAtCutoff(records, FUNNEL_PREVIOUS_CUTOFF);
  const currentRecords = recordsAtCutoff(records, FUNNEL_CURRENT_CUTOFF);
  const previous = stageMap(previousRecords);
  const current = stageMap(currentRecords);
  const { current: summaryCurrent, previous: summaryPrevious } = funnelSummaryBase(records);
  const baseRows = [
    {
      stage: '总计（不含已关闭）',
      curr: statsFor(currentRecords, (row) => !isClosedStage(row.stage)),
      prev: statsFor(previousRecords, (row) => !isClosedStage(row.stage)),
    },
    {
      stage: '总计（含已关闭）',
      curr: statsFor(currentRecords),
      prev: statsFor(previousRecords),
    },
    ...FUNNEL_STAGE_ORDER.map((stage) => ({
      stage,
      curr: statsForStage(current, stage),
      prev: statsForStage(previous, stage),
    })),
    {
      stage: '未显示/其他阶段（图中仅数量轴可见）',
      curr: otherStageStats(currentRecords),
      prev: otherStageStats(previousRecords),
    },
  ];
  const totalRow = 4;
  const stageRows = baseRows.map((row, index) => {
    const sheetRow = index + 3;
    return [
      row.stage,
      row.curr.amount,
      formula(`=IF(B${totalRow}=0,"",B${sheetRow}/B${totalRow})`),
      row.curr.count,
      formula(`=IF(D${totalRow}=0,"",D${sheetRow}/D${totalRow})`),
      row.prev.amount,
      formula(`=IF(F${totalRow}=0,"",F${sheetRow}/F${totalRow})`),
      row.prev.count,
      formula(`=IF(H${totalRow}=0,"",H${sheetRow}/H${totalRow})`),
      formula(`=ROUND(B${sheetRow}-F${sheetRow},2)`),
      formula(`=IF(F${sheetRow}=0,"",J${sheetRow}/F${sheetRow})`),
      formula(`=D${sheetRow}-H${sheetRow}`),
      formula(`=IF(H${sheetRow}=0,"",L${sheetRow}/H${sheetRow})`),
    ];
  });
  const summaryStart = stageRows.length + 3;
  const wonRow = summaryStart;
  const pendingRow = summaryStart + 1;
  const conversionRow = summaryStart + 2;
  const forecastRow = summaryStart + 3;
  return [
    ['', '本周', '', '', '', '上周', '', '', '', '变化', '', '', ''],
    ['阶段', '线索价值', '百分比（%）', '项目数', '百分比（%）', '线索价值', '百分比（%）', '项目数', '百分比（%）', '线索价值', '线索价值环比（%）', '项目数', '项目数环比（%）'],
    ...stageRows,
    ['成交', summaryCurrent.won.amount, formula(`=IF(SUM(B${wonRow}:B${pendingRow})=0,"",B${wonRow}/SUM(B${wonRow}:B${pendingRow}))`), summaryCurrent.won.count, formula(`=IF(SUM(D${wonRow}:D${pendingRow})=0,"",D${wonRow}/SUM(D${wonRow}:D${pendingRow}))`), summaryPrevious.won.amount, formula(`=IF(SUM(F${wonRow}:F${pendingRow})=0,"",F${wonRow}/SUM(F${wonRow}:F${pendingRow}))`), summaryPrevious.won.count, formula(`=IF(SUM(H${wonRow}:H${pendingRow})=0,"",H${wonRow}/SUM(H${wonRow}:H${pendingRow}))`), formula(`=ROUND(B${wonRow}-F${wonRow},2)`), formula(`=IF(F${wonRow}=0,"",J${wonRow}/F${wonRow})`), formula(`=D${wonRow}-H${wonRow}`), formula(`=IF(H${wonRow}=0,"",L${wonRow}/H${wonRow})`)],
    ['待成交', summaryCurrent.pending.amount, formula(`=IF(SUM(B${wonRow}:B${pendingRow})=0,"",B${pendingRow}/SUM(B${wonRow}:B${pendingRow}))`), summaryCurrent.pending.count, formula(`=IF(SUM(D${wonRow}:D${pendingRow})=0,"",D${pendingRow}/SUM(D${wonRow}:D${pendingRow}))`), summaryPrevious.pending.amount, formula(`=IF(SUM(F${wonRow}:F${pendingRow})=0,"",F${pendingRow}/SUM(F${wonRow}:F${pendingRow}))`), summaryPrevious.pending.count, formula(`=IF(SUM(H${wonRow}:H${pendingRow})=0,"",H${pendingRow}/SUM(H${wonRow}:H${pendingRow}))`), formula(`=ROUND(B${pendingRow}-F${pendingRow},2)`), formula(`=IF(F${pendingRow}=0,"",J${pendingRow}/F${pendingRow})`), formula(`=D${pendingRow}-H${pendingRow}`), formula(`=IF(H${pendingRow}=0,"",L${pendingRow}/H${pendingRow})`)],
    ['转化率', formula(`=IF(${summaryCurrent.won.amount}+${summaryCurrent.lost.amount}=0,"",${summaryCurrent.won.amount}/(${summaryCurrent.won.amount}+${summaryCurrent.lost.amount}))`), '', '', '', formula(`=IF(${summaryPrevious.won.amount}+${summaryPrevious.lost.amount}=0,"",${summaryPrevious.won.amount}/(${summaryPrevious.won.amount}+${summaryPrevious.lost.amount}))`), '', '', '', formula(`=B${conversionRow}-F${conversionRow}`), '', '', ''],
    ['预计成交', formula(`=ROUND(B${pendingRow}*B${conversionRow},2)`), '', formula(`=ROUND(D${pendingRow}*D${conversionRow},0)`), '', formula(`=ROUND(F${pendingRow}*F${conversionRow},2)`), '', formula(`=ROUND(H${pendingRow}*H${conversionRow},0)`), '', formula(`=ROUND(B${forecastRow}-F${forecastRow},2)`), formula(`=IF(F${forecastRow}=0,"",J${forecastRow}/F${forecastRow})`), formula(`=D${forecastRow}-H${forecastRow}`), formula(`=IF(H${forecastRow}=0,"",L${forecastRow}/H${forecastRow})`)],
  ];
}

function funnelDisplayRows(rows) {
  const output = rows.map((row) => [...row]);
  const decimal = (value) => Number(Number(value || 0).toFixed(1));
  const integer = (value) => Math.round(Number(value || 0));
  const percent = (numerator, denominator) => denominator ? Number((numerator / denominator * 100).toFixed(1)) : '';
  const totalRow = rows[3];

  const formatDataRow = (index, currentAmountTotal, currentCountTotal, previousAmountTotal, previousCountTotal) => {
    const row = rows[index];
    const currentAmount = Number(row[1] || 0);
    const currentCount = Number(row[3] || 0);
    const previousAmount = Number(row[5] || 0);
    const previousCount = Number(row[7] || 0);
    const amountChange = currentAmount - previousAmount;
    const countChange = currentCount - previousCount;
    output[index] = [
      row[0], decimal(currentAmount), percent(currentAmount, currentAmountTotal), integer(currentCount), percent(currentCount, currentCountTotal),
      decimal(previousAmount), percent(previousAmount, previousAmountTotal), integer(previousCount), percent(previousCount, previousCountTotal),
      decimal(amountChange), percent(amountChange, previousAmount), integer(countChange), percent(countChange, previousCount),
    ];
  };

  for (let index = 2; index < rows.length - 4; index += 1) {
    formatDataRow(index, Number(totalRow[1]), Number(totalRow[3]), Number(totalRow[5]), Number(totalRow[7]));
  }
  const wonIndex = rows.length - 4;
  const pendingIndex = rows.length - 3;
  const conversionIndex = rows.length - 2;
  const forecastIndex = rows.length - 1;
  const currentAmountTotal = Number(rows[wonIndex][1]) + Number(rows[pendingIndex][1]);
  const currentCountTotal = Number(rows[wonIndex][3]) + Number(rows[pendingIndex][3]);
  const previousAmountTotal = Number(rows[wonIndex][5]) + Number(rows[pendingIndex][5]);
  const previousCountTotal = Number(rows[wonIndex][7]) + Number(rows[pendingIndex][7]);
  formatDataRow(wonIndex, currentAmountTotal, currentCountTotal, previousAmountTotal, previousCountTotal);
  formatDataRow(pendingIndex, currentAmountTotal, currentCountTotal, previousAmountTotal, previousCountTotal);

  const lostIndex = rows.findIndex((row) => row[0] === '关闭（客户选择竞对或未采购）');
  const currentConversion = Number(rows[wonIndex][1]) / (Number(rows[wonIndex][1]) + Number(rows[lostIndex][1]));
  const previousConversion = Number(rows[wonIndex][5]) / (Number(rows[wonIndex][5]) + Number(rows[lostIndex][5]));
  output[conversionIndex] = ['转化率', Number((currentConversion * 100).toFixed(1)), '', '', '', Number((previousConversion * 100).toFixed(1)), '', '', '', Number(((currentConversion - previousConversion) * 100).toFixed(1)), '', '', ''];
  const currentForecast = Number(rows[pendingIndex][1]) * currentConversion;
  const previousForecast = Number(rows[pendingIndex][5]) * previousConversion;
  const currentForecastCount = Math.round(Number(rows[pendingIndex][3]) * currentConversion);
  const previousForecastCount = Math.round(Number(rows[pendingIndex][7]) * previousConversion);
  output[forecastIndex] = ['预计成交', decimal(currentForecast), '', integer(currentForecastCount), '', decimal(previousForecast), '', integer(previousForecastCount), '', decimal(currentForecast - previousForecast), percent(currentForecast - previousForecast, previousForecast), integer(currentForecastCount - previousForecastCount), percent(currentForecastCount - previousForecastCount, previousForecastCount)];
  return output;
}

function legacyFunnelRows(previousRecords, currentRecords) {
  const previous = stageMap(previousRecords);
  const current = stageMap(currentRecords);
  const added = stageMap(weekNewRows(currentRecords));
  const stages = [...new Set([...previous.keys(), ...current.keys(), ...added.keys()])]
    .sort((a, b) => stageRank(a) - stageRank(b) || a.localeCompare(b));
  return [
    ['当前阶段', '上周项目数', '上周预计金额（万）', '本周项目数', '本周预计金额（万）', '本周新增项目数', '本周新增金额（万）', '说明'],
    ...stages.map((stage) => {
      const prev = previous.get(stage) || { count: 0, amount: 0 };
      const curr = current.get(stage) || { count: 0, amount: 0 };
      const add = added.get(stage) || { count: 0, amount: 0 };
      return [
        stage,
        prev.count,
        Number(prev.amount.toFixed(2)),
        curr.count,
        Number(curr.amount.toFixed(2)),
        add.count,
        Number(add.amount.toFixed(2)),
        stageSummary(stage),
      ];
    }),
  ];
}

function stageSummary(stage) {
  if (/达成承诺/.test(stage)) return '已进入成交确认、合同或机构审批推进';
  if (/完成销售/.test(stage)) return '已成交，重点推进交付、验收和回款条件';
  if (/回款与售后/.test(stage)) return '以回款跟进和售后支持为主';
  if (/需求分析/.test(stage)) return '围绕报价、试用、异议和核心需求确认推进';
  if (/售前沟通/.test(stage)) return '处于客户信息、需求和产品匹配沟通阶段';
  if (/获取客户/.test(stage)) return '早期线索，需进一步确认客户需求和预算';
  return '待进一步规范阶段';
}

function reasonSentence(text) {
  const source = clean(text);
  const sourceLines = lines(source).filter((item) => !/本周暂无进展|暂无明确进展/.test(item));
  const line = sourceLines
    .reverse()
    .find((item) => /关闭|竞对|未采购|不采购|暂不|取消|预算|价格|无回复|未回复|放弃|暂停|搁置|不考虑|选择|已回款/.test(item))
    || '';
  return line
    .replace(/^20\d{2}[-./年]?\d{1,2}[-./月]?\d{0,2}[日]?\s*[-:：]?\s*/, '')
    .replace(/\s+/g, ' ')
    .slice(0, 80)
    || 'CRM 暂未记录明确关闭原因';
}

function closedProjectSummaries(records) {
  return records
    .filter((row) => isLostStage(row.stage))
    .filter((row) => row.close_date >= WEEK_START && row.close_date <= WEEK_END)
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
    .slice(0, 8)
    .map((row) => {
      const product = productFamily(row.product || inferProduct(row.name)) || '未填写产品';
      const reason = reasonSentence([row.weekly, row.history, row.latest].join('\n'));
      return `${row.name || '未填写客户'}，${row.amount || 0} 万，${product}，关闭原因：${reason}`;
    });
}

function closedFunnelNote(records) {
  const newRows = weekNewRows(records);
  const closedRows = records
    .filter((row) => isLostStage(row.stage))
    .filter((row) => row.close_date >= WEEK_START && row.close_date <= WEEK_END);
  const newCount = newRows.length;
  const newAmount = Number(newRows.reduce((sum, r) => sum + r.amount, 0).toFixed(2));
  const closedCount = closedRows.length;
  const closedAmount = Number(closedRows.reduce((sum, r) => sum + r.amount, 0).toFixed(2));
  const netCount = newCount - closedCount;
  const netAmount = Number((newAmount - closedAmount).toFixed(2));

  const items = closedRows
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
    .slice(0, 8)
    .map((row) => {
      const product = productFamily(row.product || inferProduct(row.name)) || '未填写产品';
      const reason = reasonSentence([row.weekly, row.history, row.latest].join('\n'));
      return `${row.name || '未填写客户'}，${row.amount || 0} 万，${product}，关闭原因：${reason}`;
    });
  
  const summary = `本周新增 ${newCount} 个项目（${newAmount} 万），关闭 ${closedCount} 个项目（${closedAmount} 万），净增 ${netCount} 个项目（${netAmount} 万）。`;
  if (!items.length) return `${summary}大额订单进展已排除关闭项目。`;
  return `${summary}本周关闭项目简述：${items.join('；')}。大额订单进展已排除关闭项目。`;
}

function weekActiveRows(records) {
  return records.filter((row) => row.weekly && !/本周暂无进展|暂无明确进展/.test(row.weekly));
}

function hasWeeklyProgress(row) {
  return Boolean(row.weekly && !/本周暂无进展|暂无明确进展/.test(row.weekly));
}

function labelOf(value, fallback = '未填写') {
  const label = clean(value).replace(/\n+/g, '/').replace(/\s*\/\s*/g, '/').trim();
  return label || fallback;
}

function groupStats(rows, keyFn) {
  const groups = new Map();
  for (const row of rows) {
    const key = labelOf(keyFn(row));
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return [...groups.entries()]
    .map(([key, group]) => ({ key, rows: group, ...sumRows(group) }))
    .sort((a, b) => b.amount - a.amount || b.count - a.count || a.key.localeCompare(b.key));
}

function groupSentence(stats, label, max = 5) {
  if (!stats.length) return `${label}暂无可统计数据。`;
  const parts = stats.slice(0, max).map((item) => {
    return `${item.key} ${item.count} 个、约 ${item.amount.toFixed(2)} 万`;
  });
  return `${label}${parts.join('；')}。`;
}

function dealerOf(row) {
  const match = String(row.name || '').match(/^【([^】]+)】/);
  if (match) return match[1];
  return row.source || '未填写';
}

function topLabels(stats, max = 3) {
  return stats
    .filter((item) => item.key !== '未填写')
    .slice(0, max)
    .map((item) => item.key)
    .join('、');
}

function compactStats(stats, max = 3) {
  if (!stats.length) return '暂无可统计数据';
  return stats.slice(0, max)
    .map((item) => `${item.key} ${item.count} 个、约 ${item.amount.toFixed(2)} 万`)
    .join('；');
}

function stageBucket(row) {
  if (/售前沟通|获取客户/.test(row.stage)) return '早期沟通';
  if (/需求分析与异议处理/.test(row.stage)) return '需求推进';
  if (/达成承诺/.test(row.stage)) return '承诺成交';
  if (/完成销售|回款与售后/.test(row.stage)) return '销售交付';
  if (/关闭/.test(row.stage)) return '已关闭';
  return '其他';
}

function conciseProgress(row) {
  const source = row.weekly && !/本周暂无进展/.test(row.weekly) ? row.weekly : row.latest;
  const lines = String(source || '暂无明确进展')
    .split(/\r?\n/)
    .map((line) => line
      .replace(/^\s*(?:20\d{6}|(?:20)?\d{2}[./-]\d{1,2}[./-]\d{1,2})\s*[-：:]?\s*/, '')
      .replace(/^\s*本周进展\s*[：:]?\s*/, '')
      .trim())
    .filter(Boolean);
  const text = (lines.at(-1) || '暂无明确进展')
    .replace(/[；。]+$/, '');
  return text || '暂无明确进展';
}

const WEEKLY_NEW_PROJECT_INTRO = new Map([
  ['20260713005', { customer: '深圳琴江科技', institution: '中山大学深圳柔性电子学院', progress: '已提交脑机接口项目参数和报价，等待项目申报推进' }],
  ['20260716004', { customer: '安徽天天好睡眠', institution: '蚌埠二附院睡眠科', progress: '客户已带走 3 套 X8 试用，并提出结合刺激产品及标志物分析需求' }],
  ['20260715003', { customer: '瑞沃德', institution: '海南大学生物医学工程学院', progress: '经销商正在推广，项目周期待确认' }],
  ['20260714003', { customer: '瑞沃德', institution: '加州理工大学 David Anderson 实验室', progress: '客户已明确采购意向，计划下周一进行线上 Demo' }],
  ['20260712004', { customer: '欣软', institution: '西藏自治区医院', progress: '正在开展产品挂网调研' }],
  ['20260715002', { customer: '南宁磐泰', institution: '桂林市荔浦市人民医院睡眠中心', progress: '渠道商正在收集项目论证资料' }],
]);

function newProjectIntroduction(row) {
  const preset = WEEKLY_NEW_PROJECT_INTRO.get(row.no) || {};
  const bracketCustomer = row.name.match(/^[【［[]([^】］\]]+)[】］\]]/)?.[1];
  return {
    customer: preset.customer || row.customer_name || bracketCustomer || '未填写',
    institution: preset.institution || row.customer_institution || '未填写',
    progress: preset.progress || conciseProgress(row),
  };
}

function buildNewAnalysis(records) {
  const added = weekNewRows(records);
  const addedAmount = Number(added.reduce((sum, row) => sum + row.amount, 0).toFixed(2));
  const closed = records
    .filter((row) => isLostStage(row.stage))
    .filter((row) => row.close_date >= WEEK_START && row.close_date <= WEEK_END)
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
  const closedAmount = Number(closed.reduce((sum, row) => sum + row.amount, 0).toFixed(2));
  const previousOpen = statsFor(recordsAtCutoff(records, FUNNEL_PREVIOUS_CUTOFF), (row) => !isClosedStage(row.stage));
  const currentOpen = statsFor(recordsAtCutoff(records, FUNNEL_CURRENT_CUTOFF), (row) => !isClosedStage(row.stage));
  const openCountChange = currentOpen.count - previousOpen.count;
  const openAmountChange = Number((currentOpen.amount - previousOpen.amount).toFixed(1));
  const countChangeText = openCountChange === 0
    ? '项目数与上周持平'
    : `项目数较上周${openCountChange > 0 ? '增加' : '减少'} ${Math.abs(openCountChange)} 个`;
  const amountChangeText = openAmountChange === 0
    ? '线索价值与上周持平'
    : `线索价值${openAmountChange > 0 ? '增加' : '减少'} ${Math.abs(openAmountChange).toFixed(1)} 万`;
  const products = groupStats(added, (row) => productFamily(row.product || inferProduct(row.name)));
  const owners = groupStats(added, (row) => row.owner);
  const stages = groupStats(added, stageBucket);
  const sources = groupStats(added, dealerOf);
  const mainProducts = topLabels(products, 4) || '科研设备和脑电采集方向';
  const largeAdded = added
    .filter((row) => row.amount >= 10)
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
  const largeClosed = closed.filter((row) => row.amount > 10);
  const largeAddedText = largeAdded.length
    ? largeAdded.map((row, index) => {
      const intro = newProjectIntroduction(row);
      return `${index + 1}. 客户：${intro.customer}；客户机构：${intro.institution}；金额：${row.amount.toFixed(1)} 万；当前进展：${intro.progress}；负责人：${String(row.owner || '未填写').trim().replace(/\s+/g, '/')}`;
    }).join('\n')
    : '无';
  const largeClosedText = largeClosed.length
    ? largeClosed.map((row) => `${row.name}（${row.amount.toFixed(1)} 万，${row.lost_reason || reasonSentence([row.weekly, row.history, row.latest].join('\n'))}）`).join('；')
    : '无';
  return [
    `【总体】本周未关闭线索池 ${currentOpen.count} 个，线索价值 ${currentOpen.amount.toFixed(1)} 万；${countChangeText}，${amountChangeText}。本周新增销售线索 ${added.length} 个（${addedAmount.toFixed(1)} 万），未成交关闭 ${closed.length} 个（${closedAmount.toFixed(1)} 万）。`,
    `【大额新增】${largeAdded.length} 个，合计 ${largeAdded.reduce((sum, row) => sum + row.amount, 0).toFixed(1)} 万：\n${largeAddedText}`,
    `【大额关闭】${largeClosed.length} 个，合计 ${largeClosed.reduce((sum, row) => sum + row.amount, 0).toFixed(1)} 万：${largeClosedText}。`,
    `【销售负责人】${compactStats(owners, 3)}。`,
    `【产品线】${compactStats(products, 4)}。`,
    `【所处阶段】${compactStats(stages, 4)}。`,
    `【经销商】${compactStats(sources, 4)}。`,
  ];
}

function largeOrderIdentity(row) {
  const no = row.no || row['项目编号'];
  if (no && no !== '外部补充') return `no:${no}`;
  return `name:${normalizeProjectName(row.name || row['项目名称'])}`;
}

async function loadPreviousLargeOrderSnapshot() {
  const names = await fs.readdir(OUTPUT_DIR).catch(() => []);
  const candidates = [];
  for (const name of names) {
    if (!/^weekly_report_rebuild_result_\d+\.json$/.test(name)) continue;
    try {
      const file = path.join(OUTPUT_DIR, name);
      const report = JSON.parse(await fs.readFile(file, 'utf8'));
      if (!report.week?.end || report.week.end >= WEEK_START || !report.large_orders?.categories) continue;
      const rows = report.large_orders.categories.flatMap((category) =>
        category.stages.flatMap((stage) => stage.rows || []));
      candidates.push({
        file,
        end: report.week.end,
        generatedAt: report.generated_at || '',
        count: report.large_orders.count ?? rows.length,
        amount: report.large_orders.total_amount_wan
          ?? Number(rows.reduce((sum, row) => sum + Number(row['预计成交金额万'] || 0), 0).toFixed(2)),
        rows,
      });
    } catch {
      // Ignore incomplete historical output files.
    }
  }
  return candidates.sort((a, b) => b.end.localeCompare(a.end)
    || b.generatedAt.localeCompare(a.generatedAt)).at(0) || null;
}

function productFamily(value) {
  const text = String(value || '').toUpperCase();
  if (/RSC|C64/.test(text)) return 'RSC 系列';
  if (/AR4M|ARS-SPIKE|SPIKE|A64/.test(text)) return 'AR4M/ARS-spike/A64 相关';
  if (/ARS-LSE|LSE/.test(text)) return 'ARS-LSE';
  if (/CNS-10|CNS/.test(text)) return 'CNS-10';
  if (/QLANALYSER|HRV/.test(text)) return 'QLanalyser';
  if (/耗材|电极|导电膏/.test(value || '')) return '耗材';
  return value || '';
}

function inferProduct(name) {
  const text = String(name || '');
  const products = ['RSC-64RS', 'RSC-C64R', 'RSC-32RS', 'AR4M', 'ARS-LSE', 'SPIKE32RS', 'ARS-spike', 'CNS-10', 'QLanalyser'];
  return products.find((product) => text.toUpperCase().includes(product.toUpperCase())) || '';
}

function buildOtherWork() {
  return [
    '文档整理：\n1. 竞品调研资料：https://quanland.feishu.cn/wiki/Hc6JwPu1BinNOBkcPiDcDxkvnjh\n2. 需求池：https://quanland.feishu.cn/wiki/N2gywWx6aiBb58k3swuclQ8Yn9g?table=tblv6bNpanVnaKbK&view=vew0XzbZsr\n3. 每周需求清单：https://quanland.feishu.cn/wiki/ZhZ6wo5fFiOphPkoLPlcluQ7nDh',
    '销售提成计算。',
    '自媒体营销：《经典导读》《全澜追新助手》本周发布 2 条视频，传播效果需优化；发布广告推文 3 篇，其中 BrainNews 1 篇，带来 1 位高意向客户。',
    '规章制度与资料：本周新增并完善科研销售例会、客户反馈与需求闭环、CRM 成交及关闭日期、经销商管理、客户拜访记录、试用电极、国际订单出口、业务知识调用与沉淀等流程；新增或修订客户反馈登记、轮值市场销售部经理任免与职责、轮值岗位额外获得项目毛利 0.05% 提成、业务知识资产管理、打包业务按实际毛利额 7.5% 计提及逾期回款扣减提成等规定。\n1. 业务流程手册：https://quanland.feishu.cn/docx/WhtndNuC1oY6CwxUCYScr5eqnKd?blockId=doxcnWreXxBlAs4TL74UsDhISzc&from=navigation\n2. 规章制度：https://quanland.feishu.cn/wiki/FRuxwYuTSiuIEekORpycLK1HnAh',
  ];
}

function buildNextPlan() {
  return [
    '拓展经销商。',
    '自媒体发文、视频及广告：https://quanland.feishu.cn/wiki/BDbFwyS9riM8G2khGeec9tJLn0b',
    '推进加州理工 Demo。',
    '开展竞品调研。',
    '梳理规章制度、流程及产品资料。',
    '按需对接客户，维护小猪理。',
  ];
}

function largeValues(rows) {
  return [
    ['序号', '项目编号', '项目名称', '预计成交金额（万）', '本周进展', '历史进展（默认隐藏）'],
    ...rows.map((row, index) => [
      index + 1,
      row.no || '未编号',
      row.name || '未填写项目名称',
      row.amount,
      row.weekly || `${WEEK_LABEL_DATE} 本周暂无进展`,
      row.history || '暂无明确历史进展记录',
    ]),
  ];
}

async function main() {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const crmRefresh = await refreshCrm();
  let raw = JSON.parse(await fs.readFile(CRM_CACHE, 'utf8'));
  const projectNumberPlan = planProjectNumbers(raw.items || []);
  if (projectNumberPlan.unassignable.length) {
    throw new Error(`存在无法生成项目编号的 CRM 记录: ${JSON.stringify(projectNumberPlan.unassignable)}`);
  }
  let projectNumberBackupPath = null;
  let projectNumberApplied = 0;
  let projectNumberRefresh = null;
  if (APPLY && projectNumberPlan.assignments.length) {
    projectNumberBackupPath = path.join(OUTPUT_DIR, `crm_project_number_backup_${Date.now()}.json`);
    await fs.writeFile(projectNumberBackupPath, JSON.stringify({
      generated_at: new Date().toISOString(),
      app_token: CRM_APP_TOKEN,
      table_id: CRM_TABLE_ID,
      rule: '开始日期 YYYYMMDD + 当日三位递增序号；从已有最大序号继续',
      assignments: projectNumberPlan.assignments,
    }, null, 2), 'utf8');
    const updateResult = await backfillProjectNumbers(projectNumberPlan.assignments);
    projectNumberApplied = updateResult.applied;
    projectNumberRefresh = await refreshCrm();
    if (!projectNumberRefresh.refreshed) {
      throw new Error(`项目编号写回后刷新 CRM 失败: ${projectNumberRefresh.error || 'unknown error'}`);
    }
    raw = JSON.parse(await fs.readFile(CRM_CACHE, 'utf8'));
    const mismatches = verifyProjectNumberAssignments(raw.items || [], projectNumberPlan.assignments);
    if (mismatches.length) throw new Error(`项目编号写回验证失败: ${JSON.stringify(mismatches)}`);
  } else {
    applyProjectNumberAssignments(raw, projectNumberPlan.assignments);
  }
  const crmRecords = buildRecords(raw);
  const weeklyParsingRisks = crmRecords.flatMap((row) => {
    const audit = row.progress_parsing_audit;
    if (!audit.weekly_meaningful_without_date && !audit.weekly_unparsed_date_lines.length) return [];
    return [{
      项目编号: row.no,
      项目名称: row.name,
      本周进展原文: row.raw_weekly,
      无日期内容: audit.weekly_meaningful_without_date,
      未识别日期行: audit.weekly_unparsed_date_lines,
    }];
  });
  if (weeklyParsingRisks.length) {
    throw new Error(`本周进展存在无法可靠提取的内容，请先修正日期: ${JSON.stringify(weeklyParsingRisks)}`);
  }
  const historyParsingWarnings = crmRecords.flatMap((row) => row.progress_parsing_audit.history_unparsed_date_lines.map((warning) => ({
    项目编号: row.no,
    项目名称: row.name,
    ...warning,
  })));
  const excludedLanmaoXiaowu = crmRecords.filter(isLanmaoXiaowu);
  const records = crmRecords.filter((row) => !isLanmaoXiaowu(row));
  const externalRecords = (await loadExternalRecords(crmRecords)).filter((row) => !isLanmaoXiaowu(row));
  const reportRecords = [...records, ...externalRecords];
  const decisions = reportRecords.map((row) => ({ ...row, decision: largeOrderDecision(row) }));
  const largeOrders = decisions
    .filter((row) => row.decision.include)
    .sort((a, b) => stageRank(a.stage, true) - stageRank(b.stage, true) || b.amount - a.amount || a.no.localeCompare(b.no));
  const excludedLargeAmount = decisions.filter((row) => row.amount > 10 && !row.decision.include);
  const committedOver10 = reportRecords.filter((row) => row.amount > 10 && isCommittedOrLater(row.stage));
  const includedByRecordId = new Map(largeOrders.map((row) => [row.record_id, row]));
  const missingCommittedOver10 = committedOver10.filter((row) => !includedByRecordId.has(row.record_id));
  const committedProgressEntriesOver10 = committedOver10.flatMap((row) => row.weekly_progress_entries.map((entry) => ({ row, entry })));
  const missingCommittedProgressEntriesOver10 = committedProgressEntriesOver10.filter(({ row, entry }) => {
    const included = includedByRecordId.get(row.record_id);
    return !included?.weekly_progress_entries.some((item) => item.date === entry.date && item.text === entry.text);
  });
  const categories = groupLargeOrders(largeOrders);
  const totalAmount = Number(largeOrders.reduce((sum, row) => sum + row.amount, 0).toFixed(2));
  const pendingCategory = categories.find((item) => item.category === '待成交');
  const receivableCategory = categories.find((item) => item.category === '待回款');
  const pendingPredicted80 = pendingCategory?.predicted80 || 0;
  const previousLargeSnapshot = await loadPreviousLargeOrderSnapshot();
  const previousLargeKeys = new Set((previousLargeSnapshot?.rows || []).map(largeOrderIdentity));
  const weeklyLargeAdded = previousLargeSnapshot
    ? largeOrders.filter((row) => !previousLargeKeys.has(largeOrderIdentity(row)))
    : largeOrders.filter((row) => row.start_date >= WEEK_START && row.start_date <= WEEK_END);
  const weeklyLargeClosed = records.filter((row) => isLostStage(row.stage) && row.amount > 10 && row.close_date >= WEEK_START && row.close_date <= WEEK_END);
  const weeklyLargeAddedAmount = Number(weeklyLargeAdded.reduce((sum, row) => sum + row.amount, 0).toFixed(2));
  const weeklyLargeClosedAmount = Number(weeklyLargeClosed.reduce((sum, row) => sum + row.amount, 0).toFixed(2));
  const previousLargeCount = previousLargeSnapshot?.count
    ?? (largeOrders.length - weeklyLargeAdded.length + weeklyLargeClosed.length);
  const previousLargeAmount = previousLargeSnapshot?.amount
    ?? Number((totalAmount - weeklyLargeAddedAmount + weeklyLargeClosedAmount).toFixed(2));
  const largeCountChange = largeOrders.length - previousLargeCount;
  const largeAmountChange = Number((totalAmount - previousLargeAmount).toFixed(2));
  const salesFunnelValues = funnelDisplayRows(funnelRows(records));
  const salesFunnelClosedNote = closedFunnelNote(records);
  const newAnalysis = buildNewAnalysis(records, weeklyLargeAdded);

  const rootBefore = APPLY ? await fetchRootChildren() : [];
  const backupPath = path.join(OUTPUT_DIR, `weekly_report_backup_${Date.now()}.json`);
  if (APPLY) {
    await fs.writeFile(backupPath, JSON.stringify({
      document_id: DOC_ID,
      count: rootBefore.length,
      items: rootBefore.map((block, index) => ({
        index,
        block_id: block.block_id,
        block_type: block.block_type,
        text: blockText(block),
      })),
    }, null, 2), 'utf8');
    if (SECTION_HEADING) {
      const sectionIndex = rootBefore.findIndex((block) => block.block_type === 4 && blockText(block).trim() === SECTION_HEADING);
      if (sectionIndex < 0) throw new Error(`未找到二级标题：${SECTION_HEADING}`);
      const nextSectionIndex = rootBefore.findIndex((block, index) => index > sectionIndex && block.block_type === 4);
      const endIndex = nextSectionIndex < 0 ? rootBefore.length : nextSectionIndex;
      if (endIndex > sectionIndex + 1) {
        await callWithRetry(() => authed(`/docx/v1/documents/${DOC_ID}/blocks/${DOC_ID}/children/batch_delete?document_revision_id=-1`, {
          method: 'DELETE',
          body: JSON.stringify({ start_index: sectionIndex + 1, end_index: endIndex }),
        }, AUTH_MODE));
      }
      INSERT_INDEX = sectionIndex + 1;
    } else {
      await clearDocument(rootBefore);
    }
  }

  const writtenSheets = [];
  if (APPLY) {
    await insertBlocks([
      ...(!SECTION_HEADING ? [
        heading2(`全澜销售周报｜本周（${WEEK_START}~${WEEK_END}）`),
        paragraph(`周报日期：本周（${WEEK_START}~${WEEK_END}）`),
      ] : []),
      heading3('本周销售总体进展'),
      heading4('销售漏斗'),
    ]);
    writtenSheets.push({ purpose: '销售漏斗', ...(await createSheet(salesFunnelValues, [250, 105, 85, 80, 85, 105, 85, 80, 85, 95, 95, 80, 95], { format: 'funnelSummaryWide' })) });
    await insertBlocks([
      heading4('本周新增分析'),
      ...newAnalysis.map((x) => bullet(x)),
      heading3('大额订单本周进展'),
    ]);
    for (const category of categories) {
      const categoryTitle = category.category === '待成交'
        ? `待成交｜合计 ${category.rows.length} 个项目，${category.total} 万；按 80% 预测销售额 ${category.predicted80} 万`
        : `待回款｜合计 ${category.rows.length} 个项目，${category.total} 万`;
      await insertBlocks([heading4(categoryTitle)]);
      for (const [stage, rows] of category.stages) {
        const orderedRows = [...rows].sort((a, b) => Number(hasWeeklyProgress(b)) - Number(hasWeeklyProgress(a)) || b.amount - a.amount || a.no.localeCompare(b.no));
        const activeCount = orderedRows.filter(hasWeeklyProgress).length;
        const stageTotal = Number(orderedRows.reduce((sum, row) => sum + row.amount, 0).toFixed(2));
        await insertBlocks([heading5(`${stage}｜合计 ${orderedRows.length} 个项目，${stageTotal} 万；本周无进展 ${orderedRows.length - activeCount} 个已折叠`)]);
        const values = largeValues(orderedRows);
        const widths = [58, 130, 420, 135, 760, 180];
        writtenSheets.push({
          purpose: `大额订单-${category.category}-${stage}`,
          category: category.category,
          stage,
          count: orderedRows.length,
          amount_wan: stageTotal,
          ...(await createSheet(values, widths, { hideLastColumn: true, format: 'largeOrder', collapseFromRow: activeCount + 2 })),
        });
      }
    }
    await insertBlocks([
      heading4('大额订单汇总'),
      bullet(`清单规模：本周 ${largeOrders.length} 个（${totalAmount} 万）；上周 ${previousLargeCount} 个（${previousLargeAmount} 万）。`),
      bullet(`本周变化：新增 ${weeklyLargeAdded.length} 个（${weeklyLargeAddedAmount} 万）；未成交关闭 ${weeklyLargeClosed.length} 个（${weeklyLargeClosedAmount} 万）；清单净变化 ${largeCountChange >= 0 ? '+' : ''}${largeCountChange} 个（${largeAmountChange >= 0 ? '+' : ''}${largeAmountChange} 万）。`),
      bullet(`待成交：${pendingCategory?.rows.length || 0} 个（${pendingCategory?.total || 0} 万）；按 80% 预测销售额 ${pendingPredicted80} 万。`),
      bullet(`待回款：${receivableCategory?.rows.length || 0} 个（${receivableCategory?.total || 0} 万）。`),
      heading3('本周其他工作汇报'),
      ...buildOtherWork().map((x) => bullet(x)),
      heading3('下周计划'),
      heading4('常规任务'),
      ...buildNextPlan().map((x) => bullet(x)),
    ]);
  }

  const result = {
    generated_at: new Date().toISOString(),
    apply: APPLY,
    skill_dir: SKILL_DIR,
    document_id: DOC_ID,
    week: { start: WEEK_START, end: WEEK_END, label_date: WEEK_LABEL_DATE },
    crm: {
      cache: CRM_CACHE,
      count: records.length,
      source_count: crmRecords.length,
      excluded_lanmao_xiaowu_count: excludedLanmaoXiaowu.length,
      funnel_previous_cutoff: FUNNEL_PREVIOUS_CUTOFF,
      funnel_current_cutoff: FUNNEL_CURRENT_CUTOFF,
      refresh: crmRefresh,
    },
    project_numbering: {
      rule: '开始日期 YYYYMMDD + 当日三位递增序号；从已有最大序号继续',
      planned_count: projectNumberPlan.assignments.length,
      applied_count: projectNumberApplied,
      verified_count: APPLY ? projectNumberApplied : 0,
      unassignable_count: projectNumberPlan.unassignable.length,
      backup: projectNumberBackupPath,
      post_update_refresh: projectNumberRefresh,
      assignments: projectNumberPlan.assignments,
    },
    large_order_rule: 'amount > 10; CRM stage must be 达成承诺 or later; closed projects are excluded',
    weekly_progress_audit: {
      records_with_in_window_progress: reportRecords.filter((row) => row.has_in_week_progress).length,
      committed_amount_gt_10_count: committedOver10.length,
      included_committed_amount_gt_10_count: committedOver10.length - missingCommittedOver10.length,
      committed_in_window_progress_entry_count: committedProgressEntriesOver10.length,
      included_committed_in_window_progress_entry_count: committedProgressEntriesOver10.length - missingCommittedProgressEntriesOver10.length,
      missing_committed_amount_gt_10: missingCommittedOver10.map((row) => ({
        项目编号: row.no,
        项目名称: row.name,
        当前阶段: row.stage,
        预计成交金额万: row.amount,
        本周进展: row.weekly,
      })),
      missing_committed_progress_entries_amount_gt_10: missingCommittedProgressEntriesOver10.map(({ row, entry }) => ({
        项目编号: row.no,
        项目名称: row.name,
        日期: entry.date,
        进展: entry.text,
      })),
      weekly_parsing_risk_count: weeklyParsingRisks.length,
      weekly_parsing_risks: weeklyParsingRisks,
      history_unparsed_date_line_count: historyParsingWarnings.length,
      history_unparsed_date_lines: historyParsingWarnings,
    },
    new_analysis: newAnalysis,
    sales_funnel: {
      previous_cutoff: FUNNEL_PREVIOUS_CUTOFF,
      current_cutoff: FUNNEL_CURRENT_CUTOFF,
      closed_note: salesFunnelClosedNote,
      rows: salesFunnelValues,
    },
    large_orders: {
      count: largeOrders.length,
      total_amount_wan: totalAmount,
      pending_predicted_80pct_wan: pendingPredicted80,
      external_added_count: externalRecords.length,
      categories: categories.map((category) => ({
        category: category.category,
        count: category.rows.length,
        total_amount_wan: category.total,
        predicted_80pct_wan: category.predicted80,
        stages: category.stages.map(([stage, rows]) => ({
          stage,
          count: rows.length,
          total_amount_wan: Number(rows.reduce((sum, row) => sum + row.amount, 0).toFixed(2)),
          rows: rows.map((row) => ({
            项目编号: row.no,
            项目名称: row.name,
            当前阶段: row.stage,
            预计成交金额万: row.amount,
            本周进展: row.weekly,
            纳入原因: row.decision.reason,
            来源: row.external ? '外部补充' : 'CRM',
          })),
        })),
      })),
    },
    excluded_amount_gt_10: excludedLargeAmount.map((row) => ({
      项目编号: row.no,
      项目名称: row.name,
      当前阶段: row.stage,
      预计成交金额万: row.amount,
      最新进展: row.latest,
      排除原因: row.decision.reason,
    })),
    written_sheets: writtenSheets,
    backup: APPLY ? backupPath : null,
    report_url: 'https://quanland.feishu.cn/wiki/OBxGwlEXLiyBeYke0sJc2hmbn8b',
  };

  const outPath = path.join(OUTPUT_DIR, `weekly_report_rebuild_${APPLY ? 'result' : 'preview'}_${Date.now()}.json`);
  await fs.writeFile(outPath, JSON.stringify(result, null, 2), 'utf8');
  console.log(JSON.stringify({
    apply: result.apply,
    crm_count: result.crm.count,
    crm_source_count: result.crm.source_count,
    excluded_lanmao_xiaowu_count: result.crm.excluded_lanmao_xiaowu_count,
    large_order_count: result.large_orders.count,
    total_amount_wan: result.large_orders.total_amount_wan,
    pending_predicted_80pct_wan: result.large_orders.pending_predicted_80pct_wan,
    external_added_count: result.large_orders.external_added_count,
    project_numbers_planned: result.project_numbering.planned_count,
    project_numbers_applied: result.project_numbering.applied_count,
    weekly_parsing_risk_count: result.weekly_progress_audit.weekly_parsing_risk_count,
    history_unparsed_date_line_count: result.weekly_progress_audit.history_unparsed_date_line_count,
    categories: result.large_orders.categories.map((s) => ({ category: s.category, count: s.count, total: s.total_amount_wan, predicted80: s.predicted_80pct_wan })),
    excluded_amount_gt_10_count: result.excluded_amount_gt_10.length,
    output: outPath,
    backup: result.backup,
    report_url: result.report_url,
  }, null, 2));
}

await main();
