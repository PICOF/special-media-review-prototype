(function () {
  'use strict';

  // Public-safe fixtures only. These 17-character identifiers are not real or validated VINs.
  var GOOD = 'DEM0TEST00000008X';
  var WRONG = 'DEM0TEST0000000BX';
  var PARTIAL = 'DEM0TEST0000000?X';
  var SCENARIOS = [
    { id: 'disagree', number: '01', title: '字段读数有差异', subtitle: '第16字符待核对', description: '同一图像，两路在第 16 字符出现差异。以清晰原文核对后再修正。', quality: 'clear', ocr: WRONG, ai: GOOD },
    { id: 'agree', number: '02', title: '字段清晰可核对', subtitle: '字段可确认', description: '两路读数一致，且与预置清晰原文相符。只完成本字段核对。', quality: 'clear', ocr: GOOD, ai: GOOD },
    { id: 'shared_error', number: '03', title: '局部字符不清晰', subtitle: '局部证据不足', description: '预设两路共同误读，当前原图仍无法区分 8 / B。不能通过投票采信。', quality: 'ambiguous', ocr: WRONG, ai: WRONG },
    { id: 'unreadable', number: '04', title: '关键区域不可辨认', subtitle: '需要补充材料', description: '没有可采信的完整原文，保留缺字与拒答；不能从合同或上下文猜补。', quality: 'unreadable', ocr: PARTIAL, ai: null }
  ];
  var STATUS = {
    unloaded: ['待载入', 'neutral'], loaded: ['待双路读取', 'blue'], read: ['待读取结果分流', 'blue'],
    needs_review: ['待原文复核', 'warning'], needs_evidence: ['证据不足 · 待补拍', 'warning'],
    supplement_requested: ['已发起定向补拍', 'warning'], field_confirmed: ['本字段已核对', 'success']
  };
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function e(a, value) { return a.esc(value == null ? '' : String(value)); }
  function fixture(id) { return SCENARIOS.find(function (item) { return item.id === id; }) || SCENARIOS[0]; }
  function stamp() { return new Date().toISOString(); }
  function freshRun(id) {
    return { scenario: id, v: 0, r: 0, status: 'unloaded', evidence: null, outputs: null, adopted: null, rule: null, readings: [], corrections: [], supplements: [], events: [] };
  }
  function ensure(a) {
    if (!a.state.cooperation || a.state.cooperation.schema !== 1) {
      a.state.cooperation = { schema: 1, caseId: 'C19-DEMO', activeScenario: 'disagree', runs: {}, reports: [], nextReport: 1, events: [] };
    }
    var c = a.state.cooperation;
    if (!c.runs) c.runs = {};
    SCENARIOS.forEach(function (item) { if (!c.runs[item.id]) c.runs[item.id] = freshRun(item.id); });
    if (!SCENARIOS.some(function (item) { return item.id === c.activeScenario; })) c.activeScenario = 'disagree';
    return c;
  }
  function current(a) { var c = ensure(a); return c.runs[c.activeScenario]; }
  function record(a, run, text) {
    var snapshot=copy({caseId:'C19-DEMO',scenario:{id:run.scenario,title:fixture(run.scenario).title},v:run.v,r:run.r,status:run.status,evidence:run.evidence,outputs:run.outputs,adopted:run.adopted,rule:run.rule,corrections:run.corrections,supplements:run.supplements});
    var event = { id:'FV-'+Date.now()+'-'+ensure(a).events.length, at: stamp(), scenario: run.scenario, v: run.v, r: run.r, text: text, snapshot:snapshot };
    run.events.push(event);
    ensure(a).events.push(copy(event));
  }
  function evidenceFor(run, quality, supplementary) {
    return {
      id: 'C19-DEMO-' + run.scenario + '-V' + run.v,
      source: 'controlled-synthetic-fixture', synthetic: true, version: run.v,
      title: supplementary ? '登记证字段 · 预置补拍示意' : '登记证字段 · 预置原图示意',
      field: '车辆识别代号', location: '示意第 2 页 · 第 9 栏 · 第 16 字符',
      quality: quality, display: quality === 'clear' ? GOOD : PARTIAL,
      truth: quality === 'clear' ? GOOD : null,
      originalEditable: false,
      note: quality === 'clear' ? '第 16 字符边缘完整，当前合成原文可辨认。' : quality === 'ambiguous' ? '第 16 字符笔画残缺，当前证据不能区分 8 与 B。' : '第 16 字符区域不可辨认，没有可采信的完整原文。'
    };
  }
  function outputsFor(run) {
    var preset = fixture(run.scenario);
    var clearSupplement = run.v > 1 && run.evidence.quality === 'clear';
    var unreadable = run.evidence.quality === 'unreadable';
    var ocr = clearSupplement ? GOOD : unreadable ? PARTIAL : preset.ocr;
    var ai = clearSupplement ? GOOD : unreadable ? null : preset.ai;
    return {
      simulated: true, evidenceId: run.evidence.id, at: stamp(),
      inputBoundary: '同一证据图像；未输入合同、其他单据答案或对方识别结果',
      ocr: { label: 'OCR', value: ocr, complete: !!ocr && ocr.indexOf('?') < 0, note: unreadable ? '保留无法辨认字符，不补写。' : '按预置图像文本识别结果展示；不含业务判断。' },
      ai: { label: '多模态 AI', value: ai, complete: !!ai && ai.indexOf('?') < 0, note: unreadable ? '关键区域不可辨认，预置返回拒答。' : '独立查看同一示意图，不参考 OCR 结果。' }
    };
  }
  function knownChar(value, index) { return value && value[index] && value[index] !== '?' ? value[index] : null; }
  function alignment(run) {
    var o = run.outputs;
    if (!o) return { differences: [], unknown: [], complete: false, agreed: false };
    var differences = [], unknown = [];
    for (var i = 0; i < 17; i += 1) {
      var left = knownChar(o.ocr.value, i), right = knownChar(o.ai.value, i);
      if (!left || !right) unknown.push(i + 1);
      else if (left !== right) differences.push(i + 1);
    }
    return { differences: differences, unknown: unknown, complete: o.ocr.complete && o.ai.complete, agreed: o.ocr.complete && o.ai.complete && o.ocr.value === o.ai.value };
  }
  function judgeRun(a, run) {
    if (!run.outputs || !run.evidence) return false;
    var match = alignment(run), readable = run.evidence.quality === 'clear' && !!run.evidence.truth;
    run.rule = {
      id: 'COOP-DEMO-R1', version: 'DEMO-1', synthetic: true,
      scope: '仅用于本合成字段的证据分流，不替代材料审核、真实性核验或审批',
      sameImage: run.outputs.evidenceId === run.evidence.id, noContractAnswerInput: true,
      complete: match.complete, routesAgree: match.agreed, evidenceClear: readable,
      differences: match.differences, unknownPositions: match.unknown
    };
    run.adopted = null;
    if (!readable || !match.complete) {
      run.status = 'needs_evidence';
      run.rule.outcome = 'request_better_evidence';
      run.rule.reason = match.agreed ? '两路虽一致，但原图仍存疑，不能据此认定真值。需要定向补拍。' : '原图或完整读数不足，不能用模型猜测补齐原文。需要定向补拍。';
    } else if (match.agreed && run.outputs.ocr.value === run.evidence.truth) {
      run.status = 'field_confirmed';
      run.rule.outcome = 'field_confirmed_only';
      run.rule.reason = '两路完整结果一致，且与本预置清晰原文相符，仅完成本字段核对。';
      run.adopted = { value: run.evidence.truth, source: 'dual_read_with_clear_fixture_evidence', reason: run.rule.reason, evidenceId: run.evidence.id, v: run.v, r: run.r };
    } else {
      run.status = 'needs_review';
      run.rule.outcome = 'human_original_review';
      run.rule.reason = '原文清晰，但读数有差异或未与原文一致；请回到同一字段证据核对。';
    }
    record(a, run, '系统证据分流：' + run.rule.reason);
    return true;
  }
  var actions = {
    selectScenario: function (a, id) {
      if (!SCENARIOS.some(function (item) { return item.id === id; })) return { ok: false, error: '未知演示情形。' };
      ensure(a).activeScenario = id;
      delete a.ui.coopReportId;
      a.save();
      return { ok: true };
    },
    load: function (a) {
      var run = current(a);
      if (run.evidence) return { ok: false, error: '此独立情形已载入，请继续当前流程。' };
      run.v = 1; run.r = 0;
      run.evidence = evidenceFor(run, fixture(run.scenario).quality, false);
      run.status = 'loaded';
      record(a, run, '载入本情形预置证据 V1；尚未运行双路读取。');
      a.save();
      return { ok: true };
    },
    read: function (a) {
      var run = current(a);
      if (!run.evidence || run.outputs) return { ok: false, error: '请先载入证据；已有机器读数将保留，不重复覆盖。' };
      run.r += 1;
      run.outputs = outputsFor(run);
      run.readings.push({ v: run.v, r: run.r, evidence: copy(run.evidence), outputs: copy(run.outputs) });
      run.status = 'read';
      record(a, run, '模拟双路读取完成：相同证据分别送入 OCR 与多模态 AI，原始结果保留。');
      a.save();
      return { ok: true };
    },
    judge: function (a) {
      var run = current(a);
      if (!run.outputs || run.rule) return { ok: false, error: '请先完成双路读取；本轮已有分流结果。' };
      judgeRun(a, run); a.save();
      return { ok: true };
    },
    correct: function (a, input) {
      var run = current(a), value = String(input.value || '').trim(), reason = String(input.reason || '').trim();
      if (run.status !== 'needs_review' || !run.evidence || run.evidence.quality !== 'clear' || !run.evidence.truth) return { ok: false, error: '当前没有清晰原文依据，禁止猜填或直接采用模型答案。' };
      if (!value) return { ok: false, error: '请填写依据原图核对的完整合成标识。' };
      if (value !== run.evidence.truth) return { ok: false, error: '采用值与只读合成原文不符，请核对高亮的第 16 字符。' };
      if (!reason) return { ok: false, error: '请填写采用依据，说明原图位置与核对结果。' };
      if (!input.verified) return { ok: false, error: '请确认已独立核对原图，没有借用其他单据答案。' };
      run.r += 1;
      run.adopted = { value: value, source: 'human_original_review', reason: reason, evidenceId: run.evidence.id, v: run.v, r: run.r };
      run.corrections.push({ at: stamp(), v: run.v, r: run.r, evidenceId: run.evidence.id, machineOutputs: copy(run.outputs), adopted: copy(run.adopted) });
      run.status = 'field_confirmed';
      run.rule.outcome = 'human_confirmed_field_only';
      run.rule.reason = '人工依据同份清晰原文完成字段核对；机器原值保留，材料版本不变。';
      record(a, run, '人工原文核对完成，仅增加核验轮次。依据：' + reason);
      a.save();
      return { ok: true };
    },
    requestSupplement: function (a) {
      var run = current(a);
      if (run.status !== 'needs_evidence') return { ok: false, error: '仅证据不足情形需要发起本定向补拍。' };
      run.supplements.push({ id: 'COOP-SUP-' + run.scenario + '-' + (run.supplements.length + 1), status: 'requested', at: stamp(), fromVersion: run.v, field: '车辆识别代号', location: '第 16 字符及完整字段', requirement: '补充同一登记证完整页与字段清晰近照；保留页码和归属线索，避开反光、遮挡与运动模糊。不得以合同文字代替原图。' });
      run.status = 'supplement_requested';
      record(a, run, '生成定向补拍请求：同一登记证完整页与车辆标识字段清晰近照。');
      a.save();
      return { ok: true };
    },
    receiveSupplement: function (a, quality) {
      var run = current(a);
      if (run.status !== 'supplement_requested') return { ok: false, error: '请先发起本情形的定向补拍。' };
      if (quality !== 'clear' && quality !== 'still_unclear') return { ok: false, error: '只允许载入给定的补拍预置情形。' };
      run.v += 1; run.r += 1;
      run.evidence = evidenceFor(run, quality === 'clear' ? 'clear' : 'unreadable', true);
      run.outputs = outputsFor(run);
      run.adopted = null; run.rule = null;
      run.readings.push({ v: run.v, r: run.r, evidence: copy(run.evidence), outputs: copy(run.outputs) });
      var request = run.supplements[run.supplements.length - 1];
      request.status = 'received'; request.receivedAt = stamp(); request.newVersion = run.v; request.resultQuality = quality;
      record(a, run, '受理预置补拍证据，生成新材料版本；系统自动完成双路重读。');
      judgeRun(a, run);
      a.save();
      return { ok: true };
    },
    createReport: function (a) {
      var c = ensure(a), run = current(a);
      if (!run.rule) return { ok: false, error: '请先完成证据分流，再保存报告快照。' };
      var id = 'COOP-' + String(c.nextReport).padStart(4, '0'); c.nextReport += 1;
      var report = copy({ schema: 1, id: id, caseId: c.caseId, scenario: { id: run.scenario, title: fixture(run.scenario).title }, generatedAt: stamp(), v: run.v, r: run.r, evidence: run.evidence, outputs: run.outputs, adopted: run.adopted, rule: run.rule, status: run.status, corrections: run.corrections, readings: run.readings, supplements: run.supplements, events: run.events, boundary: '预置合成协作结果；仅字段核对，不包含真实OCR调用、权威核验、材料通过或审批决定。' });
      c.reports.unshift(report);
      a.ui.coopReportId = id;
      record(a, run, '保存只读协作报告快照 ' + id + '；后续补拍和更正不改写此快照。');
      a.save();
      return { ok: true, id: id, report: copy(report) };
    }
  };
  function statusBadge(a, status) {
    var labels = { unloaded: ['待核验', 'neutral'], loaded: ['待核验', 'blue'], read: ['待确认', 'blue'], needs_review: ['待复核', 'warning'], needs_evidence: ['待补充材料', 'warning'], supplement_requested: ['待接收补充材料', 'warning'], field_confirmed: ['字段已核对', 'success'] };
    var item = labels[status] || labels.unloaded;
    return a.badge(item[0], item[1]);
  }
  function prepare(a) {
    var run = current(a);
    if (!run.evidence) actions.load(a);
    if (!run.outputs) actions.read(a);
    if (!run.rule) actions.judge(a);
    return run;
  }
  function readableLog(text) {
    return String(text).replace(/多模态 AI/g, '复核读取').replace(/OCR/g, '初次读取').replace(/AI/g, '复核读取').replace(/双路/g, '两次').replace(/协作/g, '').replace(/模拟/g, '').replace(/预置/g, '样例').replace(/合成/g, '示例').replace(/真值/g, '可确认原文');
  }
  function reasonFor(run) {
    if (run.status === 'field_confirmed') return run.adopted && run.adopted.source === 'human_original_review' ? '已依据原图确认采用值，原始读取记录保留。' : '字段读取结果与清晰原文相符，已完成当前字段核对。';
    if (run.status === 'needs_review') return '第 16 字符的读取结果不一致，请依据原图完成核对。';
    if (run.status === 'supplement_requested') return '已记录补充要求，等待接收对应材料后重新核验。';
    return '当前图像不足以确认完整字段，请补充清晰材料。';
  }
  function glyphs(a, value, className, uncertain, highlighted) {
    return '<span class="coop-glyphs ' + (className || '') + '">' + Array.from({ length: 17 }, function (_, i) {
      var char = value && value[i] ? value[i] : '—';
      var focused = (highlighted || []).indexOf(i + 1) >= 0;
      var unknown = char === '?' || char === '—';
      return '<span class="coop-glyph' + (focused ? ' is-highlight' : '') + (unknown || (uncertain && i === 15) ? ' is-unknown' : '') + '" title="第 ' + (i + 1) + ' 字符">' + e(a, char) + '</span>';
    }).join('') + '</span>';
  }
  function evidenceCard(a, run) {
    var evidence = run.evidence, clear = evidence.quality === 'clear';
    return '<section class="panel coop-evidence-panel"><div class="panel-head"><h2>原图与字段定位</h2>' + a.badge(clear ? '原文清晰' : '局部待确认', clear ? 'success' : 'warning') + '</div><div class="panel-body"><div class="coop-paper" data-testid="coop-evidence"><div class="coop-paper-top"><span>登记证 · 第 2 页</span><span>原文只读 · V' + e(a, run.v) + '</span></div><div class="coop-paper-heading">车辆登记材料 · 字段摘录</div><div class="coop-paper-meta"><span>核验对象</span><strong>车辆 A</strong></div><div class="coop-paper-meta"><span>字段位置</span><strong>第 9 栏 · 车辆识别代号</strong></div><div class="coop-original-region"><span class="coop-region-label">车辆识别代号</span>' + glyphs(a, evidence.display, 'coop-original-code', !clear, [16]) + '<span class="coop-position-tip">↑ 第 16 字符：' + (clear ? '笔画完整' : evidence.quality === 'ambiguous' ? '8 / B 难以区分' : '区域遮挡') + '</span></div><div class="coop-paper-seal">字段定位区域 · 保留原文</div></div><p class="coop-evidence-note">' + (clear ? '定位区域清晰，可据图确认字符。' : '定位区域仍不清晰，当前不能确认完整字段。') + '</p><div class="coop-source-meta"><span>证据版本</span><span>材料 V' + e(a, run.v) + ' · 第 ' + e(a, run.r) + ' 次核验</span><span>材料归属</span><span>登记证 / 车辆 A / 第 2 页</span></div></div></section>';
  }
  function modelCard(a, run, key) {
    var o = run.outputs[key], second = key === 'ai';
    return '<section class="coop-model-card' + (second ? ' is-ai' : '') + '" data-testid="coop-output-' + key + '"><div class="coop-model-title"><span class="coop-model-mark">' + (second ? '02' : '01') + '</span><div><h3>' + (second ? '复核读取' : '初次读取') + '</h3><small>原始结果</small></div></div><div class="coop-model-result mono">' + e(a, o.value || '无法确认完整字段') + '</div><div class="coop-model-foot"><span>材料 V' + e(a, run.v) + ' · 只读保留</span><span class="coop-dot"></span></div></section>';
  }
  function comparison(a, run) {
    var match = alignment(run), highlights = match.differences.length ? match.differences : [16];
    var note = match.unknown.length ? '部分内容无法确认，保持待核验。' : match.differences.length ? '第 ' + match.differences.join('、') + ' 字符存在差异。' : run.evidence.quality !== 'clear' ? '两次读数相同，但原图仍不清晰，暂不采用。' : '两次读数一致，与当前清晰原文相符。';
    return '<section class="coop-comparison" data-testid="coop-character-diff"><div class="coop-section-top"><h3>字符核对</h3>' + a.badge(match.unknown.length ? '内容不完整' : match.differences.length ? match.differences.length + ' 处差异' : '读数一致', match.unknown.length || match.differences.length || run.evidence.quality !== 'clear' ? 'warning' : 'blue') + '</div><div class="coop-alignment"><div class="coop-char-row"><span class="coop-row-label">位置</span><span class="coop-glyphs coop-position-row">' + Array.from({ length: 17 }, function (_, i) { return '<span>' + (i + 1) + '</span>'; }).join('') + '</span></div><div class="coop-char-row"><span class="coop-row-label">初读</span>' + glyphs(a, run.outputs.ocr.value, '', false, highlights) + '</div><div class="coop-char-row"><span class="coop-row-label">复读</span>' + glyphs(a, run.outputs.ai.value, '', false, highlights) + '</div><div class="coop-char-row coop-source-row"><span class="coop-row-label">原图</span>' + glyphs(a, run.evidence.display, '', run.evidence.quality !== 'clear', [16]) + '</div></div><p class="coop-comparison-note">' + e(a, note) + '</p></section>';
  }
  function readingPanel(a, run) {
    return '<section class="panel coop-reading-panel"><div class="panel-head"><div><h2>车辆识别代号</h2><p class="muted">读取结果与原图对应核对</p></div>' + statusBadge(a, run.status) + '</div><div class="panel-body"><div class="coop-model-grid">' + modelCard(a, run, 'ocr') + modelCard(a, run, 'ai') + '</div>' + comparison(a, run) + '</div></section>';
  }
  function decisionPanel(a, run) {
    var confirmed = run.status === 'field_confirmed', action = '';
    if (run.status === 'needs_review') {
      action = '<form id="coop-manual-form" data-testid="coop-manual-form" novalidate><div class="coop-manual-grid"><label class="field"><span>核对后的采用值 <span class="coop-required">*</span></span><input id="coop-manual-value" data-testid="coop-manual-value" name="manualValue" class="mono" maxlength="17" autocomplete="off" placeholder="按原图填写完整字段"></label><label class="field"><span>核对依据 <span class="coop-required">*</span></span><textarea id="coop-manual-reason" data-testid="coop-manual-reason" name="reason" rows="2" maxlength="500" placeholder="填写证据位置及确认依据。"></textarea></label></div><label class="coop-check"><input id="coop-manual-verified" data-testid="coop-manual-verified" name="verified" type="checkbox"><span>已核对原图对应字段，采用值有清晰证据依据。</span></label><p id="coop-manual-error" data-testid="coop-manual-error" class="coop-error" role="alert" hidden></p><div class="coop-manual-footer"><span>保存后保留原始读数和核对依据。</span><button id="coop-save-manual" data-testid="coop-save-manual" class="btn primary" type="submit">保存核对结果</button></div></form>';
    } else if (run.status === 'needs_evidence') {
      action = '<div class="coop-no-truth"><strong>原文不足以确认</strong><p>请补充字段清晰近照和完整页面，当前字段保持未决。</p><button id="coop-request-supplement" data-testid="coop-request-supplement" class="btn primary">要求补充材料</button></div>';
    } else if (run.status === 'supplement_requested') {
      action = '<div class="coop-supplement-box"><div><span class="coop-overline">补充要求</span><h3>车辆标识字段清晰近照与完整页</h3><p>第 16 字符及完整字段需清晰可见，保留页码和材料归属线索，避免反光与遮挡。</p></div><div class="coop-supplement-controls"><label class="field"><span>接收材料样例</span><select id="coop-supplement-quality" data-testid="coop-supplement-quality"><option value="clear">字段清晰可辨认</option><option value="still_unclear">关键区域仍不清晰</option></select></label><button id="coop-receive-supplement" data-testid="coop-receive-supplement" class="btn primary">接收材料并重新核验</button></div><small>接收后保存新材料版本与核验记录。</small></div>';
    } else if (confirmed) {
      action = '<div class="coop-adopted"><div><span class="coop-overline">采用值</span><strong class="mono" data-testid="coop-adopted">' + e(a, run.adopted.value) + '</strong><p>' + e(a, run.adopted.source === 'human_original_review' ? run.adopted.reason : '当前读取结果与清晰原文一致。') + '</p></div><div class="coop-adopted-basis"><span>确认方式</span><strong>' + (run.adopted.source === 'human_original_review' ? '人工原图核对' : '原文字段核对') + '</strong><span>材料 V' + e(a, run.v) + ' · 核验 r' + e(a, run.r) + '</span></div></div>';
    }
    return '<section class="panel coop-decision" data-testid="coop-decision"><div class="panel-head"><h2>' + (confirmed ? '核对结果' : run.status === 'needs_review' ? '核对处理' : '补充材料') + '</h2></div><div class="panel-body"><div class="coop-rule-result ' + (confirmed ? 'is-confirmed' : '') + '"><span class="coop-rule-symbol">' + (confirmed ? '✓' : '!') + '</span><div><strong>' + e(a, reasonFor(run)) + '</strong></div></div>' + action + '</div></section>';
  }
  function reportViewer(a, report) {
    if (!report) return '<div class="coop-report-empty"><strong>暂无已保存核验记录</strong><p>保存后可追溯当时的原图、读取结果和处理依据。</p></div>';
    return '<div class="coop-report-view" data-testid="coop-report-view"><div class="coop-report-heading"><div><span class="coop-overline">只读记录 · ' + e(a, report.id.replace('COOP-', 'VR-')) + '</span><h3>' + e(a, fixture(report.scenario.id).title) + ' / V' + e(a, report.v) + ' · r' + e(a, report.r) + '</h3></div>' + statusBadge(a, report.status) + '</div><dl class="coop-report-facts"><div><dt>证据原文</dt><dd class="mono">' + e(a, report.evidence.display) + '</dd></div><div><dt>初次读取</dt><dd class="mono">' + e(a, report.outputs.ocr.value || '未获得完整读数') + '</dd></div><div><dt>复核读取</dt><dd class="mono">' + e(a, report.outputs.ai.value || '未获得完整读数') + '</dd></div><div><dt>采用值</dt><dd class="mono">' + e(a, report.adopted ? report.adopted.value : '未采用 · 保留未决') + '</dd></div></dl><p class="coop-report-reason">' + e(a, report.adopted && report.adopted.source === 'human_original_review' ? report.adopted.reason : reasonFor(report)) + '</p><div class="coop-report-footer"><small>' + e(a, new Date(report.generatedAt).toLocaleString('zh-CN', { hour12: false })) + ' · 原图与结果按保存时归档</small><button id="coop-export-report" data-testid="coop-export-report" data-report-id="' + e(a, report.id) + '" class="btn">导出记录 JSON</button></div></div>';
  }
  function reportsPanel(a, run) {
    var c = ensure(a), selected = c.reports.find(function (report) { return report.id === a.ui.coopReportId; });
    if (!selected) selected = c.reports.find(function (report) { return report.scenario.id === run.scenario; });
    return '<section class="panel coop-reports"><div class="panel-head"><h2>核验记录</h2><button id="coop-create-report" data-testid="coop-create-report" class="btn"' + (!run.rule ? ' disabled' : '') + '>保存当前核验记录</button></div><div class="coop-reports-layout"><div class="coop-report-list" aria-label="核验记录列表">' + (c.reports.length ? c.reports.map(function (report) { return '<button type="button" class="coop-report-item' + (selected && selected.id === report.id ? ' is-selected' : '') + '" data-coop-report="' + e(a, report.id) + '" data-testid="coop-report-' + e(a, report.id) + '" aria-pressed="' + !!(selected && selected.id === report.id) + '"><span><strong>' + e(a, report.id.replace('COOP-', 'VR-')) + '</strong><small>V' + e(a, report.v) + ' / r' + e(a, report.r) + '</small></span><b>' + e(a, fixture(report.scenario.id).title) + '</b>' + statusBadge(a, report.status) + '</button>'; }).join('') : '<p class="coop-no-reports">暂无记录</p>') + '</div><div class="coop-report-detail">' + reportViewer(a, selected) + '</div></div></section>';
  }
  function eventsPanel(a, run) {
    if (!run.events.length) return '';
    return '<details class="coop-events"><summary>操作记录 <span>' + run.events.length + ' 条</span></summary><ol>' + run.events.slice().reverse().map(function (event) { return '<li><time>' + e(a, new Date(event.at).toLocaleString('zh-CN', { hour12: false })) + '</time><span class="coop-event-version">V' + e(a, event.v) + '/r' + e(a, event.r) + '</span><p>' + e(a, readableLog(event.text)) + '</p></li>'; }).join('') + '</ol></details>';
  }
  function getReportJSON(a, id) { var report = ensure(a).reports.find(function (item) { return item.id === id; }); return report ? JSON.stringify(report, null, 2) : null; }
  function downloadReport(a, id) {
    var json = getReportJSON(a, id);
    if (!json) return { ok: false, error: '未找到该核验记录。' };
    var url = URL.createObjectURL(new Blob([json], { type: 'application/json;charset=utf-8' }));
    var link = document.createElement('a'); link.href = url; link.download = 'C19-DEMO_' + id + '.json';
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    return { ok: true };
  }
  App.views.cooperation = {
    ensure: ensure, current: current, actions: actions, getReportJSON: getReportJSON,
    render: function (a) {
      var run = prepare(a);
      return '<div class="coop-page coop-business-page" data-testid="coop-page"><div class="coop-business-toolbar"><div class="coop-business-meta"><strong>车辆信息核验</strong><span>登记证 · 第 2 页</span>' + a.badge('示例数据', 'neutral') + '</div><div class="coop-sample-control"><label for="coop-sample-select">材料样例</label><select id="coop-sample-select" data-testid="coop-sample-select">' + SCENARIOS.map(function (item) { return '<option value="' + item.id + '"' + (item.id === run.scenario ? ' selected' : '') + '>' + item.title + '</option>'; }).join('') + '</select></div></div><div class="coop-main-grid">' + evidenceCard(a, run) + '<div class="coop-business-right">' + readingPanel(a, run) + decisionPanel(a, run) + '</div></div>' + reportsPanel(a, run) + eventsPanel(a, run) + '<details class="coop-help"><summary>核验说明</summary><p>本页使用固定材料样例和预设读取结果，各样例分别保留进度。人工核对保留原始读数与原文；补充材料另存新版本并重新核验。已保存的核验记录不会被后续操作覆盖。</p><p>标识为虚构字符，不对应真实车辆。当前字段核对不替代其他材料审核及审批。</p></details></div>';
    },
    bind: function (a) {
      function refresh(result, message) { if (!result.ok) { a.toast(readableLog(result.error)); return; } a.render(); if (message) a.toast(message); }
      function button(id, fn) { var element = document.getElementById(id); if (element) element.addEventListener('click', fn); }
      var samples = document.getElementById('coop-sample-select');
      if (samples) samples.addEventListener('change', function () { refresh(actions.selectScenario(a, samples.value)); });
      button('coop-request-supplement', function () { refresh(actions.requestSupplement(a), '已记录补充材料要求。'); });
      button('coop-receive-supplement', function () { var element = document.getElementById('coop-supplement-quality'); refresh(actions.receiveSupplement(a, element ? element.value : ''), '补充材料已接收，核验结果已更新。'); });
      button('coop-create-report', function () { refresh(actions.createReport(a), '已保存当前核验记录。'); });
      document.querySelectorAll('[data-coop-report]').forEach(function (element) { element.addEventListener('click', function () { a.ui.coopReportId = element.dataset.coopReport; a.render(); }); });
      button('coop-export-report', function () { var element = document.getElementById('coop-export-report'); var result = downloadReport(a, element.dataset.reportId); a.toast(result.ok ? '已导出所选核验记录。' : result.error); });
      var form = document.getElementById('coop-manual-form');
      if (form) form.addEventListener('submit', function (event) {
        event.preventDefault();
        var result = actions.correct(a, { value: form.elements.manualValue.value, reason: form.elements.reason.value, verified: form.elements.verified.checked });
        if (!result.ok) { var error = document.getElementById('coop-manual-error'); error.textContent = readableLog(result.error); error.hidden = false; return; }
        refresh(result, '核对结果已保存，原始读取记录保留。');
      });
    }
  };
}());
