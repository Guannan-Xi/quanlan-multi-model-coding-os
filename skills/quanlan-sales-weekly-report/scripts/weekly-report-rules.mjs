const NO_PROGRESS_ONLY_PATTERN = /^(?:本周暂无进展|本周无进展|暂无明确进展|暂无进展记录)[。.!！]?$/;

export function latestCompletedSalesWeek(now = new Date()) {
  const shanghai = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const localMidnightUtc = Date.UTC(
    shanghai.getUTCFullYear(),
    shanghai.getUTCMonth(),
    shanghai.getUTCDate(),
  );
  const daysSinceFriday = (shanghai.getUTCDay() - 5 + 7) % 7;
  const endTime = localMidnightUtc - daysSinceFriday * 24 * 60 * 60 * 1000;
  const startTime = endTime - 6 * 24 * 60 * 60 * 1000;
  const format = (value) => new Date(value).toISOString().slice(0, 10);
  return { start: format(startTime), end: format(endTime), label_date: format(endTime) };
}

function normalizeText(text) {
  return String(text || '')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

function validDate(year, month, day) {
  const value = new Date(Date.UTC(year, month - 1, day));
  return value.getUTCFullYear() === year
    && value.getUTCMonth() === month - 1
    && value.getUTCDate() === day;
}

function isoDate(yearValue, monthValue, dayValue) {
  const rawYear = Number(yearValue);
  const year = String(yearValue).length === 2 ? 2000 + rawYear : rawYear;
  const month = Number(monthValue);
  const day = Number(dayValue);
  if (!validDate(year, month, day)) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function stripEntryPrefix(value) {
  return String(value || '')
    .replace(/^[\p{Cf}\s]+/u, '')
    .replace(/^(?:[-*•]\s*|\d{1,3}[.)、]\s+)/, '');
}

function dateAtStart(value) {
  let text = stripEntryPrefix(value);
  let consumedPrefix = 0;
  const openingBracket = text.match(/^[[(（【]\s*/);
  if (openingBracket) {
    consumedPrefix += openingBracket[0].length;
    text = text.slice(openingBracket[0].length);
  }
  const duplicateYear = text.match(/^20\d{2}[.。](?=20\d{2})/);
  if (duplicateYear) {
    consumedPrefix += duplicateYear[0].length;
    text = text.slice(duplicateYear[0].length);
  }

  const patterns = [
    /^(20\d{2}|\d{2})\s*[-./。年]{1,2}\s*(\d{1,2})\s*[-./。月]\s*(\d{1,2})\s*日?/,
    /^(20\d{2})(\d{2})(\d{2})(?!\d)/,
    /^(\d{2})(\d{2})(\d{2})(?!\d)/,
    /^(20\d{2})\s*[-./。]\s*(\d{2})(\d{2})(?!\d)/,
    /^(20\d{2})(\d{2})\s*[-./。]\s*(\d{2})(?!\d)/,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (!match) continue;
    const date = isoDate(match[1], match[2], match[3]);
    if (date) {
      const closingBracket = text.slice(match[0].length).match(/^\s*(?:\]|）|】)/);
      return {
        date,
        length: consumedPrefix + match[0].length + (closingBracket?.[0].length || 0),
      };
    }
  }
  return null;
}

function entryMarker(line) {
  const first = dateAtStart(line);
  if (!first) return null;
  const normalized = stripEntryPrefix(line);
  const afterFirst = normalized.slice(first.length);
  const rangeSeparator = afterFirst.match(/^\s*(?:至|到|~|～|—|–)\s*/);
  if (!rangeSeparator) return { date: first.date, length: first.length };
  const second = dateAtStart(afterFirst.slice(rangeSeparator[0].length));
  if (!second || second.date < first.date) return { date: first.date, length: first.length };
  return {
    date: first.date,
    end_date: second.date,
    length: first.length + rangeSeparator[0].length + second.length,
  };
}

export function extractDatedEntries(text) {
  const source = normalizeText(text);
  if (!source) return [];
  const entries = [];
  let current = null;
  for (const line of source.split('\n')) {
    const marker = entryMarker(line);
    if (marker) {
      if (current) entries.push({ ...current.marker, text: current.lines.join('\n') });
      const { length, ...publicMarker } = marker;
      current = { marker: publicMarker, lines: [line] };
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (current) entries.push({ ...current.marker, text: current.lines.join('\n') });
  return entries;
}

export function isNoProgressEntry(entry) {
  const source = normalizeText(entry?.text || entry || '');
  if (!source) return true;
  const [firstLine, ...continuation] = source.split('\n');
  const marker = entryMarker(firstLine);
  const firstBody = marker
    ? stripEntryPrefix(firstLine).slice(marker.length).replace(/^[\s:：,，;；-]+/, '')
    : firstLine;
  return NO_PROGRESS_ONLY_PATTERN.test([firstBody, ...continuation].join('\n').trim());
}

function unparsedDateReason(line) {
  const text = stripEntryPrefix(line).replace(/^[[(（【]\s*/, '');
  if (entryMarker(line)) return '';

  const yearless = text.match(/^(\d{1,2})\s*[-./。月]\s*(\d{1,2})\s*日?/);
  if (yearless) {
    const month = Number(yearless[1]);
    const day = Number(yearless[2]);
    const suffix = text.slice(yearless[0].length);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && !/^\s*(?:个?月|万|元|%)/.test(suffix)) {
      return '日期缺少年份';
    }
  }

  if (/^20\d{2}\s*[-./。年]\s*\d{1,2}\s*[-./。月]\s*\d{1,2}/.test(text)
    || /^20\d{6,7}(?=\D|$)/.test(text)) {
    return '日期格式错误或日期无效';
  }
  return '';
}

export function findUnparsedProgressLines(text) {
  const source = normalizeText(text);
  if (!source) return [];
  return source.split('\n').flatMap((line) => {
    const reason = unparsedDateReason(line);
    return reason ? [{ line, reason }] : [];
  });
}

export function auditProgressParsing({ weekly, history }) {
  const weeklyText = normalizeText(weekly);
  const weeklyEntries = extractDatedEntries(weeklyText);
  return {
    weekly_unparsed_date_lines: findUnparsedProgressLines(weeklyText),
    history_unparsed_date_lines: findUnparsedProgressLines(history),
    weekly_meaningful_without_date: Boolean(
      weeklyText
      && weeklyEntries.length === 0
      && !isNoProgressEntry(weeklyText)
    ),
  };
}

export function collectProgressEntries({ weekly, history, start, end }) {
  return [
    ...extractDatedEntries(weekly),
    ...extractDatedEntries(history),
  ]
    .filter((entry) => !isNoProgressEntry(entry))
    .filter((entry) => entry.date <= end && (entry.end_date || entry.date) >= start)
    .filter((entry, index, entries) => entries.findIndex((item) => item.text === entry.text) === index)
    .map((entry, sourceOrder) => ({ ...entry, sourceOrder }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.sourceOrder - b.sourceOrder)
    .map(({ sourceOrder, ...entry }) => entry);
}

export function latestProgressEntry({ weekly, history }) {
  const entries = [
    ...extractDatedEntries(history).map((entry, sourceOrder) => ({ ...entry, sourcePriority: 0, sourceOrder })),
    ...extractDatedEntries(weekly).map((entry, sourceOrder) => ({ ...entry, sourcePriority: 1, sourceOrder })),
  ]
    .filter((entry) => !isNoProgressEntry(entry))
    .sort((a, b) => (a.end_date || a.date).localeCompare(b.end_date || b.date)
      || a.sourcePriority - b.sourcePriority
      || a.sourceOrder - b.sourceOrder);
  const latest = entries.at(-1);
  if (!latest) return null;
  const { sourcePriority, sourceOrder, ...entry } = latest;
  return entry;
}

export function isCommittedOrLater(stage) {
  return /达成承诺|完成销售|回款与售后/.test(stage || '') && !/关闭/.test(stage || '');
}

export function isClosedStage(stage) {
  return /^关闭/.test(stage || '');
}

export function isLanmaoXiaowu(row) {
  const text = [row.name, row.product, row.need, row.weekly].filter(Boolean).join('\n');
  return /澜猫\s*(?:®)?\s*(?:睡眠)?小屋|LJ-S1/i.test(text);
}

export function hasCommitmentSignal(text) {
  return /已承诺|承诺采购|决定采购|确认采购|已确认采购|客户确认采购|明确采购|已采购|采购申请|提交采购申请|已提交采购申请|无需招标|最后价格磋商|已签合同|签署合同|签订合同|合同已提交|合同已签|已中标/.test(text || '');
}

export function largeOrderDecision(row) {
  if (Number(row.amount) <= 10) return { include: false, reason: '金额不大于10万' };
  if (isClosedStage(row.stage)) return { include: false, reason: '项目已关闭' };
  if (isCommittedOrLater(row.stage)) return { include: true, reason: '金额大于10万且阶段已达成承诺或之后' };
  return { include: false, reason: 'CRM 阶段尚未达到达成承诺' };
}
