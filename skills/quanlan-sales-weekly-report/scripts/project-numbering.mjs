function fieldText(value) {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(fieldText).filter(Boolean).join('');
  if (typeof value === 'object') {
    if ('text' in value) return String(value.text || '');
    return Object.values(value).map(fieldText).filter(Boolean).join('');
  }
  return '';
}

function datePrefix(value) {
  if (!value) return '';
  const date = typeof value === 'number' ? new Date(value) : new Date(String(value));
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10).replace(/-/g, '');
}

export function planProjectNumbers(records) {
  const existing = new Map();
  const maxSequenceByDate = new Map();

  for (const record of records) {
    const projectNumber = fieldText(record.fields?.项目编号).trim();
    if (!projectNumber) continue;
    if (!/^20\d{9}$/.test(projectNumber)) {
      throw new Error(`项目编号 ${projectNumber} 不符合 YYYYMMDDNNN 规则`);
    }
    if (existing.has(projectNumber)) {
      throw new Error(`重复项目编号 ${projectNumber}: ${existing.get(projectNumber)} / ${record.record_id}`);
    }
    existing.set(projectNumber, record.record_id);
    const prefix = projectNumber.slice(0, 8);
    const sequence = Number(projectNumber.slice(8));
    maxSequenceByDate.set(prefix, Math.max(maxSequenceByDate.get(prefix) || 0, sequence));
  }

  const assignments = [];
  const unassignable = [];
  for (const record of records) {
    if (fieldText(record.fields?.项目编号).trim()) continue;
    const prefix = datePrefix(record.fields?.开始时间);
    const projectName = fieldText(record.fields?.项目名称).trim();
    if (!prefix) {
      unassignable.push({ record_id: record.record_id, project_name: projectName, reason: '缺少开始时间' });
      continue;
    }
    const sequence = (maxSequenceByDate.get(prefix) || 0) + 1;
    if (sequence > 999) throw new Error(`${prefix} 的项目编号序号超过 999`);
    maxSequenceByDate.set(prefix, sequence);
    assignments.push({
      record_id: record.record_id,
      project_name: projectName,
      start_date: `${prefix.slice(0, 4)}-${prefix.slice(4, 6)}-${prefix.slice(6, 8)}`,
      project_number: `${prefix}${String(sequence).padStart(3, '0')}`,
    });
  }

  return { assignments, unassignable };
}

export function applyProjectNumberAssignments(rawOrRecords, assignments) {
  const records = Array.isArray(rawOrRecords) ? rawOrRecords : rawOrRecords.items;
  const byId = new Map((records || []).map((record) => [record.record_id, record]));
  for (const assignment of assignments) {
    const record = byId.get(assignment.record_id);
    if (!record) throw new Error(`找不到待补编号记录 ${assignment.record_id}`);
    const current = fieldText(record.fields?.项目编号).trim();
    if (current && current !== assignment.project_number) {
      throw new Error(`拒绝覆盖已有项目编号 ${current}: ${assignment.record_id}`);
    }
    record.fields ||= {};
    record.fields.项目编号 = assignment.project_number;
  }
  return rawOrRecords;
}

export function verifyProjectNumberAssignments(records, assignments) {
  const byId = new Map(records.map((record) => [record.record_id, record]));
  return assignments.filter((assignment) => {
    const record = byId.get(assignment.record_id);
    return fieldText(record?.fields?.项目编号).trim() !== assignment.project_number;
  });
}
