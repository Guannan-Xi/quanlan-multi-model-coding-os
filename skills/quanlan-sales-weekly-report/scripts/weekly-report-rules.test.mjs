import test from 'node:test';
import assert from 'node:assert/strict';

import {
  auditProgressParsing,
  collectProgressEntries,
  extractDatedEntries,
  findUnparsedProgressLines,
  hasCommitmentSignal,
  isNoProgressEntry,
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

test('extracts compact and non-zero-padded progress dates', () => {
  assert.deepEqual(
    extractDatedEntries('20260708-准备第二次投标\n2026.7.9 经销商报备客户'),
    [
      { date: '2026-07-08', text: '20260708-准备第二次投标' },
      { date: '2026-07-09', text: '2026.7.9 经销商报备客户' },
    ],
  );
});

test('uses the latest reached Friday and preceding six days in Shanghai time', () => {
  assert.deepEqual(latestCompletedSalesWeek(new Date('2026-07-10T02:00:00Z')), {
    start: '2026-07-04',
    end: '2026-07-10',
    label_date: '2026-07-10',
  });
  assert.deepEqual(latestCompletedSalesWeek(new Date('2026-07-16T02:00:00Z')), {
    start: '2026-07-04',
    end: '2026-07-10',
    label_date: '2026-07-10',
  });
  assert.deepEqual(latestCompletedSalesWeek(new Date('2026-07-17T02:00:00Z')), {
    start: '2026-07-11',
    end: '2026-07-17',
    label_date: '2026-07-17',
  });
});

test('keeps continuation lines and does not split an embedded future date', () => {
  assert.deepEqual(
    extractDatedEntries('2026.06.22 研发部确认交付日期\n交付日期（2026.07.07），等待生产'),
    [
      {
        date: '2026-06-22',
        text: '2026.06.22 研发部确认交付日期\n交付日期（2026.07.07），等待生产',
      },
    ],
  );
});

test('recognizes two-digit years and safe CRM date variants', () => {
  assert.deepEqual(
    extractDatedEntries('26.07.07 报备客户\n2026。07。08 提交参数\n2025-0714 导入线索\n202511.13 已开票\n2026--6-08 报价'),
    [
      { date: '2026-07-07', text: '26.07.07 报备客户' },
      { date: '2026-07-08', text: '2026。07。08 提交参数' },
      { date: '2025-07-14', text: '2025-0714 导入线索' },
      { date: '2025-11-13', text: '202511.13 已开票' },
      { date: '2026-06-08', text: '2026--6-08 报价' },
    ],
  );
});

test('keeps a date range as one entry and includes overlapping ranges', () => {
  const text = '2026-07-03至2026-07-05 连续准备投标材料';
  assert.deepEqual(extractDatedEntries(text), [{
    date: '2026-07-03',
    end_date: '2026-07-05',
    text,
  }]);
  assert.deepEqual(
    collectProgressEntries({ weekly: text, history: '', start: '2026-07-04', end: '2026-07-10' }),
    [{ date: '2026-07-03', end_date: '2026-07-05', text }],
  );
});

test('merges weekly and history entries in the window without duplicates', () => {
  assert.deepEqual(
    collectProgressEntries({
      weekly: '2026-07-08 本周进展A\n2026-07-10 本周进展B',
      history: '2026-07-03 上周进展\n2026-07-08 本周进展A\n2026-07-09 历史字段中的本周进展',
      start: '2026-07-04',
      end: '2026-07-10',
    }),
    [
      { date: '2026-07-08', text: '2026-07-08 本周进展A' },
      { date: '2026-07-09', text: '2026-07-09 历史字段中的本周进展' },
      { date: '2026-07-10', text: '2026-07-10 本周进展B' },
    ],
  );
});

test('ignores invalid and out-of-window dates', () => {
  assert.deepEqual(
    collectProgressEntries({
      weekly: '2026-02-30 无效日期\n2026-07-03 窗口外\n2026-07-04 窗口内',
      history: '',
      start: '2026-07-04',
      end: '2026-07-10',
    }),
    [{ date: '2026-07-04', text: '2026-07-04 窗口内' }],
  );
});

test('does not count dated no-progress placeholders as progress', () => {
  assert.deepEqual(
    collectProgressEntries({
      weekly: '2026-07-08 本周暂无进展',
      history: '2026-07-09 暂无明确进展',
      start: '2026-07-04',
      end: '2026-07-10',
    }),
    [],
  );
});

test('filters only pure no-progress placeholders and keeps actionable context', () => {
  assert.equal(isNoProgressEntry('2026-07-10 本周暂无进展'), true);
  assert.equal(isNoProgressEntry('2026-07-10 本周暂无进展。'), true);
  assert.equal(isNoProgressEntry('2026-07-10 本周无进展，等Spike试用样机'), false);
  assert.deepEqual(
    collectProgressEntries({
      weekly: '2026-07-10 本周无进展，等Spike试用样机',
      history: '',
      start: '2026-07-04',
      end: '2026-07-10',
    }),
    [{ date: '2026-07-10', text: '2026-07-10 本周无进展，等Spike试用样机' }],
  );
});

test('recognizes bracketed dates and keeps duplicate-year compatibility', () => {
  assert.deepEqual(extractDatedEntries('[2026-07-08] 提交参数\n【2026.2026.07.09】 客户确认'), [
    { date: '2026-07-08', text: '[2026-07-08] 提交参数' },
    { date: '2026-07-09', text: '【2026.2026.07.09】 客户确认' },
  ]);
});

test('audits unparseable progress dates instead of silently swallowing them', () => {
  assert.deepEqual(findUnparsedProgressLines('07-07客户沟通\n2026-05-39 日期输错\n2026-07-08 正常进展\n2024年提报预算\n2025-02 已回款'), [
    { line: '07-07客户沟通', reason: '日期缺少年份' },
    { line: '2026-05-39 日期输错', reason: '日期格式错误或日期无效' },
  ]);
  assert.deepEqual(auditProgressParsing({ weekly: '客户已确认采购', history: '' }), {
    weekly_unparsed_date_lines: [],
    history_unparsed_date_lines: [],
    weekly_meaningful_without_date: true,
  });
});

test('selects the newest meaningful entry across reverse-ordered fields', () => {
  assert.deepEqual(
    latestProgressEntry({
      weekly: '2026-06-05 本周暂无进展',
      history: '2026-06-25 最新进展\n补充说明\n2026-04-01 旧进展',
    }),
    { date: '2026-06-25', text: '2026-06-25 最新进展\n补充说明' },
  );
});

test('prefers a newer raw weekly entry instead of the last history line', () => {
  assert.deepEqual(
    latestProgressEntry({
      weekly: '2026-06-16 已中标，中标价格33.9万元',
      history: '2026-05-29 已挂网\n2026-04-10 介绍设备',
    }),
    { date: '2026-06-16', text: '2026-06-16 已中标，中标价格33.9万元' },
  );
});

test('does not classify a CNS project as Lanmao from historical context alone', () => {
  assert.equal(isLanmaoXiaowu({
    name: '上海交通大学松江医院 - CNS-10 - 15万',
    product: 'CNS-10',
    need: '经颅电刺激',
    weekly: '2026-07-10 本周暂无进展',
    latest: '路演展示澜猫小屋后推荐 CNS-10',
    history: '路演展示澜猫小屋后推荐 CNS-10',
  }), false);
});

test('classifies Lanmao from current project fields or weekly progress', () => {
  assert.equal(isLanmaoXiaowu({ name: '华大灵枢 - 澜猫®睡眠小屋', product: 'LJ-S1' }), true);
  assert.equal(isLanmaoXiaowu({ name: '某医院睡眠项目', weekly: '2026-07-10 客户确定采购澜猫小屋' }), true);
});

test('excludes pre-commitment projects even when they have in-window progress', () => {
  const decision = largeOrderDecision({
    amount: 14,
    stage: '售前沟通（介绍产品）',
    has_in_week_progress: true,
    weekly: '20260708-准备投标',
    history: '',
    latest: '20260708-准备投标',
  });
  assert.deepEqual(decision, { include: false, reason: 'CRM 阶段尚未达到达成承诺' });
});

test('does not infer commitment from progress text when CRM stage is earlier', () => {
  assert.deepEqual(largeOrderDecision({
    amount: 20,
    stage: '需求分析与异议处理（提供报价）',
    has_in_week_progress: true,
    weekly: '2026-07-10 已签合同，等待盖章',
    history: '客户确认采购',
    latest: '已中标',
  }), { include: false, reason: 'CRM 阶段尚未达到达成承诺' });
});

test('treats explicit commitment as external evidence but not bidding activity alone', () => {
  assert.equal(hasCommitmentSignal('客户已确认采购，等待合同'), true);
  assert.equal(hasCommitmentSignal('投标结束，等待评标结果'), false);
});

test('keeps committed projects over 10 even without in-window progress', () => {
  const decision = largeOrderDecision({
    amount: 14,
    stage: '达成承诺（确认成交价格）',
    has_in_week_progress: false,
    weekly: '2026-07-10 本周暂无进展',
    history: '',
    latest: '',
  });
  assert.equal(decision.include, true);
});

test('excludes projects at exactly 10 or below', () => {
  assert.equal(largeOrderDecision({ amount: 10, stage: '达成承诺（文字承诺）' }).include, false);
  assert.equal(largeOrderDecision({ amount: 9.99, stage: '达成承诺（文字承诺）' }).include, false);
});

test('excludes closed projects even when amount and progress qualify', () => {
  const decision = largeOrderDecision({
    amount: 20,
    stage: '关闭（客户选择竞对或未采购）',
    has_in_week_progress: true,
    weekly: '2026-07-08 已关闭',
  });
  assert.equal(decision.include, false);
});

test('does not pull inactive pre-commitment backlog into the weekly report', () => {
  const decision = largeOrderDecision({
    amount: 20,
    stage: '售前沟通（介绍产品）',
    has_in_week_progress: false,
    weekly: '2026-07-10 本周暂无进展',
    history: '',
    latest: '',
  });
  assert.equal(decision.include, false);
});

function crmRecord(recordId, startDate, projectNumber = '', name = recordId) {
  return {
    record_id: recordId,
    fields: {
      项目编号: projectNumber,
      项目名称: name,
      开始时间: startDate ? Date.parse(`${startDate}T00:00:00Z`) : null,
    },
  };
}

test('continues the daily sequence in CRM order', () => {
  const result = planProjectNumbers([
    crmRecord('existing', '2026-07-09', '20260709002'),
    crmRecord('first', '2026-07-09'),
    crmRecord('second', '2026-07-09'),
  ]);
  assert.deepEqual(
    result.assignments.map(({ record_id, project_number }) => ({ record_id, project_number })),
    [
      { record_id: 'first', project_number: '20260709003' },
      { record_id: 'second', project_number: '20260709004' },
    ],
  );
});

test('starts a new date at 001 and does not reuse historical gaps', () => {
  const result = planProjectNumbers([
    crmRecord('old-1', '2026-07-08', '20260708001'),
    crmRecord('old-3', '2026-07-08', '20260708003'),
    crmRecord('new-on-8', '2026-07-08'),
    crmRecord('new-on-9', '2026-07-09'),
  ]);
  assert.deepEqual(result.assignments.map((item) => item.project_number), [
    '20260708004',
    '20260709001',
  ]);
});

test('reports records that cannot be numbered without a start date', () => {
  const result = planProjectNumbers([crmRecord('missing-date', '')]);
  assert.equal(result.assignments.length, 0);
  assert.deepEqual(result.unassignable, [{ record_id: 'missing-date', project_name: 'missing-date', reason: '缺少开始时间' }]);
});

test('rejects duplicate existing project numbers', () => {
  assert.throws(
    () => planProjectNumbers([
      crmRecord('a', '2026-07-09', '20260709001'),
      crmRecord('b', '2026-07-09', '20260709001'),
    ]),
    /重复项目编号 20260709001/,
  );
});

test('rejects malformed existing project numbers before assigning new ones', () => {
  assert.throws(
    () => planProjectNumbers([crmRecord('bad', '2026-07-09', '20260709-1')]),
    /不符合 YYYYMMDDNNN 规则/,
  );
});

test('applies planned numbers without overwriting existing values', () => {
  const raw = {
    items: [
      crmRecord('existing', '2026-07-09', '20260709001'),
      crmRecord('blank', '2026-07-09'),
    ],
  };
  applyProjectNumberAssignments(raw, [{ record_id: 'blank', project_number: '20260709002' }]);
  assert.equal(raw.items[0].fields.项目编号, '20260709001');
  assert.equal(raw.items[1].fields.项目编号, '20260709002');
  assert.throws(
    () => applyProjectNumberAssignments(raw, [{ record_id: 'existing', project_number: '20260709003' }]),
    /拒绝覆盖已有项目编号/,
  );
});

test('reports project-number verification mismatches', () => {
  const records = [crmRecord('ok', '2026-07-09', '20260709001'), crmRecord('bad', '2026-07-09', '20260709002')];
  assert.deepEqual(
    verifyProjectNumberAssignments(records, [
      { record_id: 'ok', project_number: '20260709001' },
      { record_id: 'bad', project_number: '20260709003' },
    ]),
    [{ record_id: 'bad', project_number: '20260709003' }],
  );
});

test('reads rich-text project-number fields returned by Feishu', () => {
  const record = crmRecord('rich-text', '2026-07-09');
  record.fields.项目编号 = { value: [{ text: '20260709001', type: 'text' }] };
  assert.deepEqual(planProjectNumbers([record]), { assignments: [], unassignable: [] });
});
