(function () {
  'use strict';

  var App = window.App = window.App || {};
  App.views = App.views || {};
  var requiredIds = ['q1', 'q2', 'q3', 'q4'];
  var caseTypes = ['串行', '错并', '漏连', '误豁免'];

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function now() { return new Date().toLocaleString('zh-CN', { hour12: false }); }
  function esc(app, value) { return app.esc(value == null ? '—' : String(value)); }
  function badge(app, value, tone) { return app.badge(value, tone || 'neutral'); }
  function init(app) {
    app.ui = app.ui || {};
    app.state.reports = Array.isArray(app.state.reports) ? app.state.reports : [];
    app.state.issues = Array.isArray(app.state.issues) ? app.state.issues : [];
    app.state.events = Array.isArray(app.state.events) ? app.state.events : [];
  }
  function currentSignature(state) {
    return JSON.stringify({ materialVersion: state.materialVersion, round: state.round,
      structureConfirmed: state.structureConfirmed, materialComplete: state.materialComplete,
      ruleReady: state.ruleReady, rulesVersion: state.rulesVersion,
      caseId: state.caseId, files: state.files || [], compareEvidence: state.compareEvidence || null,
      issues: state.issues, corrections: state.corrections || [], supplements: state.supplements || [] });
  }
  function readiness(app) {
    var s = app.state;
    var open = s.issues.filter(function (x) { return x.status !== 'resolved'; });
    var required = requiredIds.map(function (id) {
      return s.issues.find(function (x) { return x.id === id; });
    });
    var missing = requiredIds.filter(function (id, i) { return !required[i]; });
    var allRequired = required.every(function (x) { return x && x.status === 'resolved'; });
    var checked = s.requiredCheckVerification && s.requiredCheckVerification.fingerprint === currentSignature(s);
    var checks = [
      { title: '材料齐套', description: '所需页及补件已接入当前材料版本。', ok: s.materialComplete === true, target: 'intake' },
      { title: '结构确认', description: '栏位、续页与归属关系已由人工确认。', ok: s.structureConfirmed === true, target: 'structure' },
      { title: '必检项逐项核验', description: missing.length ? '缺少必检记录：' + missing.join('、') + '。' : '四个必检项均须完成重新核验，且无其他未解决疑点。', ok: allRequired && open.length === 0, target: 'review' },
      { title: '规则可用', description: '当前规则版本：' + (s.rulesVersion || '未指定') + '；仅为原型规则假设。', ok: s.ruleReady === true && !!s.rulesVersion, target: 'rules' }
    ];
    var basicReady = checks.every(function (x) { return x.ok; });
    return { checks: checks, open: open, basicReady: basicReady, checked: !!checked,
      passed: basicReady && !!checked, missing: missing };
  }
  function selectedReport(app) {
    var list = app.state.reports;
    return list.find(function (x) { return x.id === app.ui.reportId; }) || list[list.length - 1] || null;
  }
  function snapshotOf(report) { return report.snapshot || report; }
  function evidenceSnapshot(app, snap) {
    var files = snap.files || [], comparison = snap.compareEvidence;
    var html = '<details class="rp-audit rp-snapshot-evidence"><summary>查看生成时的材料与两侧证据 <span>只读快照</span></summary><div class="rp-snapshot-body"><p class="rp-snapshot-meta">案件 ' + esc(app, snap.caseId || '生成时未记录') + ' · 合成模板 ' + esc(app, snap.evidenceTemplateVersion || '生成时未记录') + '</p>';
    html += '<div class="rp-snapshot-files"><strong>生成时的材料清单</strong>' + (files.length ? '<ul>' + files.map(function (file) { return '<li>' + esc(app, file.name) + ' <span>' + esc(app, file.type) + ' · V' + esc(app, file.version) + ' · ' + esc(app, file.status) + '</span></li>'; }).join('') + '</ul>' : '<p class="muted">生成时未保存材料清单。</p>') + '</div>';
    if (comparison) {
      html += '<div class="rp-compare-grid">' + ['registration', 'contract'].map(function (side) {
        var evidence = comparison[side] || {}, title = side === 'registration' ? '登记证' : '合同';
        var sourceFiles = files.filter(function (file) { return String(file.type || '').indexOf(title) !== -1; });
        var source = evidence.sources || evidence.source || sourceFiles.map(function (file) { return file.name; });
        if (Array.isArray(source)) source = source.join('；');
        if (source && typeof source === 'object') source = JSON.stringify(source);
        return '<section class="rp-snapshot-side"><h4>' + title + ' · 生成时的车辆识别代号</h4><dl><div><dt>合成原文</dt><dd>' + esc(app, evidence.original) + '</dd></div><div><dt>原始机器值</dt><dd>' + esc(app, evidence.machine) + '</dd></div><div class="rp-adopted-value"><dt>最终采用值</dt><dd>' + esc(app, evidence.value) + '</dd></div><div><dt>材料来源</dt><dd>' + esc(app, source || '生成时未记录来源') + '</dd></div></dl></section>';
      }).join('') + '</div><p class="rp-snapshot-meta">处理方式：' + esc(app, comparison.disposition || '尚未记录') + '；依据：' + esc(app, comparison.reason || '尚未记录') + '</p>';
    } else {
      html += '<p class="muted">生成时未保存两侧对比证据，此处不引用当前材料。</p>';
    }
    return html + '<p class="rp-snapshot-meta">仅展示报告生成时保存的合成证据字段；页面不会从当前材料重新生成历史证据。</p><button class="btn" data-rp-action="export-evidence">导出此证据快照 JSON</button></div></details>';
  }
  function receiptTone(status) { return status === '已送达（模拟）' ? 'success' : status === '超时（模拟）' ? 'warning' : 'neutral'; }
  function reportNumber(index) { return 'RPT-' + String(index + 1).padStart(3, '0'); }
  function downloadJSON(file, content) {
    var blob = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url; link.download = file; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function bindAction(action, fn) {
    document.querySelectorAll('[data-rp-action="' + action + '"]').forEach(function (node) {
      node.onclick = function () { fn(node); };
    });
  }

  App.views.reports = {
    render: function (app) {
      init(app);
      var s = app.state, ready = readiness(app), report = selectedReport(app);
      var oldCount = s.reports.length;
      var html = '<div class="rp-page"><div class="rp-summary-grid">' +
        '<div class="rp-summary"><span>当前材料 / 复核轮次</span><strong>V' + esc(app, s.materialVersion) + ' <small>/ r' + esc(app, s.round) + '</small></strong><p>材料版本与复核记录分别留痕</p></div>' +
        '<div class="rp-summary"><span>当前待解决疑点</span><strong class="' + (ready.open.length ? 'rp-warning-text' : '') + '">' + ready.open.length + '<small> 项</small></strong><p>疑点清零后仍需核对全部必检项</p></div>' +
        '<div class="rp-summary"><span>已保存报告</span><strong>' + oldCount + '<small> 份</small></strong><p>每份报告保留生成时的完整快照</p></div></div>' +
        '<section class="panel"><div class="panel-head"><div><h2>当前版生成条件</h2><p class="muted">操作结果不会自动改写已生成报告。完成处理后，请主动生成新报告。</p></div>' + badge(app, ready.passed ? '本版演示核验完成' : '待演示核验', ready.passed ? 'success' : 'warning') + '</div>' +
        '<div class="panel-body"><div class="rp-check-grid">' + ready.checks.map(function (c) {
          return '<div class="rp-check"><span class="rp-check-symbol ' + (c.ok ? 'rp-ok' : '') + '">' + (c.ok ? '✓' : '·') + '</span><div><strong>' + esc(app, c.title) + '</strong><p>' + esc(app, c.description) + '</p><button class="rp-text-button" data-rp-action="navigate" data-target="' + c.target + '">' + (c.ok ? '查看记录' : '前往处理') + ' →</button></div></div>';
        }).join('') + '</div><div class="rp-generation-bar"><div><strong>' + (ready.passed ? '本版可生成「凭证审核通过」报告' : '当前生成的报告将保留「待处理」结论') + '</strong><p class="muted">凭证审核结论仅覆盖当前材料，不代表授信审批或放款决策。</p></div><div class="toolbar"><button class="btn" data-rp-action="verify" ' + (!ready.basicReady ? 'disabled' : '') + '>' + (ready.checked ? '重新运行演示核验' : '运行演示核验') + '</button><button class="btn primary" data-rp-action="generate">生成当前版报告</button></div></div></div></section>';

      html += '<section class="panel"><div class="panel-head"><div><h2>报告档案</h2><p class="muted">切换报告查看历史值，回传状态独立记录。</p></div>';
      if (report) {
        html += '<label class="rp-report-select">查看报告<select id="rp-report-select" aria-label="选择报告版本">' + s.reports.slice().reverse().map(function (r) {
          return '<option value="' + esc(app, r.id) + '" ' + (r.id === report.id ? 'selected' : '') + '>' + esc(app, r.label || r.id) + ' · V' + esc(app, r.materialVersion) + '/r' + esc(app, r.round) + ' · ' + esc(app, r.result) + '</option>';
        }).join('') + '</select></label>';
      }
      html += '</div><div class="panel-body">';
      if (!report) {
        html += '<div class="empty rp-empty"><div class="rp-empty-icon">▤</div><h3>尚未生成报告</h3><p>可以先生成一份「待处理」报告，保留当前问题与证据；完成核验后再生成新的版本。</p></div>';
      } else {
        var snap = snapshotOf(report), issues = snap.issues || [], events = snap.events || [];
        var isCurrent = snap.materialVersion === s.materialVersion && snap.round === s.round;
        html += '<div class="rp-report-heading"><div><span class="rp-eyebrow">凭证审核报告 · 合成演示</span><h3>' + esc(app, report.label || report.id) + '</h3><p class="muted">生成时间 ' + esc(app, report.createdAt) + ' · 快照只读</p></div><div class="rp-report-result">' + badge(app, snap.result || '待处理', snap.result === '凭证审核通过' ? 'success' : 'warning') + '<span>' + (isCurrent ? '对应当前 V/r，内容仍以生成时为准' : '历史材料 / 复核轮次') + '</span></div></div>' +
          '<dl class="rp-facts"><div><dt>材料版本 / 复核轮次</dt><dd>V' + esc(app, snap.materialVersion) + ' / r' + esc(app, snap.round) + '</dd></div><div><dt>规则版本</dt><dd>' + esc(app, snap.rulesVersion) + '</dd></div><div><dt>生成时未解决疑点</dt><dd>' + issues.filter(function (x) { return x.status !== 'resolved'; }).length + ' 项</dd></div><div><dt>生成时演示核验</dt><dd>' + (snap.verificationComplete ? '全部必检项已明确核验' : '未全部完成') + '</dd></div></dl>' +
          '<div class="alert ' + (snap.result === '凭证审核通过' ? 'success' : 'warning') + '"><strong>' + esc(app, snap.result || '待处理') + '</strong><p>' + esc(app, snap.conclusion || '尚有材料、结构、必检项目或本版演示核验未完成，请继续处理。') + '</p><p>本报告仅为当前凭证材料审核结论，不构成授信审批或放款决定；所有内容均为合成演示。</p></div>' +
          '<h3 class="rp-subheading">生成时的审核明细</h3><div class="table-wrap"><table class="rp-table"><thead><tr><th>必检 / 疑点</th><th>字段、机器值与采用值</th><th>核验记录</th><th>生成时状态</th></tr></thead><tbody>' + (issues.length ? issues.map(function (item) {
            return '<tr><td><strong>' + esc(app, item.title) + '</strong><small>' + esc(app, item.id) + ' · ' + esc(app, item.type) + '</small></td><td>' + esc(app, item.field) + '<small>机器值：' + esc(app, item.machine) + '</small><small class="rp-adopted-inline">采用值：' + esc(app, item.value) + '</small></td><td>' + esc(app, item.note || '尚无核验说明') + '<small>来源：' + esc(app, item.source || '合成演示材料') + '</small></td><td>' + badge(app, item.status === 'resolved' ? '已核验' : '待处理', item.status === 'resolved' ? 'success' : 'warning') + '</td></tr>';
          }).join('') : '<tr><td colspan="4">无必检记录，不能据此判定通过。</td></tr>') + '</tbody></table></div>' +
          evidenceSnapshot(app, snap) +
          '<details class="rp-audit"><summary>查看生成时的审计轨迹 <span>' + events.length + ' 条记录</span></summary><ol class="timeline">' + (events.length ? events.slice().reverse().map(function (event) {
            return '<li><time>' + esc(app, event.time) + '</time><span>' + esc(app, event.text) + '</span></li>';
          }).join('') : '<li>生成前暂无操作轨迹。</li>') + '</ol></details>' +
          '<div class="rp-receipt"><div class="rp-receipt-heading"><div><h3>报告回传</h3><p class="muted">回执只表示传送状态，独立于上方审核结论。重发沿用同一报告，不增加复核轮次。</p></div>' + badge(app, report.receipt || '未回传', receiptTone(report.receipt)) + '</div><div class="toolbar"><button class="btn" data-rp-action="timeout" ' + (report.receipt === '已送达（模拟）' ? 'disabled' : '') + '>模拟回传超时</button><button class="btn primary" data-rp-action="deliver" ' + (report.receipt === '已送达（模拟）' ? 'disabled' : '') + '>' + (report.receipt === '超时（模拟）' ? '重发同一报告（模拟）' : '模拟回传送达') + '</button><button class="btn" data-rp-action="export-report">导出此报告 JSON</button></div>' +
          '<div class="rp-receipt-history">' + ((report.receiptHistory || []).length ? report.receiptHistory.map(function (event) { return '<p><time>' + esc(app, event.time) + '</time> ' + esc(app, event.text) + '</p>'; }).join('') : '<p>尚无回传记录；此处不会向任何外部系统发送数据。</p>') + '</div></div>';
      }
      return html + '</div></section></div>';
    },
    bind: function (app) {
      init(app);
      bindAction('navigate', function (node) { app.go(node.dataset.target); });
      bindAction('verify', function () {
        var ready = readiness(app);
        if (!ready.basicReady) { app.toast('请先完成材料、结构、四项必检及全部疑点处理。'); return; }
        app.state.requiredCheckVerification = { fingerprint: currentSignature(app.state), time: now() };
        app.log('演示核验完成：当前 V' + app.state.materialVersion + '/r' + app.state.round + ' 全部必检项核验完成（固定演示逻辑）。');
        app.save(); app.render(); app.toast('本版演示核验完成，请主动生成当前版报告。');
      });
      bindAction('generate', function () {
        var s = app.state, ready = readiness(app);
        var result = ready.passed ? '凭证审核通过' : '待处理';
        var label = reportNumber(s.reports.length);
        app.log('生成报告 ' + label + '：V' + s.materialVersion + '/r' + s.round + '，结论「' + result + '」。');
        var reasons = ready.checks.filter(function (x) { return !x.ok; }).map(function (x) { return x.title; });
        if (!ready.checked) reasons.push('本版演示核验');
        var snap = clone({ caseId: s.caseId || null, materialVersion: s.materialVersion, round: s.round, result: result,
          files: s.files || [], compareEvidence: s.compareEvidence || null, evidenceTemplateVersion: 'synthetic-document-v1',
          rulesVersion: s.rulesVersion || '未指定', ruleReady: s.ruleReady === true,
          materialComplete: s.materialComplete === true, structureConfirmed: s.structureConfirmed === true,
          verificationComplete: ready.passed, verification: s.requiredCheckVerification || null,
          issues: s.issues, events: s.events, corrections: s.corrections || [], supplements: s.supplements || [],
          receipt: '未回传', sourceReceiptAtGeneration: s.receipt || '未回传', synthetic: true,
          conclusion: ready.passed ? '当前材料的结构、齐套性及全部必检项目已明确核验，凭证审核通过。' : '待完成：' + reasons.join('、') + '。当前无法作出通过结论。' });
        var report = { id: 'report-' + Date.now() + '-' + s.reports.length, label: label, createdAt: now(),
          materialVersion: s.materialVersion, round: s.round, result: result,
          snapshot: snap, receipt: '未回传', receiptHistory: [] };
        s.reports.push(report); app.ui.reportId = report.id; app.save(); app.render();
        app.toast('已保存 ' + label + ' 的只读快照，结论：' + result + '。');
      });
      function receipt(status) {
        var report = selectedReport(app);
        if (!report || report.receipt === '已送达（模拟）') return;
        var isRetry = report.receipt === '超时（模拟）';
        report.receipt = status;
        report.receiptHistory = report.receiptHistory || [];
        var message = status === '超时（模拟）' ? '模拟发送超时，保留本报告等待重发。' : (isRetry ? '重发同一报告，模拟收到送达回执。' : '模拟收到送达回执。');
        report.receiptHistory.push({ time: now(), text: message });
        app.state.receipt = status;
        app.log((report.label || report.id) + '：' + message + ' 审核结论和复核轮次未改变。');
        app.save(); app.render(); app.toast(message);
      }
      bindAction('timeout', function () { receipt('超时（模拟）'); });
      bindAction('deliver', function () { receipt('已送达（模拟）'); });
      bindAction('export-report', function () {
        var report = selectedReport(app);
        if (report) downloadJSON((report.label || report.id) + '-合成演示.json', report);
      });
      bindAction('export-evidence', function () {
        var report = selectedReport(app);
        if (!report) return;
        var snap = snapshotOf(report);
        downloadJSON((report.label || report.id) + '-合成证据快照.json', {
          reportId: report.id, reportLabel: report.label, createdAt: report.createdAt,
          caseId: snap.caseId || null, materialVersion: snap.materialVersion, round: snap.round,
          evidenceTemplateVersion: snap.evidenceTemplateVersion || null,
          files: snap.files || [], compareEvidence: snap.compareEvidence || null,
          issues: snap.issues || [], corrections: snap.corrections || [], synthetic: true
        });
      });
      var select = document.getElementById('rp-report-select');
      if (select) select.onchange = function () { app.ui.reportId = select.value; app.render(); };
    }
  };

  function sample(id, type, title, description, truth, baseline, candidate) {
    return { id: id, type: type, title: title, description: description, truth: truth,
      truthKnown: !!truth, baseline: baseline, candidate: candidate,
      source: '预置合成样例', synthetic: true, desensitized: true, frozen: false, replay: null,
      createdAt: '2026-11-26 09:00:00', material: '合成凭证 DEMO-' + id.toUpperCase() };
  }
  function caseInit(app) {
    init(app);
    if (!Array.isArray(app.state.cases)) app.state.cases = [];
    if (!app.state.cases.length && !app.state.caseLibraryInitialized) {
      app.state.cases.push(
        sample('hc01', '串行', '同一登记栏内文本跨行错配', '合成示例：登记日期与权利人名称被识别为同一字段，需要保留行内锚点。', '日期与权利人分别归属原字段', '日期拼入权利人字段', '日期与权利人分别归属原字段'),
        sample('hc02', '错并', '相邻抵押记录被合并为一条', '合成示例：两个独立登记条目的边界接近，用于检查候选策略是否引入错并。', '保留两个独立登记条目', '保留两个独立登记条目', '合并为一个登记条目'),
        sample('hc03', '漏连', '续页未关联至对应登记记录', '合成示例：续页编号清晰但关系未正确连接，需要保留原页与续页证据。', '第 2 页续接第 1 页登记记录', '第 2 页被识别为孤立页', '第 2 页被识别为孤立页'),
        sample('hc04', '误豁免', '模糊注销章触发免核验分支', '合成示例：注销章内容无法辨读，缺少可核定真值；无论版本输出如何变化均保留无法判定。', null, '免于后续核验', '转人工核对注销状态')
      );
      app.state.caseLibraryInitialized = true;
      app.save();
    }
  }
  function getCase(app) {
    var filtered = filteredCases(app);
    return filtered.find(function (c) { return c.id === app.ui.caseId; }) || filtered[0] || null;
  }
  function filteredCases(app) {
    return app.state.cases.filter(function (c) {
      return (!app.ui.caseType || app.ui.caseType === 'all' || c.type === app.ui.caseType) &&
        (!app.ui.caseTruth || app.ui.caseTruth === 'all' || (app.ui.caseTruth === 'known' ? c.truthKnown : !c.truthKnown));
    });
  }
  function caseOutcome(c) {
    var frozen = c.freezeSnapshot || c;
    if (!frozen.truthKnown || !frozen.truth) return { label: '无法判定', tone: 'warning', explanation: '缺少已核定真值，不计算修正、不判定通过；需人工补充可靠真值后建立新的样例版本。' };
    var before = frozen.baseline === frozen.truth, after = frozen.candidate === frozen.truth;
    if (before && !after) return { label: '退化示例', tone: 'danger', explanation: '基线与合成真值一致，候选偏离真值；该退化必须保留，不能因其他样例修正而忽略。' };
    if (!before && after) return { label: '修正示例', tone: 'success', explanation: '候选与这条合成真值一致，仅说明固定样例的演示结果，不代表模型性能改善。' };
    if (!before && !after) return { label: '仍未修正', tone: 'warning', explanation: '基线和候选均偏离合成真值，继续保留该难例。' };
    return { label: '保持一致', tone: 'success', explanation: '两个固定输出均与合成真值一致，仅为单条样例的演示对比。' };
  }
  function compareCard(app, label, text, c) {
    var fixed = c.freezeSnapshot || c;
    var known = fixed.truthKnown && !!fixed.truth;
    return '<div class="rp-compare-card"><span>' + label + '</span><p>' + esc(app, text) + '</p>' + badge(app, !known ? '无真值 · 无法判定' : text === fixed.truth ? '与合成真值一致' : '与合成真值不一致', !known ? 'warning' : text === fixed.truth ? 'success' : 'danger') + '</div>';
  }

  App.views.cases = {
    render: function (app) {
      caseInit(app);
      var cases = app.state.cases, list = filteredCases(app), active = getCase(app);
      var frozenCount = cases.filter(function (c) { return c.frozen; }).length;
      var noTruthCount = cases.filter(function (c) { return !c.truthKnown; }).length;
      var html = '<div class="rp-page"><div class="alert rp-demo-notice"><strong>难例回归 · 固定样例演示</strong><p>所有材料均为合成、脱敏示例。演示回放使用预置输出，不运行真实模型，不代表实测准确率或上线成效。无真值样例始终保留「无法判定」。</p></div>' +
        '<div class="rp-summary-grid"><div class="rp-summary"><span>样例库</span><strong>' + cases.length + '<small> 条</small></strong><p>覆盖串行、错并、漏连、误豁免</p></div><div class="rp-summary"><span>已冻结样例</span><strong>' + frozenCount + '<small> 条</small></strong><p>冻结输入、真值状态与固定输出</p></div><div class="rp-summary"><span>待补可靠真值</span><strong class="rp-warning-text">' + noTruthCount + '<small> 条</small></strong><p>不得计为修正或通过</p></div></div>' +
        '<div class="rp-case-layout"><section class="panel rp-case-list"><div class="panel-head"><div><h2>难例样本</h2><p class="muted">选择样例，冻结后比较前后版本。</p></div></div><div class="panel-body"><div class="rp-case-filters"><label>问题类型<select id="rp-case-type"><option value="all">全部类型</option>' + caseTypes.map(function (type) { return '<option value="' + type + '" ' + (app.ui.caseType === type ? 'selected' : '') + '>' + type + '</option>'; }).join('') + '</select></label><label>真值状态<select id="rp-case-truth"><option value="all">全部状态</option><option value="known" ' + (app.ui.caseTruth === 'known' ? 'selected' : '') + '>已核定合成真值</option><option value="unknown" ' + (app.ui.caseTruth === 'unknown' ? 'selected' : '') + '>无真值</option></select></label></div><div class="rp-case-items">' + (list.length ? list.map(function (c) {
          return '<button class="rp-case-item ' + (active && active.id === c.id ? 'is-selected' : '') + '" data-rp-action="select-case" data-id="' + esc(app, c.id) + '"><span class="rp-case-item-top"><span class="rp-case-code">' + esc(app, c.id.toUpperCase()) + '</span>' + badge(app, c.type, 'neutral') + '</span><strong>' + esc(app, c.title) + '</strong><span class="rp-case-tags">' + badge(app, c.frozen ? '已冻结' : '待冻结', c.frozen ? 'neutral' : 'warning') + badge(app, c.truthKnown ? '合成真值' : '无真值', c.truthKnown ? 'neutral' : 'warning') + '</span></button>';
        }).join('') : '<div class="empty">没有符合筛选条件的样例。</div>') + '</div></div></section><section class="panel rp-case-detail"><div class="panel-head"><div><h2>样例详情与回归对比</h2><p class="muted">输入冻结后，每次回放均可追溯到同一份样例。</p></div>' + (active ? badge(app, active.frozen ? '快照已冻结' : '尚未冻结', active.frozen ? 'neutral' : 'warning') : '') + '</div><div class="panel-body">';
      if (!active) {
        html += '<div class="empty">请选择一个样例。</div>';
      } else {
        var fixed = active.freezeSnapshot || active;
        html += '<div class="rp-case-title"><span class="rp-eyebrow">' + esc(app, active.id.toUpperCase()) + ' · ' + esc(app, active.type) + '</span><h3>' + esc(app, active.title) + '</h3><p>' + esc(app, active.description) + '</p></div>' +
          '<dl class="rp-facts rp-case-facts"><div><dt>材料来源</dt><dd>' + esc(app, active.source) + '</dd></div><div><dt>数据标记</dt><dd>合成示例 / 已脱敏</dd></div><div><dt>真值状态</dt><dd>' + (fixed.truthKnown ? '已核定合成真值' : '无真值 · 无法判定') + '</dd></div><div><dt>冻结时间</dt><dd>' + esc(app, active.frozenAt || '尚未冻结') + '</dd></div></dl>' +
          '<div class="rp-synthetic-evidence"><div class="rp-evidence-label">合成凭证片段 <span>DEMO · 非真实证件</span></div><div class="rp-evidence-row"><span>登记记录 01</span><strong>示例权利人 A</strong><span>2026-01-01</span></div><div class="rp-evidence-row"><span>登记记录 02</span><strong>示例权利人 B</strong><span>2026-02-01</span></div><div class="rp-evidence-footer">' + esc(app, active.material) + ' · 用于表达「' + esc(app, active.type) + '」问题的固定样例</div></div>' +
          '<div class="rp-truth-box"><strong>合成真值 / 判定依据</strong><p>' + esc(app, fixed.truthKnown ? fixed.truth : '暂缺可靠真值。候选输出的变化不能被计为改善或通过。') + '</p></div>' +
          '<div class="rp-replay-bar"><div><strong>基线 A → 候选 B</strong><p class="muted">两个版本均为固定演示输出，不对应已部署模型。</p></div><div class="toolbar"><button class="btn" data-rp-action="freeze" ' + (active.frozen ? 'disabled' : '') + '>' + (active.frozen ? '已冻结样例' : '冻结此样例') + '</button><button class="btn primary" data-rp-action="replay" ' + (!active.frozen ? 'disabled' : '') + '>演示回放</button></div></div>';
        if (active.replay) {
          var outcome = active.replay.outcome || caseOutcome(active);
          html += '<div class="rp-compare-grid">' + compareCard(app, '基线 A · 固定输出', fixed.baseline, active) + compareCard(app, '候选 B · 固定输出', fixed.candidate, active) + '</div><div class="alert ' + outcome.tone + '"><div class="rp-outcome-heading">' + badge(app, outcome.label, outcome.tone) + '<span class="muted">演示回放时间 ' + esc(app, active.replay.time) + '</span></div><p>' + esc(app, outcome.explanation) + '</p></div>';
        } else {
          html += '<div class="rp-replay-placeholder"><span>⇄</span><p>' + (active.frozen ? '样例已冻结。点击「演示回放」查看固定输出与退化情况。' : '请先冻结样例，保留输入与真值状态，再进行演示回放。') + '</p></div>';
        }
      }
      html += '</div></section></div><section class="panel"><div class="panel-head"><div><h2>从当前疑点留存难例</h2><p class="muted">仅提取问题类型并转写为合成示例，不复制原文、证件字段或个人信息。</p></div>' + badge(app, '只保存合成数据', 'neutral') + '</div><div class="panel-body"><div class="rp-capture-row"><label class="field">选择疑点<select id="rp-capture-issue">' + (app.state.issues.length ? app.state.issues.map(function (issue) { return '<option value="' + esc(app, issue.id) + '">' + esc(app, issue.id) + ' · ' + esc(app, issue.title) + '</option>'; }).join('') : '<option value="">暂无可留存疑点</option>') + '</select></label><label class="field">留存类型<select id="rp-capture-type">' + caseTypes.map(function (type) { return '<option value="' + type + '">' + type + '</option>'; }).join('') + '</select></label><button class="btn" data-rp-action="capture" ' + (!app.state.issues.length ? 'disabled' : '') + '>留存脱敏合成难例</button></div><p class="muted rp-capture-hint">新留存样例默认标记「无真值」，不能继承疑点处理结论作为可靠真值。</p></div></section></div>';
      return html;
    },
    bind: function (app) {
      caseInit(app);
      bindAction('select-case', function (node) { app.ui.caseId = node.dataset.id; app.render(); });
      var type = document.getElementById('rp-case-type'), truth = document.getElementById('rp-case-truth');
      if (type) type.onchange = function () { app.ui.caseType = type.value; app.render(); };
      if (truth) truth.onchange = function () { app.ui.caseTruth = truth.value; app.render(); };
      bindAction('freeze', function () {
        var c = getCase(app);
        if (!c || c.frozen) return;
        c.freezeSnapshot = clone({ type: c.type, material: c.material, description: c.description,
          truthKnown: c.truthKnown === true, truth: c.truth, baseline: c.baseline, candidate: c.candidate,
          synthetic: true, desensitized: true });
        c.frozen = true; c.frozenAt = now();
        app.log('已冻结合成难例 ' + c.id + '；真值状态：' + (c.truthKnown ? '合成真值已核定' : '无真值') + '。');
        app.save(); app.render(); app.toast('已冻结输入、真值状态与固定输出。');
      });
      bindAction('replay', function () {
        var c = getCase(app);
        if (!c || !c.frozen) { app.toast('请先冻结样例。'); return; }
        c.replay = { time: now(), mode: 'fixed-synthetic-demo', outcome: caseOutcome(c), baselineVersion: '固定基线 A', candidateVersion: '固定候选 B' };
        app.log('合成难例 ' + c.id + ' 完成演示回放：' + c.replay.outcome.label + '；未运行真实模型。');
        app.save(); app.render(); app.toast('演示回放完成：' + c.replay.outcome.label + '。');
      });
      bindAction('capture', function () {
        var issueSelect = document.getElementById('rp-capture-issue');
        var typeSelect = document.getElementById('rp-capture-type');
        if (!issueSelect || !typeSelect || !app.state.issues.some(function (x) { return x.id === issueSelect.value; })) return;
        var category = caseTypes.indexOf(typeSelect.value) >= 0 ? typeSelect.value : '串行';
        var id = 'hc' + String(app.state.cases.length + 1).padStart(2, '0') + '-' + Date.now().toString(36).slice(-4);
        var c = sample(id, category, category + ' · 当前疑点转写合成例', '根据用户选择的疑点类型生成的合成样例；原始标题、字段、机器值和处理说明均未复制。', null, '合成输出 A：字段关系待确认', '合成输出 B：转人工核验');
        c.source = '当前疑点类型转写 · 合成示例'; c.createdAt = now();
        app.state.cases.push(c); app.ui.caseType = 'all'; app.ui.caseTruth = 'all'; app.ui.caseId = c.id;
        app.log('留存合成难例 ' + c.id + '，类型「' + category + '」，无真值，未复制原始字段。');
        app.save(); app.render(); app.toast('已留存脱敏合成难例；当前无真值，判定保持待定。');
      });
    }
  };
}());

