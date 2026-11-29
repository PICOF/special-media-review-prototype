(function () {
  'use strict';

  var R = window.R = window.R || {};
  R.views = R.views || {};
  R.ops = R.ops || {};
  var READ_ROLES = ['放款审核员', '审核负责人', '质检人员', '独立复核人'];
  var EDIT_ROLES = ['放款审核员', '审核负责人'];
  var STAGES = ['影子运行', '小流量试运行', '稳定运行'];
  var TYPES = ['串行', '错并记录', '跨页漏连', '错误豁免'];
  function arr(value) { return Array.isArray(value) ? value : []; }
  function clone(value) { return value == null ? value : JSON.parse(JSON.stringify(value)); }
  function freeze(value) {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.keys(value).forEach(function (key) { freeze(value[key]); });
      Object.freeze(value);
    }
    return value;
  }
  function now() { return new Date().toISOString(); }
  function has(value) { return value !== undefined && value !== null && value !== ''; }
  function text(value) { return !has(value) ? '未留存' : typeof value === 'object' ? JSON.stringify(value) : String(value); }
  function e(value) { return R.e(text(value)); }
  function date(value) { return value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '时间未留存'; }
  function init() {
    R.ui = R.ui || {};
    var s = R.s;
    ['archives', 'events', 'hardCases', 'delivery'].forEach(function (key) { if (!Array.isArray(s[key])) s[key] = []; });
    s.quality = s.quality || {};
    ['batches', 'frozenScopes'].forEach(function (key) { if (!Array.isArray(s.quality[key])) s.quality[key] = []; });
    s.quality.stage = s.quality.stage || STAGES[0];
  }
  function allowed(roles) { return roles.indexOf(R.s.role === '质检员' ? '质检人员' : R.s.role) !== -1; }
  function readable() { return allowed(READ_ROLES); }
  function fail(message) { if (R.toast) R.toast(message); return { ok: false, error: message }; }
  function done(message, result) {
    if (R.save) R.save();
    if (R.render) R.render();
    if (message && R.toast) R.toast(message);
    return Object.assign({ ok: true }, result || {});
  }
  function log(field, action, caseId) { if (R.log) R.log(field, action, caseId); }
  function getCase(id) { return id ? arr(R.s.cases).find(function (c) { return c.id === id; }) : R.c(); }
  function archive(id) { return R.s.archives.find(function (item) { return item.id === id; }); }
  function button(label, action, data, primary, disabled) {
    var attributes = Object.keys(data || {}).map(function (key) { return ' data-' + key + '="' + e(data[key]) + '"'; }).join('');
    return '<button type="button" class="btn' + (primary ? ' primary' : '') + '" data-op="' + e(action) + '"' + attributes + (disabled ? ' disabled' : '') + '>' + e(label) + '</button>';
  }
  function badge(label, tone) { return R.badge(label, tone || 'neutral'); }
  function panel(title, body, aside) {
    return '<section class="panel"><div class="panel-head"><h2>' + e(title) + '</h2>' + (aside || '') + '</div><div class="panel-body">' + body + '</div></section>';
  }
  function field(label, control) { return '<label class="field"><span>' + e(label) + '</span>' + control + '</label>'; }
  function input(id, placeholder, value) { return '<input id="' + id + '" placeholder="' + e(placeholder) + '" value="' + R.e(has(value) ? value : '') + '">'; }
  function select(id, options, selected) {
    return '<select id="' + id + '">' + options.map(function (item) {
      var value = typeof item === 'object' ? item.value : item, label = typeof item === 'object' ? item.label : item;
      return '<option value="' + e(value) + '"' + (value === selected ? ' selected' : '') + '>' + e(label) + '</option>';
    }).join('') + '</select>';
  }
  function table(headings, rows, empty) {
    return '<div class="table-wrap"><table><thead><tr>' + headings.map(function (h) { return '<th>' + e(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (rows.length ? rows.map(function (cells) { return '<tr>' + cells.map(function (cell) { return '<td>' + cell + '</td>'; }).join('') + '</tr>'; }).join('') : '<tr><td colspan="' + headings.length + '">' + e(empty || '暂无记录') + '</td></tr>') + '</tbody></table></div>';
  }
  function info(label, value) { return '<div class="mini-detail"><span>' + e(label) + '</span><strong>' + e(value) + '</strong></div>'; }
  function demoNote() { return '<p class="muted">预置流程演示。未接入真实识别、业务回传或生产统计；角色切换仅演示界面访问范围。</p>'; }
  function denied() { return '<div class="alert warning"><strong>当前角色不可查看完整审核资料</strong><p>请使用放款审核员、审核负责人或质检角色查看已授权范围的演示报告。此处不代表真实权限服务。</p></div>'; }
  function snapshot(c) { return freeze(clone(R.freeze ? R.freeze(c) : c)); }
  function ruleFor(c) { return arr(R.s.rules).find(function (rule) { return rule.id === c.ruleId; }); }
  function activeScopes(c) {
    return R.s.quality.frozenScopes.filter(function (scope) {
      return scope.state !== '已恢复' && (scope.scenario ? scope.scenario === [c.loanMode,c.businessType,c.stage].join('|') : true) && (scope.ruleId ? scope.ruleId === c.ruleId : true);
    });
  }
  function gates(c) {
    var result = clone(R.gates(c)), blockers = arr(result.blockers).map(function (item) { return typeof item === 'string' ? item : item.message || item.title || text(item); });
    if (!result.total || !arr(result.checks).length) blockers.push('必检清单为空，不能自动通过');
    if (c.automaticConclusionFrozen || activeScopes(c).length) blockers.push('该案件或适用场景已暂停自动通过，需完成独立复核');
    return { pass: result.pass === true && blockers.length === 0, blockers: Array.from(new Set(blockers)), checks: arr(result.checks), total: result.total || 0, completed: result.completed || 0 };
  }
  function reportKey(c) { var rule = ruleFor(c); return [c.id, c.materialVersion, c.auditVersion, c.ruleId, rule && rule.version].join('|'); }
  function technical(report) { return report.delivery && report.delivery.state || '未发送'; }
  function saveRevision(c, operation) {
    c.auditVersion = Number(c.auditVersion || 0) + 1;
    c.revisions = arr(c.revisions);
    var at = now(), saved = snapshot(c);
    c.revisions.push({ id: c.id + '-A' + c.auditVersion + '-QUALITY', at: at, createdAt: at, auditVersion: c.auditVersion,
      materialVersion: c.materialVersion, operation: operation, snapshot: saved });
    log('自动审核结论', operation, c.id);
  }
  function pauseScope(payload) {
    var c = getCase(payload.caseId), scenario = c ? [c.loanMode,c.businessType,c.stage].join('|') : payload.scenario;
    var ruleId = payload.ruleId || c && c.ruleId;
    if (!scenario && !ruleId) return null;
    var scope = R.s.quality.frozenScopes.find(function (row) { return [row.loanMode,row.businessType,row.stage].join('|') === scenario && row.ruleId === ruleId && row.state !== '已恢复'; });
    if (!scope) {
      scope = { id: 'HOLD-' + (R.s.quality.frozenScopes.length + 1), scenario: scenario, ruleId: ruleId, state: '暂停自动通过',
        at: now(), caseId: c && c.id || null, source: payload.source || '人工风险处置', reason: payload.reason || '关键错误放行，待独立复核',
        affectedCases: arr(R.s.cases).filter(function (row) { return (!scenario || [row.loanMode,row.businessType,row.stage].join('|') === scenario) && (!ruleId || row.ruleId === ruleId); }).map(function (row) { return row.id; }) };
      R.s.quality.frozenScopes.push(scope);
    }
    arr(R.s.cases).filter(function (row) { return scope.affectedCases.indexOf(row.id) !== -1; }).forEach(function (row) {
      if (!row.automaticConclusionFrozen) {
        row.revisions = arr(row.revisions);
        if (!row.revisions.length) row.revisions.push({ at: now(), snapshot: snapshot(row) });
        row.automaticConclusionFrozen = true;
        row.qualityHoldId = scope.id;
        row.tasks = arr(row.tasks);
        row.tasks.push({ id: scope.id + '-' + row.id, role: '审核负责人', state: '待处理', type: '质检追溯复核', node: '审核结论',
          suggestion: '核查同版本同条件案件；完成修复与独立验证后再申请恢复', attempts: 0, evidence: '' });
        saveRevision(row, '质检触发结论冻结与追溯复核');
      }
    });
    return scope;
  }
  function download(name, data) {
    if (typeof document === 'undefined' || typeof Blob === 'undefined') return data;
    var url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }));
    var link = document.createElement('a'); link.href = url; link.download = name;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 500);
    return data;
  }

  R.ops.generateReport = function (payload) {
    init(); payload = payload || {};
    if (!allowed(EDIT_ROLES)) return fail('当前角色不能生成审核报告。');
    var c = getCase(payload.caseId); if (!c) return fail('未找到案件。');
    var key = reportKey(c), existing = R.s.archives.find(function (row) { return row.archiveKey === key; });
    if (existing) { R.ui.opsReportId = existing.id; return done('本材料与审核版本已经归档，打开原报告。', { report: existing, reused: true }); }
    var ready = gates(c), rule = ruleFor(c);
    var report = { id: 'RPT-' + String(R.s.archives.length + 1).padStart(4, '0'), archiveKey: key, caseId: c.id,
      materialVersion: c.materialVersion, auditVersion: c.auditVersion, ruleId: c.ruleId, ruleVersion: rule && rule.version || '未留存',
      createdAt: now(), conclusion: ready.pass ? '凭证审核通过' : '待处理', blockers: clone(ready.blockers), snapshot: snapshot(c),
      generationChecks: clone(ready), delivery: { state: '未发送', attempts: 0, history: [] } };
    R.s.archives.push(report); R.ui.opsReportId = report.id;
    log('审核报告', '保存当前审核版报告', c.id);
    return done('已保存当时的材料、核验结果与审核结论。', { report: report, reused: false });
  };
  R.ops.deliverReport = function (payload) {
    init(); payload = payload || {};
    if (!allowed(EDIT_ROLES)) return fail('当前角色不能执行结果交接。');
    var report = archive(payload.id); if (!report) return fail('未找到报告。');
    report.delivery = report.delivery || { state: '未发送', attempts: 0, history: [] };
    if (report.delivery.state === '已送达（演示）') return done('本报告已送达，不重复归档。', { report: report, reused: true });
    if (['timeout', 'delivered'].indexOf(payload.result) === -1) return fail('请选择本次演示回执结果。');
    report.delivery.attempts += 1;
    report.delivery.state = payload.result === 'timeout' ? '回执超时（演示）' : '已送达（演示）';
    var receipt = { reportId: report.id, caseId: report.caseId, at: now(), attempt: report.delivery.attempts, state: report.delivery.state };
    report.delivery.history = arr(report.delivery.history); report.delivery.history.push(receipt); R.s.delivery.push(clone(receipt));
    log('结果回传', payload.result === 'timeout' ? '演示回执超时，等待重发' : '演示收到同版报告送达回执', report.caseId);
    return done('仅更新交接状态，审核结论、版本及归档份数保持不变。', { report: report });
  };
  R.ops.exportReport = function (payload) {
    init(); if (!readable()) return fail('当前角色不能导出完整报告。');
    var report = archive(payload && payload.id); if (!report) return fail('未找到报告。');
    var data = clone(report); download(report.id + '-演示报告.json', data); return { ok: true, data: data };
  };
  function ensureCases() {
    if (R.s.hardCasesInitialized || R.s.hardCases.length) return;
    var fixtures = [
      ['串行', '相邻登记行的日期错位', '日期属于第 2 条登记', '日期属于第 1 条登记', '日期属于第 2 条登记', true, false],
      ['错并记录', '两条登记被合并', '保留两条独立登记', '保留两条独立登记', '合并为一条登记', true, true],
      ['跨页漏连', '续页与来源记录断开', '续接同本第 2 条记录', '未关联续页', '续接同本第 2 条记录', true, false],
      ['错误豁免', '缺少批准依据仍跳过冲突', '保留冲突并转人工', '保留冲突并转人工', '保留冲突并转人工', true, true],
      ['串行', '原文磨损且没有可核实答案', null, '无法判定', '无法判定', false, false]
    ];
    fixtures.forEach(function (values, index) {
      R.s.hardCases.push({ id: 'HC-' + String(index + 1).padStart(3, '0'), type: values[0], title: values[1], expected: values[2], baseline: values[3], candidate: values[4],
        truthKnown: values[5], counterexample: values[6], synthetic: true, desensitized: true, basis: values[5] ? '合成样例编排时确认的预期，用于流程检查' : '原图不可读，不能把猜测作为答案',
        source: '预置合成登记示意', frozen: null, replays: [], createdAt: now() });
    });
    R.s.hardCasesInitialized = true;
  }
  R.ops.createHardCase = function (payload) {
    init(); if (!allowed(READ_ROLES)) return fail('当前角色不能维护难例。');
    payload = payload || {}; ensureCases();
    if (!payload.title || !payload.type || !payload.source || !payload.basis) return fail('请填写难例名称、类型、来源与预期依据。');
    if (!payload.desensitized) return fail('请先确认难例已经完整脱敏。');
    if (payload.truthKnown && !payload.expected) return fail('有真值难例需要可追溯的预期结果。');
    var item = { id: 'HC-' + String(R.s.hardCases.length + 1).padStart(3, '0'), type: payload.type, title: payload.title,
      source: payload.source, basis: payload.basis, desensitized: true, truthKnown: !!payload.truthKnown,
      expected: payload.truthKnown ? payload.expected : null, baseline: payload.baseline || '待人工复核', candidate: payload.candidate || '待人工复核',
      synthetic: false, counterexample: !!payload.counterexample, frozen: null, replays: [], createdAt: now() };
    R.s.hardCases.push(item); R.ui.opsCaseId = item.id; log('难例清单', '登记已脱敏难例');
    return done('难例已保存；无真值样例不会计入正确率。', { item: item });
  };
  R.ops.freezeCase = function (payload) {
    init(); ensureCases(); if (!readable()) return fail('当前角色不能冻结难例。');
    var item = R.s.hardCases.find(function (row) { return row.id === (payload && payload.id); });
    if (!item) return fail('未找到难例。');
    if (item.frozen) return done('该样例已冻结，沿用原输入。', { item: item, reused: true });
    item.frozen = freeze(clone({ id: item.id, at: now(), source: item.source, type: item.type, title: item.title, basis: item.basis,
      truthKnown: item.truthKnown, expected: item.truthKnown ? item.expected : null, baseline: item.baseline, candidate: item.candidate,
      synthetic: item.synthetic, desensitized: item.desensitized, counterexample: item.counterexample }));
    log('难例输入', '冻结同一份脱敏输入与预期'); return done('输入和预期已冻结，可以比较两个版本的预置输出。', { item: item });
  };
  function evaluateCase(item) {
    var f = item.frozen;
    if (!f.truthKnown) return { known: false, baselineCorrect: null, candidateCorrect: null, outcome: '无真值 · 不计正确率', regression: false };
    var before = f.baseline === f.expected, after = f.candidate === f.expected;
    return { known: true, baselineCorrect: before, candidateCorrect: after, regression: before && !after,
      outcome: before && !after ? '发生退化' : !before && after ? '预置问题已改善' : after ? '保持正确' : '问题仍未解决' };
  }
  R.ops.replayCase = function (payload) {
    init(); ensureCases(); if (!readable()) return fail('当前角色不能运行难例回放。');
    payload = payload || {};
    var samples = payload.id ? R.s.hardCases.filter(function (item) { return item.id === payload.id; }) : R.s.hardCases.filter(function (item) { return item.frozen; });
    if (!samples.length || samples.some(function (item) { return !item.frozen; })) return fail('请先冻结需要回放的样例。');
    samples.forEach(function (item) {
      var result = evaluateCase(item);
      item.replays = arr(item.replays); item.replays.push(freeze(Object.assign({ id: item.id + '-REPLAY-' + (item.replays.length + 1), at: now(),
        baselineVersion: '预置基线-1', candidateVersion: '预置候选-2', input: clone(item.frozen), simulated: true }, result)));
    });
    log('难例回放', '使用冻结输入比较预置版本'); return done('回放完成，结果仅说明预置输出的差异。', { summary: regressionStats() });
  };
  function regressionStats() {
    var tested = R.s.hardCases.filter(function (item) { return arr(item.replays).length; });
    var known = tested.filter(function (item) { return item.replays[item.replays.length - 1].known; });
    var records = known.map(function (item) { return item.replays[item.replays.length - 1]; });
    return { tested: tested.length, known: known.length, unknown: tested.length - known.length,
      baselineCorrect: records.filter(function (row) { return row.baselineCorrect; }).length,
      candidateCorrect: records.filter(function (row) { return row.candidateCorrect; }).length,
      improved: records.filter(function (row) { return !row.baselineCorrect && row.candidateCorrect; }).length,
      regressions: records.filter(function (row) { return row.regression; }).length,
      counterexamples: known.filter(function (item) { return item.frozen.counterexample; }).length,
      counterexamplesKept: known.filter(function (item) { return item.frozen.counterexample && item.replays[item.replays.length - 1].candidateCorrect; }).length };
  }
  R.ops.exportRegression = function () {
    init(); if (!readable()) return fail('当前角色不能导出难例记录。');
    var data = { simulated: true, note: '预置输出回放，不代表真实识别性能；无真值样例排除正确率分母', at: now(), summary: regressionStats(), samples: clone(R.s.hardCases.filter(function (item) { return item.frozen; })) };
    download('难例预置回放对比.json', data); return { ok: true, data: data };
  };

  function stratum(report) {
    var c = report.snapshot || {}, checks = arr(c.vehicles).reduce(function (all, vehicle) { return all.concat(arr(vehicle.checks)); }, []);
    if (checks.some(function (check) { return check.result === '已批准条款豁免'; }) || /新版式|刚修复|特批|豁免/.test(c.scenario || '')) return '高风险定向';
    if (report.conclusion !== '凭证审核通过') return '自动拦截后复核';
    if (Number(report.materialVersion) > 1 || arr(c.vehicles).some(function (vehicle) { return arr(vehicle.fields).some(function (f) { return f.human !== null && f.human !== undefined; }); })) return '更正或补件通过';
    return '普通自动通过';
  }
  function stableRank(value) {
    var hash = 2166136261;
    String(value).split('').forEach(function (character) { hash = Math.imul(hash ^ character.charCodeAt(0), 16777619) >>> 0; });
    return hash;
  }
  function findInspection(batchId, itemId) {
    var batch = R.s.quality.batches.find(function (row) { return row.id === batchId; });
    var item = batch && batch.items.find(function (row) { return row.id === itemId; });
    return { batch: batch, item: item };
  }
  R.ops.createQualityBatch = function (payload) {
    init(); if (!allowed(['质检人员', '审核负责人'])) return fail('当前角色不能建立质检批次。');
    payload = payload || {};
    var stage = payload.stage || R.s.quality.stage, min = Number(payload.minimum || 1);
    if (STAGES.indexOf(stage) === -1 || !Number.isInteger(min) || min < 1 || min > 1000) return fail('请选择抽检阶段，并填写 1 至 1000 的演示最低样本量。');
    var candidates = R.s.archives.slice().sort(function (a, b) { return a.id.localeCompare(b.id); });
    if (!candidates.length) return fail('请先保存至少一份审核报告，质检只读取已冻结的报告版本。');
    var key = [stage, min, candidates.map(function (row) { return row.id; }).join(',')].join('|');
    var old = R.s.quality.batches.find(function (row) { return row.key === key; });
    if (old) { R.ui.opsBatchId = old.id; return done('相同候选范围沿用原抽样结果，不重新换样。', { batch: old, reused: true }); }
    var batch = { id: 'QC-' + String(R.s.quality.batches.length + 1).padStart(3, '0'), key: key, at: now(), stage: stage,
      minimum: min, proposed: true, candidateIds: candidates.map(function (row) { return row.id; }), strata: [], items: [] };
    ['普通自动通过', '高风险定向', '更正或补件通过', '自动拦截后复核'].forEach(function (kind) {
      var pool = candidates.filter(function (report) { return stratum(report) === kind; });
      var rate = stage === '影子运行' || kind === '高风险定向' ? 1 : kind === '普通自动通过' ? (stage === '小流量试运行' ? .1 : .03) : null;
      var take = rate === null ? Math.min(pool.length, min) : Math.min(pool.length, Math.max(min, Math.ceil(pool.length * rate)));
      var chosen = pool.slice().sort(function (a, b) { return stableRank(a.id + '|' + kind) - stableRank(b.id + '|' + kind) || a.id.localeCompare(b.id); }).slice(0, take);
      batch.strata.push({ kind: kind, population: pool.length, selected: chosen.length, proposedRate: rate,
        note: rate === null ? '本演示保留最低样本量；正式比例待确认' : '建议比例，待业务与质检人力确认' });
      chosen.forEach(function (report) {
        batch.items.push({ id: batch.id + '-' + report.id, reportId: report.id, caseId: report.caseId, stratum: kind,
          materialVersion: report.materialVersion, auditVersion: report.auditVersion, snapshot: clone(report.snapshot),
          systemConclusion: report.conclusion, state: '待独立判断', judgment: null, revealed: false, adjudication: null });
      });
    });
    R.s.quality.stage = stage; R.s.quality.batches.push(batch); R.ui.opsBatchId = batch.id; R.ui.opsInspectionId = batch.items[0] && batch.items[0].id;
    log('质检批次', '按固定候选范围建立分层抽检'); return done('抽检批次已固定，先独立判断，再查看系统结论。', { batch: batch, reused: false });
  };
  R.ops.submitInspection = function (payload) {
    init(); payload = payload || {};
    if (!allowed(['质检人员'])) return fail('请切换到质检人员，先完成独立判断。');
    var found = findInspection(payload.batchId, payload.id), item = found.item;
    if (!item) return fail('未找到抽检项。');
    if (item.judgment) return fail('独立判断已留存，不能在揭示系统结论后改写。');
    if (['通过', '存在问题', '无法确认'].indexOf(payload.conclusion) === -1 || !String(payload.evidence || '').trim()) return fail('请填写独立结论及所查看的页位、区域与判断依据。');
    if (['识别', '解析', '归集', '记录选择', '比对', '人工处置', '交接', '未发现问题'].indexOf(payload.attribution) === -1) return fail('请选择错误归因。');
    if (payload.severity === '关键错误放行' && payload.conclusion !== '存在问题') return fail('关键错误放行需明确记录存在的问题。');
    item.judgment = freeze({ conclusion: payload.conclusion, evidence: payload.evidence.trim(), attribution: payload.attribution,
      severity: payload.severity || '普通质量问题', inspector: R.s.role, at: now() });
    item.state = '已形成独立判断';
    if (payload.severity === '关键错误放行' && item.systemConclusion === '凭证审核通过') {
      var scope = pauseScope({ caseId: item.caseId, scenario: item.snapshot.scenario, ruleId: item.snapshot.ruleId, source: '质检严重事件', reason: '质检发现关键错误放行，冻结结论并追溯同条件案件' });
      item.holdId = scope && scope.id;
    }
    log('质检判断', '保存独立判断与证据位置', item.caseId);
    return done('独立判断已保存，可以揭示系统结论进行对照。', { item: item });
  };
  R.ops.revealInspection = function (payload) {
    init(); if (!allowed(['质检人员', '审核负责人', '独立复核人'])) return fail('当前角色不可查看质检对照。');
    var item = findInspection(payload && payload.batchId, payload && payload.id).item;
    if (!item || !item.judgment) return fail('必须先保存独立判断，再查看系统结论。');
    item.revealed = true;
    var matches = item.judgment.conclusion === '通过' ? item.systemConclusion === '凭证审核通过' : item.systemConclusion !== '凭证审核通过' && item.judgment.conclusion === '存在问题';
    item.disagreement = !matches;
    if (!item.adjudication) item.state = matches ? '对照完成' : '待独立复核';
    log('质检对照', '在独立判断后揭示系统结论', item.caseId);
    return done(matches ? '已完成同版本对照。' : '意见不一致，已进入独立复核，双方意见均保留。', { item: item });
  };
  R.ops.adjudicateInspection = function (payload) {
    init(); if (!allowed(['审核负责人', '独立复核人'])) return fail('争议须由独立复核人或审核负责人裁定。');
    var item = findInspection(payload && payload.batchId, payload && payload.id).item;
    if (!item || !item.revealed || !item.disagreement) return fail('当前没有待裁定的质检争议。');
    if (item.adjudication) return fail('该争议已经裁定，原裁定只读。');
    if (item.judgment.inspector === R.s.role) return fail('初次质检人与争议裁定人必须分开。');
    if (['系统结论有误', '质检判断有误', '证据不足，继续复核'].indexOf(payload.decision) === -1 || !String(payload.evidence || '').trim()) return fail('请记录裁定结果与独立复核依据。');
    item.adjudication = freeze({ decision: payload.decision, evidence: payload.evidence.trim(), reviewer: R.s.role, at: now() });
    item.state = payload.decision === '证据不足，继续复核' ? '升级处理' : '已裁定';
    log('质检争议', '独立复核留存裁定', item.caseId);
    return done('裁定已留存；暂停范围不会因此自动恢复。', { item: item });
  };
  R.ops.freezeScope = function (payload) {
    init(); if (!allowed(['审核负责人', '质检人员'])) return fail('当前角色不能暂停场景自动通过。');
    if (!String(payload && payload.reason || '').trim()) return fail('请填写暂停原因。');
    var scope = pauseScope(payload); if (!scope) return fail('请选择具体场景或规则范围。');
    return done('已暂停该范围自动通过，并建立同条件案件的追溯复核任务。', { scope: scope });
  };
  R.ops.recordQualityFix = function (payload) {
    init(); if (!allowed(['审核负责人', '独立复核人'])) return fail('当前角色不能登记修复验证。');
    var item = findInspection(payload && payload.batchId, payload && payload.id).item;
    if (!item || !item.judgment) return fail('请先完成质检。');
    if (!payload.version || !payload.regression || !payload.independentEvidence) return fail('请填写修复版本、回归记录与独立验证依据。');
    item.fix = { version: payload.version, regression: payload.regression, independentEvidence: payload.independentEvidence, at: now(), recorder: R.s.role };
    log('质检修复', '登记修复版本与验证依据', item.caseId); return done('已记录修复与验证依据，恢复放量仍需单独批准。', { item: item });
  };
  R.ops.regressionStats = function () { init(); return regressionStats(); };
  R.ops.reportGates = function (c) { init(); return gates(c || R.c()); };

  function evidenceView(saved, key, controls) {
    var vehicles = arr(saved && saved.vehicles), pages = [];
    vehicles.forEach(function (vehicle) { arr(vehicle.pages).forEach(function (page) { pages.push({ page: page, vehicle: vehicle }); }); });
    var selected = pages.find(function (item) { return item.page.id === R.ui[key]; }) || pages[0];
    if (!selected) return '<div class="empty">该版本未留存可展示的原图。</div>';
    var html = '<div class="toolbar">' + pages.map(function (item) { return button(item.vehicle.label + ' · ' + item.page.type + ' / ' + item.page.logicalPage,
      controls || 'evidencePage', { key: key, page: item.page.id }, selected === item); }).join('') + '</div><div class="notice-line">只查看所选历史版本的原件与定位，不读取当前案件影像。</div>';
    return html + (R.evidence ? R.evidence(selected.page.id, selected.vehicle) : '<div class="inline-info">' + e(selected.page.evidence || selected.page.originalId) + '</div>') +
      info('原件标识', selected.page.originalId) + info('页位与归属', text(selected.page.logicalPage) + ' · ' + text(selected.page.bookId));
  }
  function snapshotDetails(saved, includeValues) {
    if (!saved) return '<div class="alert warning">该条历史未保存完整快照，仅能查看操作摘要。</div>';
    var html = '<div class="grid-2"><div>' + info('案件', saved.id) + info('材料 / 审核版本', 'M' + saved.materialVersion + ' / V' + saved.auditVersion) +
      info('规则版本', saved.ruleId) + '</div><div>' + info('业务类型', saved.businessType) + info('审核时点', saved.businessAt) + info('放款方式', saved.loanMode) + '</div></div>';
    arr(saved.vehicles).forEach(function (vehicle) {
      html += '<h3>' + e(vehicle.label) + ' · ' + e(vehicle.bookId) + '</h3>';
      if (includeValues) html += table(['字段', '原始读取', '人工更正', '比较值', '来源与状态'], arr(vehicle.fields).map(function (f) {
        return [e(f.name), e(f.raw), e(f.human), e(f.comparison), '机器：' + e(f.source && f.source.pageId) + '<br>采用：' + e((f.humanSource || f.source) && (f.humanSource || f.source).pageId) + '<br>' + e(f.status)];
      }));
      html += table(['核验项', '当时结果', '规则与证据'], arr(vehicle.checks).map(function (check) {
        return [e(check.fieldName), badge(check.result, check.result === '一致' ? 'success' : 'warning'), e(check.reason) + '<br>' + e(check.clause && (check.clause.id || check.clause))];
      }));
    });
    return html;
  }
  function reportDetail(report) {
    if (!report) return '<div class="empty"><h3>尚未归档报告</h3><p>当前条件不足时也可保存待处理报告，留下当时的依据。</p></div>';
    var html = '<div class="toolbar between"><div><h3>' + e(report.id) + '</h3><p class="muted">' + e(date(report.createdAt)) + ' · 旧报告只读</p></div>' + badge(report.conclusion, report.conclusion === '凭证审核通过' ? 'success' : 'warning') + '</div>' +
      '<div class="grid-2"><div>' + info('材料版本 / 审核版本', 'M' + report.materialVersion + ' / V' + report.auditVersion) + info('规则版本', report.ruleVersion) + '</div><div>' +
      info('业务结论', report.conclusion) + info('技术交接', technical(report)) + '</div></div>' +
      '<div class="alert' + (report.blockers.length ? ' warning' : ' success') + '"><strong>生成当时的凭证材料结论</strong><p>' + e(report.blockers.length ? report.blockers.join('；') : '必检项目已完成，未发现需要继续处理的材料问题。') + '</p><p>不构成授信审批或放款决定。</p></div>';
    html += '<details><summary>查看该审核版完整字段与核验依据</summary>' + snapshotDetails(report.snapshot, true) + '</details>';
    html += '<details open><summary>查看报告绑定的旧版原图</summary>' + evidenceView(report.snapshot, 'opsReportPage') + '</details>';
    html += '<div class="toolbar">' + button('演示回执超时', 'deliverReport', { id: report.id, result: 'timeout' }, false, !allowed(EDIT_ROLES) || technical(report) === '已送达（演示）') +
      button(technical(report).indexOf('超时') !== -1 ? '重发同版报告并送达' : '演示发送并送达', 'deliverReport', { id: report.id, result: 'delivered' }, true, !allowed(EDIT_ROLES) || technical(report) === '已送达（演示）') +
      button('导出完整报告', 'exportReport', { id: report.id }) + button('查看版本轨迹', 'openHistory', { report: report.id }) + '</div>';
    html += table(['回传尝试', '时间', '技术状态'], arr(report.delivery && report.delivery.history).map(function (row) { return [e(row.attempt), e(date(row.at)), e(row.state)]; }), '暂无回传记录，未向外部系统发送数据');
    return html;
  }
  R.views.reports = {
    render: function () {
      init(); if (!readable()) return denied();
      var c = R.c(), ready = gates(c), all = R.s.archives.filter(function (row) { return row.caseId === c.id; });
      var selected = all.find(function (row) { return row.id === R.ui.opsReportId; }) || all[all.length - 1];
      return '<div class="stack">' + demoNote() + panel('当前版报告', '<div class="grid-2"><div>' + info('当前版本', 'M' + c.materialVersion + ' / V' + c.auditVersion) +
        info('必检完成', ready.completed + ' / ' + ready.total) + '</div><div>' + info('可形成的结论', ready.pass ? '凭证审核通过' : '待处理') +
        info('归档原则', '同案、同材料、同审核与规则版本仅一份') + '</div></div>' +
        (ready.blockers.length ? '<div class="alert warning">' + ready.blockers.map(function (b) { return '<p>' + e(b) + '</p>'; }).join('') + '</div>' : '<div class="alert success">当前演示核验条件完整，可保存本版报告。</div>') +
        '<div class="toolbar">' + button('保存当前审核版报告', 'generateReport', {}, true, !allowed(EDIT_ROLES)) + '</div>') +
        panel('报告档案', '<div class="toolbar">' + all.slice().reverse().map(function (row) { return button(row.id + ' · V' + row.auditVersion, 'selectReport', { id: row.id }, selected === row); }).join('') + '</div>' + reportDetail(selected)) + '</div>';
    }, bind: function () { bind(); }
  };
  function historyItems() {
    var rows = [];
    arr(R.s.cases).forEach(function (c) {
      arr(c.revisions).forEach(function (revision, index) {
        var saved = revision.snapshot || (revision.vehicles ? revision : null);
        rows.push({ id: 'revision-' + c.id + '-' + (revision.id || index), caseId: c.id, type: '审核版本', at: revision.at || revision.createdAt || revision.time,
          auditVersion: revision.auditVersion || saved && saved.auditVersion, materialVersion: revision.materialVersion || saved && saved.materialVersion,
          operation: revision.operation || revision.reason || '保存审核版本', snapshot: saved });
      });
    });
    R.s.archives.forEach(function (report) { rows.push({ id: 'report-' + report.id, caseId: report.caseId, type: '报告归档', at: report.createdAt,
      auditVersion: report.auditVersion, materialVersion: report.materialVersion, operation: '保存审核报告', reportId: report.id, conclusion: report.conclusion, snapshot: report.snapshot }); });
    R.s.events.forEach(function (event, index) { rows.push({ id: 'event-' + (event.id || index), caseId: event.caseId, type: '操作摘要', at: event.at || event.time,
      field: event.fieldName || event.field || '业务操作', operation: event.operation || event.action || '操作已记录', snapshot: null }); });
    return rows.sort(function (a, b) { return (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0); });
  }
  R.ops.historyItems = function () { init(); return historyItems(); };
  R.views.history = {
    render: function () {
      init(); if (!readable()) return denied();
      var query = String(R.ui.opsHistoryQuery || '').trim().toLowerCase();
      var rows = historyItems().filter(function (row) {
        return (!R.ui.opsHistoryCase || R.ui.opsHistoryCase === 'all' || row.caseId === R.ui.opsHistoryCase) &&
          (!R.ui.opsHistoryType || R.ui.opsHistoryType === 'all' || row.type === R.ui.opsHistoryType) &&
          (!query || [row.caseId, row.type, row.operation, row.field, row.auditVersion].join(' ').toLowerCase().indexOf(query) !== -1);
      });
      var selected = rows.find(function (row) { return row.id === R.ui.opsHistoryId; }) || rows[0];
      var filters = '<form id="ops-history-form" class="toolbar">' + field('案件', select('ops-history-case', [{ value: 'all', label: '全部已授权演示案件' }].concat(arr(R.s.cases).map(function (c) { return { value: c.id, label: c.id }; })), R.ui.opsHistoryCase || 'all')) +
        field('记录类型', select('ops-history-type', ['all', '审核版本', '报告归档', '操作摘要'].map(function (value) { return { value: value, label: value === 'all' ? '全部类型' : value }; }), R.ui.opsHistoryType || 'all')) +
        field('关键词', input('ops-history-query', '案件、字段或操作类型', R.ui.opsHistoryQuery || '')) + '<button class="btn primary" type="submit">查询</button>' + button('重置筛选', 'resetHistory') + '</form>';
      var details = selected ? '<div class="toolbar between"><h3>' + e(selected.type) + ' · ' + e(selected.caseId) + '</h3><span class="muted">' + e(date(selected.at)) + '</span></div>' +
        info('操作类型', selected.operation) + (selected.snapshot ? snapshotDetails(selected.snapshot, false) +
          '<details open><summary>查看该审核版原图与证据位置</summary>' + evidenceView(selected.snapshot, 'opsHistoryPage') + '</details>' +
          '<p class="muted">普通日志只显示字段和操作类型；完整字段值按报告访问范围查看。</p>' +
          (selected.reportId ? button('打开该版完整报告', 'openReport', { id: selected.reportId, case: selected.caseId }) : '') :
          '<div class="alert">该记录仅保留脱敏操作摘要，不包含原值、人工改值、姓名或合同原文。</div>') : '<div class="empty">没有符合条件的记录。</div>';
      return '<div class="stack">' + panel('查询历史', filters) + panel('版本与操作轨迹', table(['记录时间', '案件 / 版本', '记录类型', '操作', '详情'], rows.map(function (row) {
        return [e(date(row.at)), e(row.caseId) + (row.auditVersion ? '<br>M' + e(row.materialVersion) + ' / V' + e(row.auditVersion) : ''), e(row.type), e(row.operation), button('查看', 'selectHistory', { id: row.id }, selected === row)];
      }))) + panel('历史详情', details) + '</div>';
    }, bind: function () { bind(); }
  };
  R.views.cases = {
    render: function () {
      init(); ensureCases(); if (!readable()) return denied();
      var filter = R.ui.opsCaseType || 'all', rows = R.s.hardCases.filter(function (item) { return filter === 'all' || item.type === filter; });
      var selected = rows.find(function (item) { return item.id === R.ui.opsCaseId; }) || rows[0], stats = regressionStats();
      var displayed = selected && (selected.frozen || selected);
      var summary = '<div class="grid-2"><div>' + info('已回放 / 有真值样例', stats.tested + ' / ' + stats.known) + info('无真值，不计正确率分母', stats.unknown) +
        info('预置基线正确 / 预置候选正确', stats.baselineCorrect + ' / ' + stats.candidateCorrect) + '</div><div>' + info('预置改善 / 退化', stats.improved + ' / ' + stats.regressions) +
        info('正确反例保持', stats.counterexamplesKept + ' / ' + stats.counterexamples) + info('当前回放判断', stats.regressions ? '存在退化，候选版本不可据此通过' : stats.known ? '本次预置输出未见退化，仍需真实验收' : '尚未回放') + '</div></div>';
      var detail = selected ? '<h3>' + e(selected.title) + '</h3><p>' + e(selected.basis) + '</p>' + info('来源', selected.source) +
        info('真值状态', selected.truthKnown ? '有依据的预期' : '无真值') + info('样例状态', selected.frozen ? '输入已冻结' : '待冻结') +
        table(['预期', '预置基线输出', '预置候选输出'], [[e(displayed.truthKnown ? displayed.expected : '无真值，不设置答案'), e(displayed.baseline), e(displayed.candidate)]]) +
        '<div class="toolbar">' + button('冻结该样例', 'freezeCase', { id: selected.id }, false, !!selected.frozen) + button('同输入回放两版本', 'replayCase', { id: selected.id }, true, !selected.frozen) + '</div>' +
        table(['回放时间', '结果', '版本'], arr(selected.replays).slice().reverse().map(function (replay) { return [e(date(replay.at)), badge(replay.outcome, replay.regression ? 'danger' : replay.known ? 'success' : 'neutral'), e(replay.baselineVersion + ' / ' + replay.candidateVersion)]; })) : '<div class="empty">暂无此类难例。</div>';
      var form = '<form id="ops-case-form" class="stack"><div class="grid-2">' + field('难例名称', input('ops-case-title', '描述具体问题', '')) + field('类型', select('ops-case-type', TYPES)) +
        field('来源定位', input('ops-case-source', '脱敏样例编号与页位', '')) + field('预期依据', input('ops-case-basis', '人工核定或外部依据的位置', '')) +
        field('真值状态', select('ops-case-truth', ['无真值', '有可核实真值'])) + field('预期结果', input('ops-case-expected', '无真值时留空', '')) +
        field('已留存的基线输出', input('ops-case-baseline', '用于固定输入对照', '')) + field('已留存的候选输出', input('ops-case-candidate', '不自动调用模型', '')) + '</div>' +
        '<label><input type="checkbox" id="ops-case-desensitized"> 已确认完整脱敏，含 VIN 后四位、姓名与地址</label><label><input type="checkbox" id="ops-case-counterexample"> 这是应持续判对的安全反例</label><button class="btn primary" type="submit">登记难例</button></form>';
      return '<div class="stack">' + demoNote() + panel('同输入版本回放', summary + '<p class="muted">本页与独立盲测集分开。下列计数来自预置或手动录入的输出，不是模型性能。</p><div class="toolbar">' + button('回放全部已冻结样例', 'replayCase', {}, true) + button('导出回放对比', 'exportRegression') + '</div>') +
        panel('脱敏难例清单', field('问题类型', select('ops-case-filter', [{ value: 'all', label: '全部类型' }].concat(TYPES), filter)) +
          table(['样例', '类型', '真值 / 输入', '详情'], rows.map(function (item) { return [e(item.title), e(item.type), e(item.truthKnown ? '有真值' : '无真值') + ' / ' + e(item.frozen ? '已冻结' : '未冻结'), button('查看', 'selectHardCase', { id: item.id }, selected === item)]; }))) +
        panel('难例详情', detail) + panel('登记新的脱敏难例', form) + '</div>';
    }, bind: function () { bind(); }
  };
  function inspectionDetail(batch, item) {
    if (!item) return '<div class="empty">当前批次没有抽检项。</div>';
    var html = '<div class="toolbar between"><h3>' + e(item.caseId) + ' · M' + e(item.materialVersion) + ' / V' + e(item.auditVersion) + '</h3>' + badge(item.state, item.state === '待独立复核' ? 'warning' : 'neutral') + '</div>' +
      '<p class="muted">固定原件与同版本材料。独立判断保存之前不展示系统结论。</p>' + evidenceView(item.snapshot, 'opsInspectionPage') +
      table(['核验背景', '内容'], [[e('放款方式 / 业务类型'), e(item.snapshot.loanMode) + ' / ' + e(item.snapshot.businessType)], [e('审核时点'), e(item.snapshot.businessAt)], [e('适用规则'), e(item.snapshot.ruleId)]]);
    if (!item.judgment) {
      html += '<form id="ops-inspection-form" class="stack" data-batch="' + e(batch.id) + '" data-id="' + e(item.id) + '"><div class="grid-2">' +
        field('独立质检结论', select('ops-inspection-result', ['通过', '存在问题', '无法确认'])) + field('错误归因', select('ops-inspection-cause', ['未发现问题', '识别', '解析', '归集', '记录选择', '比对', '人工处置', '交接'])) +
        field('严重程度', select('ops-inspection-severity', ['普通质量问题', '关键错误放行', '未发现问题'])) + '</div>' +
        field('证据页位与判断依据', '<textarea id="ops-inspection-evidence" placeholder="先依据原图形成独立判断"></textarea>') +
        '<button class="btn primary" type="submit"' + (!allowed(['质检人员']) ? ' disabled' : '') + '>保存独立判断</button></form>';
    } else {
      html += info('已保存的独立结论', item.judgment.conclusion) + info('证据位置与依据', item.judgment.evidence) + info('错误归因 / 严重程度', item.judgment.attribution + ' / ' + item.judgment.severity);
      if (!item.revealed) html += button('揭示系统结论并对照', 'revealInspection', { batch: batch.id, id: item.id }, true);
      else {
        html += '<div class="alert' + (item.disagreement ? ' warning' : ' success') + '"><strong>当时系统结论：' + e(item.systemConclusion) + '</strong><p>' + (item.disagreement ? '双方意见不一致，不能直接把任一方当作真值。' : '同版本对照已完成。') + '</p></div>';
        if (item.disagreement && !item.adjudication) html += '<form id="ops-adjudication-form" class="stack" data-batch="' + e(batch.id) + '" data-id="' + e(item.id) + '">' +
          field('独立复核裁定', select('ops-adjudication-decision', ['系统结论有误', '质检判断有误', '证据不足，继续复核'])) +
          field('独立依据', '<textarea id="ops-adjudication-evidence"></textarea>') + '<button class="btn primary" type="submit"' + (!allowed(['审核负责人', '独立复核人']) ? ' disabled' : '') + '>留存独立裁定</button></form>';
        if (item.adjudication) html += info('独立裁定', item.adjudication.decision) + info('裁定依据', item.adjudication.evidence);
      }
      if (item.holdId) html += '<div class="alert danger">已冻结相关自动结论并暂停同场景、同规则自动通过；追溯复核范围见运行监控。</div>';
      if (item.fix) html += info('修复版本', item.fix.version) + info('回归记录', item.fix.regression) + info('独立验证', item.fix.independentEvidence);
      if (allowed(['审核负责人', '独立复核人'])) html += '<details><summary>登记修复版本与后续验证</summary><form id="ops-fix-form" class="stack" data-batch="' + e(batch.id) + '" data-id="' + e(item.id) + '">' +
        field('修复版本', input('ops-fix-version', '规则或配置版本', '')) + field('冻结回归记录', input('ops-fix-regression', '回归记录编号及结果', '')) +
        field('独立验证依据', input('ops-fix-independent', '独立验证样本与结论位置', '')) + '<button class="btn" type="submit">保存验证依据</button></form></details>';
    }
    return html;
  }
  R.views.quality = {
    render: function () {
      init(); if (!allowed(['质检人员', '审核负责人', '独立复核人'])) return denied();
      var batches = R.s.quality.batches, selected = batches.find(function (batch) { return batch.id === R.ui.opsBatchId; }) || batches[batches.length - 1];
      var item = selected && (selected.items.find(function (row) { return row.id === R.ui.opsInspectionId; }) || selected.items[0]);
      var header = '<div class="alert"><strong>先独立判断，后查看系统结论</strong><p>普通随机抽检与高风险定向抽检分别报告；生产转人工不计作独立质检。</p></div>' +
        table(['阶段 / 分层', 'PRD 建议', '本演示处理'], [['影子运行', '100%', '固定候选报告全部纳入'], ['小流量普通自动通过', '随机 10%', '固定候选范围按确定顺序选样'], ['稳定期普通自动通过', '3% + 最低样本量', '最低量可设置，正式数值待确认'], ['新版式 / 刚修复 / 关键字段特批豁免', '初期 100%', '单独保留高风险分层'], ['人工更正或补件通过 / 自动拦截', '各自独立分层', '本演示各取最低样本量，正式比例待确认']].map(function (row) { return row.map(e); })) +
        '<p class="muted">以上比例均为建议，需业务风险与质检人力确认。这里的选样只演示批次固定机制，不能替代生产随机抽样。</p><form id="ops-batch-form" class="toolbar">' +
        field('阶段', select('ops-quality-stage', STAGES, R.s.quality.stage)) + field('演示最低样本量', '<input id="ops-quality-minimum" type="number" min="1" max="1000" value="1">') +
        '<button class="btn primary" type="submit"' + (!allowed(['质检人员', '审核负责人']) ? ' disabled' : '') + '>建立固定抽检批次</button></form>';
      var list = '<div class="toolbar">' + batches.slice().reverse().map(function (batch) { return button(batch.id + ' · ' + batch.stage, 'selectBatch', { id: batch.id }, batch === selected); }).join('') + '</div>';
      if (selected) {
        list += table(['分层', '候选 / 抽取', '口径'], selected.strata.map(function (layer) { return [e(layer.kind), e(layer.population + ' / ' + layer.selected), e(layer.note)]; }));
        list += table(['冻结案件与报告', '分层', '质检状态', '操作'], selected.items.map(function (row) { return [e(row.caseId) + '<br>' + e(row.reportId), e(row.revealed ? row.stratum : '独立判断后揭示'), badge(row.state), button('独立核查', 'selectInspection', { id: row.id }, row === item)]; }));
      } else list += '<div class="empty">尚无批次；先保存审核报告，再建立抽检。</div>';
      return '<div class="stack">' + demoNote() + panel('抽检方案与批次', header) + panel('固定抽检清单', list) + (selected ? panel('同版本独立质检', inspectionDetail(selected, item)) : '') + '</div>';
    }, bind: function () { bind(); }
  };
  function monitorRows() {
    var cases = arr(R.s.cases), tasks = cases.reduce(function (all, c) { return all.concat(arr(c.tasks)); }, []);
    var inspections = R.s.quality.batches.reduce(function (all, batch) { return all.concat(batch.items); }, []);
    var judged = inspections.filter(function (item) { return item.judgment; });
    var overdue = tasks.filter(function (task) { return task.overdue === true; });
    var pipelines = cases.map(function (c) { return c.pipeline || {}; });
    var repeats = R.s.archives.length - new Set(R.s.archives.map(function (row) { return row.archiveKey || [row.caseId, row.materialVersion, row.auditVersion, row.ruleId].join('|'); })).size;
    return { tasks: tasks, judged: judged, quality: [
      ['自动通过抽检错误率', '待独立裁定与足量统计', '随机分层与高风险定向分别报告，不推算全量错误率'],
      ['误报率 / 漏报率', '待采集', '明确统计单位、分母、窗口与豁免口径后验收'],
      ['各场景字段 / 记录准确率', '待接入真实输出与真值', '机器原始与人工更正后的结果分别统计'],
      ['无依据豁免', '待业务核验', '有批准条款和证据才允许豁免，不能把格式合法当依据'],
      ['已保存独立质检 / 严重事件', judged.length + ' / ' + judged.filter(function (item) { return item.judgment.severity === '关键错误放行'; }).length + ' 条本地演示记录', '按报告与审核版本保留，不表示生产发生率']
    ], human: [
      ['生产人工介入率', '待采集', '按生产案件分母统计，质检工作量不混入或抵消'],
      ['分流原因与当前任务', tasks.filter(function (task) { return task.state !== '已解决'; }).length + ' 条本地演示待办', '识别、解析、归集、记录选择、比对及交接分别归因'],
      ['接单等待 / 处理耗时', '待采集时间戳', '从进入队列、接单到处理完成分别计时'],
      ['积压 / 超时任务', tasks.filter(function (task) { return task.state !== '已解决'; }).length + ' / ' + overdue.length + ' 条本地演示记录', '没有正式 SLA，不据此判定生产达标'],
      ['补件回流 / 重复打开', '待接入完整事件', '按同一任务、材料与审核版本去重'],
      ['独立质检工作量 / 实际更正', judged.length + ' / ' + judged.filter(function (item) { return item.fix; }).length + ' 条本地演示记录', '单列质检拦截、重开与更正，不能用于改小生产介入率'],
      ['总人工成本', '待工时与成本口径', '生产处理、独立质检及质检后干预分别计入']
    ], system: [
      ['接口或处理失败', pipelines.filter(function (pipe) { return pipe.error; }).length + ' 个演示案件', '未接入真实服务，不计算线上可用率'],
      ['重试耗尽', pipelines.filter(function (pipe) { return pipe.exhausted === true; }).length + ' 个演示案件', '未定义生产重试上限，按明确标记统计'],
      ['单页耗时 / 队列等待', '待真实计时', '平均值与 P95 分开；不以浏览器渲染时长替代识别耗时'],
      ['报告回传超时', R.s.archives.filter(function (row) { return technical(row) === '回执超时（演示）'; }).length + ' 份演示报告', '重发同一报告，不增加归档或触发付款'],
      ['重复归档', repeats + ' 份本地演示重复键', '同案、材料、审核及规则版本保持幂等'],
      ['版本对应错误', R.s.archives.filter(function (row) { return !row.snapshot || row.auditVersion !== row.snapshot.auditVersion || row.materialVersion !== row.snapshot.materialVersion; }).length + ' 份演示报告', '历史图像绑定与旧版快照需持续校验']
    ] };
  }
  R.ops.monitorData = function () { init(); return clone(monitorRows()); };
  R.views.monitor = {
    render: function () {
      init(); var data = monitorRows(), c = R.c();
      var body = ['quality', 'human', 'system'].map(function (name, index) {
        return panel(['质量与安全', '人工处理与质检成本', '系统与结果交接'][index], table(['指标', '当前可见范围', '口径与边界'], data[name].map(function (row) { return row.map(e); })));
      }).join('');
      var holds = table(['暂停范围', '触发原因', '追溯案件', '状态'], R.s.quality.frozenScopes.map(function (scope) {
        return [e(scope.scenario) + ' / ' + e(scope.ruleId), e(scope.reason), arr(scope.affectedCases).map(e).join('<br>'), badge(scope.state, 'danger')];
      }), '暂无暂停范围');
      var pause = allowed(['审核负责人', '质检人员']) ? '<form id="ops-pause-form" class="stack"><p class="muted">按当前案件的场景及规则暂停自动通过，并追溯同条件案件。当前：' + e(c.scenario) + ' / ' + e(c.ruleId) + '</p>' +
        field('风险与暂停依据', '<textarea id="ops-pause-reason"></textarea>') + '<button class="btn danger" type="submit">暂停当前场景并创建追溯复核</button></form>' : '<p class="muted">由审核负责人或质检人员发起场景暂停。</p>';
      return '<div class="stack">' + '<div class="alert"><strong>本地流程状态与待采集指标</strong><p>下方计数只来自演示状态；未用预置结果替代真实质量、时延或人工介入率验收。</p></div>' + body +
        panel('严重事件与自动通过暂停', holds + pause + '<p class="muted">恢复放量须完成修复、冻结回归及独立验证，并由批准人单独确认；本原型不自动恢复生产范围。</p>') + '</div>';
    }, bind: function () { bind(); }
  };
  function value(id) { var node = document.getElementById(id); return node ? node.value : ''; }
  function checked(id) { var node = document.getElementById(id); return !!(node && node.checked); }
  function form(id, action) { var node = document.getElementById(id); if (node) node.onsubmit = function (event) { event.preventDefault(); action(node); }; }
  function bind() {
    document.querySelectorAll('[data-op]').forEach(function (node) {
      node.onclick = function () {
        var d = node.dataset, op = d.op;
        if (op === 'selectReport') { R.ui.opsReportId = d.id; R.render(); return; }
        if (op === 'selectHistory') { R.ui.opsHistoryId = d.id; R.render(); return; }
        if (op === 'selectHardCase') { R.ui.opsCaseId = d.id; R.render(); return; }
        if (op === 'selectBatch') { R.ui.opsBatchId = d.id; R.ui.opsInspectionId = null; R.render(); return; }
        if (op === 'selectInspection') { R.ui.opsInspectionId = d.id; R.render(); return; }
        if (op === 'evidencePage') { R.ui[d.key] = d.page; R.render(); return; }
        if (op === 'resetHistory') { R.ui.opsHistoryCase = 'all'; R.ui.opsHistoryType = 'all'; R.ui.opsHistoryQuery = ''; R.render(); return; }
        if (op === 'openHistory') { R.ui.opsHistoryId = 'report-' + d.report; R.ui.opsHistoryCase = 'all'; R.ui.opsHistoryType = 'all'; R.ui.opsHistoryQuery = ''; R.go('history'); return; }
        if (op === 'openReport') { R.s.activeCaseId = d.case; R.ui.opsReportId = d.id; R.go('reports'); return; }
        if (typeof R.ops[op] === 'function') R.ops[op]({ id: d.id, result: d.result, batchId: d.batch });
      };
    });
    form('ops-history-form', function () { R.ui.opsHistoryCase = value('ops-history-case'); R.ui.opsHistoryType = value('ops-history-type'); R.ui.opsHistoryQuery = value('ops-history-query'); R.render(); });
    var filter = document.getElementById('ops-case-filter'); if (filter) filter.onchange = function () { R.ui.opsCaseType = filter.value; R.render(); };
    form('ops-case-form', function () { R.ops.createHardCase({ title: value('ops-case-title'), type: value('ops-case-type'), source: value('ops-case-source'), basis: value('ops-case-basis'), truthKnown: value('ops-case-truth') === '有可核实真值', expected: value('ops-case-expected'), baseline: value('ops-case-baseline'), candidate: value('ops-case-candidate'), desensitized: checked('ops-case-desensitized'), counterexample: checked('ops-case-counterexample') }); });
    form('ops-batch-form', function () { R.ops.createQualityBatch({ stage: value('ops-quality-stage'), minimum: value('ops-quality-minimum') }); });
    form('ops-inspection-form', function (node) { R.ops.submitInspection({ batchId: node.dataset.batch, id: node.dataset.id, conclusion: value('ops-inspection-result'), attribution: value('ops-inspection-cause'), severity: value('ops-inspection-severity'), evidence: value('ops-inspection-evidence') }); });
    form('ops-adjudication-form', function (node) { R.ops.adjudicateInspection({ batchId: node.dataset.batch, id: node.dataset.id, decision: value('ops-adjudication-decision'), evidence: value('ops-adjudication-evidence') }); });
    form('ops-fix-form', function (node) { R.ops.recordQualityFix({ batchId: node.dataset.batch, id: node.dataset.id, version: value('ops-fix-version'), regression: value('ops-fix-regression'), independentEvidence: value('ops-fix-independent') }); });
    form('ops-pause-form', function () { R.ops.freezeScope({ caseId: R.c().id, reason: value('ops-pause-reason') }); });
  }
}());
