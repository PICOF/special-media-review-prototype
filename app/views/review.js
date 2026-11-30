(function () {
  'use strict';

  var TYPES = ['全部疑点', '识别质量', '版面解析', '附件归集', '一致性'];

  function esc(app, value) { return app.esc(value == null ? '' : String(value)); }
  function selectedIssue(app) {
    var filter = app.ui.reviewFilter || '全部疑点';
    var rows = app.state.issues.filter(function (item) { return filter === '全部疑点' || item.type === filter; });
    return rows.find(function (item) { return item.id === app.ui.reviewSelected; }) || rows.find(function (item) { return item.status === 'open'; }) || rows[0];
  }
  function recordCorrection(app, item, before, after, reason, source) {
    var entry = {
      id: 'correction-' + Date.now(), issueId: item.id, field: item.field,
      machine: item.machine, before: before, after: after, value: after,
      reason: reason, source: source || item.source,
      materialVersion: app.state.materialVersion, round: app.state.round,
      at: new Date().toISOString()
    };
    app.state.corrections.push(entry);
    return entry;
  }
  function correctionHistory(app, item) {
    var items = app.state.corrections.filter(function (entry) { return entry.issueId === item.id; });
    if (!items.length) return '';
    return '<section class="rev-history"><h3>本疑点处理留痕</h3>' + items.map(function (entry) {
      return '<div class="rev-history-item"><span class="badge success">r' + esc(app, entry.round) + '</span>' +
        '<div><div><span class="mono">' + esc(app, entry.before) + '</span><span class="rev-arrow">→</span><strong class="mono">' + esc(app, entry.after || entry.value) + '</strong></div>' +
        '<p>' + esc(app, entry.reason) + '</p><small class="muted">材料 V' + esc(app, entry.materialVersion) + ' · ' + esc(app, entry.source) + '</small></div></div>';
    }).join('') + '</section>';
  }
  function routeAction(app, issue) {
    var content;
    if (issue.status === 'resolved') {
      var route = issue.type === '附件归集' ? 'intake' : issue.type === '版面解析' ? 'structure' : 'compare';
      var summary = issue.type === '附件归集' ? '补件已接收并完成当前缺页项重核。' : issue.type === '版面解析' ? '行列关系与字段归属已确认。' : '双侧字段已重新核验一致。';
      return '<section class="rev-route-card"><h3>本疑点已处理</h3><p>' + summary + ' 其他未决事项仍需分别处理。</p><button type="button" class="btn" data-rev-route="' + route + '">查看处理详情 →</button></section>';
    }
    if (issue.type === '附件归集') {
      content = '<h3>先补齐材料，再由系统重新审核</h3><p>当前缺少抵押登记续页。仅填写说明不能消除缺页疑点；需在接入与补件中接收对应材料，建立关联并完成重新审核。</p><button type="button" class="btn primary" data-rev-route="intake">前往接入与补件 →</button>';
    } else if (issue.type === '版面解析') {
      content = '<h3>先确认行列关系与字段归属</h3><p>“抵押权人”需要关联到正确的抵押登记行与相邻字段。请在版面结构中确认归属；单独改写字段内容不能消除版面疑点。</p><button type="button" class="btn primary" data-rev-route="structure">前往版面结构确认 →</button>';
    } else {
      content = '<h3>比对两侧原文，确定冲突来源</h3><p>登记证与合同的车辆识别代号存在差异。需并排核对同一车辆、同一字段的证据，明确是识别误读还是材料本身冲突。</p><button type="button" class="btn primary" data-rev-route="compare">打开跨单据对比 →</button>';
    }
    return '<section class="rev-route-card">' + content + '</section>';
  }
  function detail(app, issue) {
    if (!issue) return '<div class="panel empty">当前筛选下没有疑点。</div>';
    var done = issue.status === 'resolved';
    var evidenceKind = issue.type === '版面解析' ? 'layout' : 'registration';
    var action = '';
    if (issue.type !== '识别质量') action = routeAction(app, issue);
    else if (!done) {
      action = '<form id="rev-correction-form" class="rev-correction-form" novalidate>' +
        '<div class="rev-form-title"><h3>人工核对与修正</h3><span class="muted">原始机器读数永久保留</span></div>' +
        '<div class="grid-2"><label class="field">机器读数<input value="' + esc(app, issue.machine) + '" readonly aria-label="机器读数，不可修改"></label>' +
        '<label class="field"><span>人工核对值 <span class="rev-required">*</span></span><input name="value" autocomplete="off" maxlength="100" placeholder="按清晰原文填写完整字段" value="' + esc(app, issue.value !== issue.machine ? issue.value : '') + '" required></label></div>' +
        '<label class="field"><span>修正依据 <span class="rev-required">*</span></span><textarea name="reason" rows="3" maxlength="500" placeholder="例如：核对物理页01编码区，放大后确认原字符为……；说明采用的证据位置。" required></textarea></label>' +
        '<label class="rev-check"><input type="checkbox" name="verified" required><span>已核对高亮字段及所属单据，人工值与可辨认原文一致。</span></label>' +
        '<p id="rev-form-error" class="rev-form-error" role="alert" hidden></p>' +
        '<div class="rev-form-footer"><span class="muted">仅处理当前疑点；其他未决项继续保留。</span><button type="submit" class="btn primary">保存修正并重新核验</button></div></form>';
    } else {
      action = '<div class="alert success"><strong>本疑点已完成修正与重新核验</strong><p>当前采用值：<span class="mono">' + esc(app, issue.value) + '</span>。整案结论仍取决于全部必需材料与其他疑点。</p></div>';
    }
    return '<section class="panel rev-detail"><div class="panel-head"><div><span class="rev-eyebrow">疑点 ' + esc(app, issue.id.toUpperCase()) + ' · ' + esc(app, issue.type) + '</span><h2>' + esc(app, issue.title) + '</h2></div>' + app.badge(done ? '已处理' : '待复核', done ? 'success' : 'warning') + '</div>' +
      '<div class="panel-body"><div class="rev-source-line"><span>证据定位</span><strong>' + esc(app, issue.source) + '</strong><span class="rev-highlight-chip">高亮：' + esc(app, issue.field) + '</span></div>' +
      '<div class="rev-evidence-wrap">' + app.evidence(evidenceKind, issue.field) + '</div>' +
      '<div class="rev-readings"><div><span>疑点字段</span><strong>' + esc(app, issue.field) + '</strong></div><div><span>机器读数</span><strong class="mono">' + esc(app, issue.machine) + '</strong></div><div><span>当前采用值</span><strong class="mono">' + esc(app, issue.value || '尚未确认') + '</strong></div></div>' +
      (issue.note ? '<p class="rev-existing-note"><strong>处理说明：</strong>' + esc(app, issue.note) + '</p>' : '') + action + correctionHistory(app, issue) + '</div></section>';
  }

  App.views.review = {
    render: function (app) {
      var active = selectedIssue(app);
      var filter = app.ui.reviewFilter || '全部疑点';
      var rows = app.state.issues.filter(function (item) { return filter === '全部疑点' || item.type === filter; });
      var open = app.state.issues.filter(function (item) { return item.status === 'open'; }).length;
      return '<div class="rev-page"><div class="rev-page-heading"><p class="muted">定位原文、记录依据，逐项完成复核。</p><div class="rev-heading-status">' + app.badge(open + ' 项待处理', open ? 'warning' : 'success') + '<span class="rev-version">V' + esc(app, app.state.materialVersion) + ' / r' + esc(app, app.state.round) + '</span></div></div>' +
        '<div class="rev-layout"><aside class="panel rev-list-panel"><div class="panel-head"><h2>疑点清单</h2><span class="muted">' + app.state.issues.length + ' 项</span></div><div class="rev-filter" role="group" aria-label="按疑点类型筛选">' + TYPES.map(function (type) {
          return '<button type="button" class="rev-filter-btn' + (filter === type ? ' is-active' : '') + '" data-rev-filter="' + type + '" aria-pressed="' + (filter === type) + '">' + type + '</button>';
        }).join('') + '</div><div class="rev-issue-list">' + (rows.length ? rows.map(function (item) {
          return '<button type="button" class="rev-issue' + (active && active.id === item.id ? ' is-selected' : '') + '" data-rev-select="' + esc(app, item.id) + '" aria-pressed="' + !!(active && active.id === item.id) + '"><span class="rev-issue-top"><span class="rev-issue-type">' + esc(app, item.type) + '</span>' + app.badge(item.status === 'resolved' ? '已处理' : '待复核', item.status === 'resolved' ? 'success' : 'warning') + '</span><strong class="rev-issue-title">' + esc(app, item.title) + '</strong><span class="rev-issue-source">' + esc(app, item.source) + '</span><span class="rev-issue-field">' + esc(app, item.field) + '<span class="mono">' + esc(app, item.value || item.machine) + '</span></span></button>';
        }).join('') : '<p class="empty">此类型暂无疑点</p>') + '</div><div class="rev-list-note">疑点类型决定处理路径。单项处理完成后，系统保留原读数、修正依据与重审轮次。</div></aside>' + detail(app, active) + '</div></div>';
    },
    bind: function (app) {
      document.querySelectorAll('[data-rev-filter]').forEach(function (button) { button.addEventListener('click', function () { app.ui.reviewFilter = button.dataset.revFilter; app.ui.reviewSelected = null; app.render(); }); });
      document.querySelectorAll('[data-rev-select]').forEach(function (button) { button.addEventListener('click', function () { app.ui.reviewSelected = button.dataset.revSelect; app.render(); }); });
      bindRoutes(app);
      var form = document.getElementById('rev-correction-form');
      if (!form) return;
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        var issue = selectedIssue(app);
        if (!issue || issue.status === 'resolved' || issue.type !== '识别质量') return;
        var value = form.elements.value.value.trim();
        var reason = form.elements.reason.value.trim();
        var error = document.getElementById('rev-form-error');
        var message = !value ? '请填写人工核对值。' : value === String(issue.value || issue.machine) ? '人工核对值尚未变更，请核对原文后填写正确值。' : /[?？]/.test(value) ? '人工核对值仍含无法辨认的占位符，请补充清晰证据后处理。' : issue.id === 'q1' && value !== 'DEMO-REG-0861' ? '人工值与当前合成证据不符，请核对高亮编码区：DEMO-REG-0861。' : !reason ? '请填写修正依据，说明核对的原文与位置。' : !form.elements.verified.checked ? '请先确认已核对原文与单据归属。' : '';
        if (message) { error.textContent = message; error.hidden = false; return; }
        var before = issue.value || issue.machine;
        app.state.round += 1;
        recordCorrection(app, issue, before, value, reason);
        issue.value = value;
        issue.note = reason;
        issue.status = 'resolved';
        app.log('疑点 ' + issue.id + ' 人工修正并重新核验：' + issue.field + '，' + before + ' → ' + value + '。依据：' + reason);
        app.save();
        app.render();
        app.toast('当前疑点已修正，已生成新核验轮次；其余疑点继续保留。');
      });
    }
  };

  function bindRoutes(app) { document.querySelectorAll('[data-rev-route]').forEach(function (button) { button.addEventListener('click', function () { app.go(button.dataset.revRoute); }); }); }
  function compareFixture(scenario) {
    return {
      scenario: scenario,
      registration: { machine: 'DEMO-VIN-00000005', original: scenario === 'material-conflict' ? 'DEMO-VIN-00000005' : 'DEMO-VIN-00000006', value: 'DEMO-VIN-00000005' },
      contract: { machine: 'DEMO-VIN-00000006', original: 'DEMO-VIN-00000006', value: 'DEMO-VIN-00000006' },
      disposition: '', reason: ''
    };
  }
  function compareState(app) {
    if (!app.state.compareEvidence) app.state.compareEvidence = compareFixture('misread');
    return app.state.compareEvidence;
  }
  function compareScenario(state) {
    return state.scenario || (state.registration.original === state.contract.original ? 'misread' : 'material-conflict');
  }
  function comparisonIssue(app) { return app.state.issues.find(function (issue) { return issue.id === 'q4'; }) || app.state.issues.find(function (issue) { return issue.type === '一致性'; }); }
  function comparisonDraft(app) {
    var state = compareState(app);
    return app.ui.compareDraft || { mode: state.disposition || '', side: '', value: '', reason: state.reason || '', verified: false };
  }
  function comparePanel(app, kind, draft, locked) {
    var state = compareState(app)[kind];
    var isRegistration = kind === 'registration';
    var title = isRegistration ? '机动车登记证书' : '融资租赁合同';
    var issue = comparisonIssue(app);
    var resolved = issue && issue.status === 'resolved';
    return '<section class="panel rev-compare-panel' + (resolved ? ' is-consistent' : ' is-conflict') + '"><div class="panel-head"><div><span class="rev-eyebrow">' + (isRegistration ? '证据 A · 登记证第 1 页' : '证据 B · 合同第 1 页') + ' · 材料 V' + esc(app, app.state.materialVersion) + '</span><h2>' + title + '</h2></div>' + app.badge(resolved ? '已核对' : '存在差异', resolved ? 'success' : 'danger') + '</div><div class="panel-body"><div class="rev-evidence-wrap">' + app.evidence(kind, '车辆识别代号') + '</div><div class="rev-vin-field"><span>车辆识别代号 · 当前采用值</span><strong class="mono">' + esc(app, state.value) + '</strong></div><div class="rev-machine-line"><span>原始机器读数</span><code>' + esc(app, state.machine) + '</code></div><label class="field rev-original-label">示意原文中的字段值<input class="mono" name="' + kind + 'Original" value="' + esc(app, state.original) + '" readonly aria-label="' + title + '原文字段，只读"><small class="muted">来自当前材料版本的合成证据，只读保留；审核仅允许修正识别结果。</small></label></div></section>';
  }

  App.views.compare = {
    render: function (app) {
      var state = compareState(app);
      var draft = comparisonDraft(app);
      var issue = comparisonIssue(app);
      var locked = !!issue && issue.status === 'resolved';
      var labels = { registration: '登记证', contract: '合同' };
      var supplemented = state.disposition === 'supplemented';
      return '<div class="rev-page rev-compare-page"><div class="rev-page-heading"><p class="muted">同一车辆 · 同一字段语义 · 双侧证据并排核对</p><button type="button" class="btn" data-rev-route="review">← 返回疑点清单</button></div>' +
        '<div class="alert ' + (locked ? 'success' : 'warning') + '"><strong>' + (locked ? (supplemented ? '本项冲突已通过补件重新核验' : '本项冲突已按原文修正并重新核验') : '车辆识别代号不一致，需人工核对双侧原文') + '</strong><p>' + (locked ? '两侧当前采用值一致，原机器读数与处理依据继续保留。其他疑点仍需分别处理。' : '机器读数存在末位 5 / 6 的差异，请以本情形的双侧只读原文核对。识别置信度不能作为取舍依据；原文确有差异时，保留冲突并发起补件。') + '</p></div>' +
        '<div class="rev-scenario-bar"><label for="rev-scenario-select">切换合成演示情形</label><select id="rev-scenario-select"><option value="misread"' + (compareScenario(state) === 'misread' ? ' selected' : '') + '>识别误读 · 双侧原文均为 6</option><option value="material-conflict"' + (compareScenario(state) === 'material-conflict' ? ' selected' : '') + '>材料冲突 · 初始原文为 5 / 6</option></select><span class="muted">切换会加载预置证据，生成新材料版本并重新核验；旧修正与报告保留。</span></div>' +
        '<div class="rev-object-strip"><span><strong>比对对象</strong>演示车辆 A</span><span><strong>字段口径</strong>车辆识别代号 ↔ 车辆识别代号</span><span class="muted">DEMO 编号为合成标识，不是合法 VIN</span></div>' +
        '<form id="rev-compare-form" novalidate><div class="rev-compare-grid">' + comparePanel(app, 'registration', draft, locked) + comparePanel(app, 'contract', draft, locked) + '</div>' +
        '<section class="panel rev-decision-panel"><div class="panel-head"><h2>' + (locked ? '处理结论与依据' : '确定处理方式') + '</h2><span class="muted">内部演示 · 不包含外部真实性核验</span></div><div class="panel-body">' +
        (locked ? '<div class="rev-decision-result"><span class="badge success">' + (supplemented ? '补件后重新核验一致' : '识别误读已修正') + '</span><p>' + esc(app, state.reason) + '</p><div class="muted">已更正：' + esc(app, labels[state.correctedSide] || '指定单据') + '；保留双侧证据及处理记录。</div></div>' :
          '<fieldset class="rev-choice-set"><legend class="rev-sr-only">冲突处理方式</legend><label class="rev-choice' + (draft.mode === 'misread' ? ' is-active' : '') + '"><input type="radio" name="mode" value="misread"' + (draft.mode === 'misread' ? ' checked' : '') + '><span><strong>识别误读</strong><small>双侧原文一致，明确修正某一侧读数。</small></span></label><label class="rev-choice' + (draft.mode === 'conflict' ? ' is-active' : '') + '"><input type="radio" name="mode" value="conflict"' + (draft.mode === 'conflict' ? ' checked' : '') + '><span><strong>材料冲突待补件</strong><small>双侧原文不同，保留疑点并补充材料。</small></span></label><label class="rev-choice is-disabled"><input type="radio" name="mode" value="exemption" disabled><span><strong>适用批准的豁免条款</strong><small>暂不可用：尚无已获批准的规则及条款。</small></span></label></fieldset>' +
          (draft.mode === 'misread' ? '<div class="grid-2 rev-correction-inputs"><label class="field"><span>明确修正哪一侧 <span class="rev-required">*</span></span><select name="side"><option value="">请选择单据</option><option value="registration"' + (draft.side === 'registration' ? ' selected' : '') + '>登记证</option><option value="contract"' + (draft.side === 'contract' ? ' selected' : '') + '>合同</option></select></label><label class="field"><span>核对后的正确值 <span class="rev-required">*</span></span><input name="value" class="mono" value="' + esc(app, draft.value) + '" maxlength="100" placeholder="必须与该侧原文一致" autocomplete="off"></label></div><p class="rev-explain">只有确认两侧原文一致、指定侧读数实际更正，且更正后双方采用值一致，才能消除此项冲突。</p>' : draft.mode === 'conflict' ? '<div class="alert warning rev-disposition-hint">材料冲突将继续标为待处理。保存依据后，可到接入与补件补充更正后的材料；整案不能因此通过。</div>' : '<p class="rev-explain">请先选定处理方式，再填写原文核对依据。</p>') +
          '<label class="field"><span>处理依据 <span class="rev-required">*</span></span><textarea name="reason" rows="3" maxlength="500" placeholder="说明两侧证据位置、核对结果与处理原因。" required>' + esc(app, draft.reason) + '</textarea></label><label class="rev-check"><input type="checkbox" name="verified"' + (draft.verified ? ' checked' : '') + '><span>已核对同一车辆、同一字段的双侧原文及上述处理依据。</span></label><p id="rev-compare-error" class="rev-form-error" role="alert" hidden></p><div class="rev-form-footer"><span class="muted">保存时记录材料版本、重审轮次与原始读数。</span><button class="btn primary" type="submit">' + (draft.mode === 'conflict' ? '保存冲突依据' : '保存并重新核验') + '</button></div>') +
        (state.disposition === 'conflict' && !locked ? '<div class="rev-pending-action"><span class="badge warning">冲突保留 · 待补充材料</span><button class="btn" type="button" data-rev-route="intake">前往接入与补件 →</button></div>' : '') + '</div></section></form>' + (issue ? correctionHistory(app, issue) : '') + '</div>';
    },
    bind: function (app) {
      bindRoutes(app);
      var scenarioSelect = document.getElementById('rev-scenario-select');
      if (scenarioSelect) scenarioSelect.addEventListener('change', function () {
        var scenario = scenarioSelect.value;
        if (scenario !== 'misread' && scenario !== 'material-conflict') return;
        var previous = compareState(app);
        if (scenario === compareScenario(previous)) return;
        var issue = comparisonIssue(app);
        if (!issue) return;
        var previousVersion = app.state.materialVersion;
        app.state.compareEvidence = compareFixture(scenario);
        app.state.materialVersion += 1;
        app.state.round += 1;
        if (!app.state.files) app.state.files = [];
        app.state.files.push({ name: '合成对照证据_' + (scenario === 'misread' ? '识别误读' : '材料冲突') + '_V' + app.state.materialVersion, type: '跨单据对照', status: '已归属', version: app.state.materialVersion });
        issue.value = app.state.compareEvidence.registration.value;
        issue.status = 'open';
        issue.pendingSupplement = false;
        issue.note = '已载入新的合成材料情形，双侧机器读数待重新核验。';
        delete app.ui.compareDraft;
        app.log('切换合成演示情形为' + (scenario === 'misread' ? '识别误读' : '材料冲突') + '，材料 V' + previousVersion + ' → V' + app.state.materialVersion + '，一致性疑点重新打开。此前原文：登记证 ' + previous.registration.original + '、合同 ' + previous.contract.original + '；旧修正和报告保留。');
        app.save();
        app.render();
        app.toast('已载入预置合成证据并生成新材料版本，请重新核对一致性疑点。');
      });
      var form = document.getElementById('rev-compare-form');
      var issue = comparisonIssue(app);
      if (!form || !issue || issue.status === 'resolved') return;
      function readDraft() {
        var checked = form.querySelector('[name="mode"]:checked');
        return {
          mode: checked ? checked.value : '', side: form.elements.side ? form.elements.side.value : '',
          value: form.elements.value ? form.elements.value.value.trim() : '', reason: form.elements.reason.value.trim(),
          verified: form.elements.verified.checked
        };
      }
      form.querySelectorAll('[name="mode"]').forEach(function (radio) { radio.addEventListener('change', function () { app.ui.compareDraft = readDraft(); app.render(); }); });
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        var draft = readDraft();
        var state = compareState(app);
        var message = !draft.mode ? '请选择“识别误读”或“材料冲突待补件”。' : !draft.reason ? '请填写处理依据。' : !draft.verified ? '请先确认已核对双侧原文与字段归属。' : '';
        if (!message && draft.mode === 'misread') {
          if (draft.side !== 'registration' && draft.side !== 'contract') message = '请明确选择需要更正的单据。';
          else if (!draft.value) message = '请填写核对后的正确值。';
          else if (draft.value === state[draft.side].value) message = '指定侧采用值未发生变化，不能直接消除冲突。';
          else if (draft.value !== state[draft.side].original) message = '更正值必须与指定侧核对的原文一致。';
          else if (state.registration.original !== state.contract.original) message = '两侧原文仍然不同，应选择“材料冲突待补件”。';
          else if (draft.value !== state[draft.side === 'registration' ? 'contract' : 'registration'].value) message = '更正后两侧采用值仍不一致，当前不能消除此项冲突。';
        }
        if (!message && draft.mode === 'conflict' && state.registration.original === state.contract.original) message = '两侧原文一致，请核对是否为识别误读并明确更正侧。';
        if (message) { var error = document.getElementById('rev-compare-error'); error.textContent = message; error.hidden = false; return; }
        if (draft.mode !== 'misread' && draft.mode !== 'conflict') return;
        state.disposition = draft.mode;
        state.reason = draft.reason;
        app.state.round += 1;
        if (draft.mode === 'misread') {
          var before = state[draft.side].value;
          var sideLabel = draft.side === 'registration' ? '登记证' : '合同';
          var correction = recordCorrection(app, issue, before, draft.value, draft.reason, sideLabel + ' · 第1页 · 车辆识别代号');
          correction.side = draft.side;
          correction.machine = state[draft.side].machine;
          correction.original = state[draft.side].original;
          state[draft.side].value = draft.value;
          state.correctedSide = draft.side;
          issue.value = state.registration.value;
          issue.status = 'resolved';
          issue.pendingSupplement = false;
          issue.note = sideLabel + '识别误读，已按原文修正。依据：' + draft.reason;
          app.log('跨单据重核：' + sideLabel + '车辆识别代号 ' + before + ' → ' + draft.value + '，双侧采用值一致。依据：' + draft.reason);
        } else {
          issue.status = 'open';
          issue.pendingSupplement = true;
          issue.note = '双侧原文存在材料冲突，待补件。依据：' + draft.reason;
          app.log('跨单据重核：双侧原文冲突，疑点继续保留并待补件。依据：' + draft.reason);
        }
        delete app.ui.compareDraft;
        app.save();
        if (draft.mode === 'conflict') app.go('intake');
        else app.render();
        app.toast(draft.mode === 'misread' ? '指定侧已按原文更正，本项一致性疑点已重新核验。' : '已保存材料冲突依据，疑点保留，请补充材料。');
      });
    }
  };
}());

