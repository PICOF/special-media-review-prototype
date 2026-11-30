(function () {
  'use strict';

  var App = window.App = window.App || {};
  App.views = App.views || {};
  var STATUS = {
    unloaded: '待载入', loaded: '待读取', read: '待读取结果核对',
    needs_review: '待原文复核', needs_evidence: '证据不足 · 待补拍',
    supplement_requested: '已发起定向补拍', field_confirmed: '本字段已核对',
    resolved: '已核验', pending: '待处理', open: '待处理'
  };
  function list(value) { return Array.isArray(value) ? value : []; }
  function present(value) { return value !== undefined && value !== null && value !== ''; }
  function first() {
    for (var i = 0; i < arguments.length; i += 1) if (present(arguments[i])) return arguments[i];
    return null;
  }
  function plain(value) {
    if (!present(value)) return '未留存';
    if (Array.isArray(value)) return value.map(plain).join('；');
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  }
  function wording(value) {
    return plain(value).replace(/多模态\s*AI/gi, '复核读取').replace(/\bOCR\b/gi, '初次读取')
      .replace(/\bAI\b/g, '复核读取').replace(/双路读取|两路读取/g, '初次读取与复核读取')
      .replace(/双路|两路/g, '两次读取')
      .replace(/协作报告快照|协作报告|协作快照/g, '字段核验记录').replace(/协作/g, '字段核验');
  }
  function e(a, value) { return a.esc(wording(value)); }
  function status(value) { return STATUS[value] || wording(value); }
  function tone(value) {
    if (value === 'field_confirmed' || value === '凭证审核通过' || value === 'resolved') return 'success';
    if (/needs_|supplement_requested|待处理/.test(value || '')) return 'warning';
    return 'neutral';
  }
  function stamp(value) {
    if (!present(value)) return 0;
    var date = Date.parse(value);
    if (!Number.isNaN(date)) return date;
    var match = String(value).match(/^(\d{4})[年/.-](\d{1,2})[月/.-](\d{1,2})日?\s*(\d{1,2})[:：](\d{1,2})(?:[:：](\d{1,2}))?/);
    return match ? new Date(+match[1], +match[2] - 1, +match[3], +match[4], +match[5], +(match[6] || 0)).getTime() : 0;
  }
  function displayTime(value) {
    if (!present(value)) return '时间未留存';
    if (/^\d{4}-\d{2}-\d{2}T/.test(String(value)) && stamp(value)) {
      return new Date(value).toLocaleString('zh-CN', { hour12: false });
    }
    return value;
  }
  function init(a) { a.ui = a.ui || {}; }
  function typeLabel(item) { return item.type === 'report' ? (item.owner === 'field' ? '字段核验记录' : '审核报告') : '操作记录'; }
  function items(a) {
    var s = a.state || {}, c = s.cooperation || {}, rows = [], sequence = 0;
    function add(raw, index, owner, type) {
      var isReport = type === 'report';
      // Reports in the field case are themselves frozen snapshots. Main reports must use snapshot.
      var snap = owner === 'field' && isReport ? raw : raw.snapshot;
      if (!snap || typeof snap !== 'object') snap = null;
      var at = first(raw.at, raw.generatedAt, raw.createdAt, raw.time);
      var title = isReport ? (owner === 'field' ? '保存字段核验记录 ' : '保存审核报告 ') + plain(first(raw.label, raw.id, '未留存编号')) : wording(first(raw.text, '操作内容未留存'));
      var state = snap ? first(snap.result, snap.status, '操作已记录') : '摘要记录';
      rows.push({
        id: owner + '-' + type + '-' + plain(first(raw.id, index)), owner: owner, type: type,
        title: title, time: at, at: at,
        caseId: first(snap && snap.caseId, raw.caseId),
        materialVersion: first(snap && snap.materialVersion, snap && snap.v, raw.materialVersion, raw.v),
        round: first(snap && snap.round, snap && snap.r, raw.round, raw.r),
        status: status(state), statusCode: state,
        snapshot: snap, raw: raw, order: sequence++, timestamp: stamp(at)
      });
    }
    list(s.events).forEach(function (row, i) { add(row, i, 'main', 'event'); });
    list(s.reports).forEach(function (row, i) { add(row, i, 'main', 'report'); });
    list(c.events).forEach(function (row, i) { add(row, i, 'field', 'event'); });
    list(c.reports).forEach(function (row, i) { add(row, i, 'field', 'report'); });
    return rows.sort(function (left, right) { return right.timestamp - left.timestamp || right.order - left.order; });
  }
  function filtered(a, rows) {
    var ui = a.ui || {}, query = String(ui.historyQuery || '').trim().toLocaleLowerCase();
    return (rows || items(a)).filter(function (item) {
      if (ui.historyCase && ui.historyCase !== 'all' && item.owner !== ui.historyCase) return false;
      if (ui.historyType && ui.historyType !== 'all' && item.type !== ui.historyType) return false;
      var searchable = wording([item.title, item.caseId, item.status, item.time,
        typeLabel(item), item.owner === 'main' ? '材料审核主案' : '字段核对案件',
        item.snapshot || '该记录仅保留操作摘要']);
      return !query || searchable.toLocaleLowerCase().indexOf(query) !== -1;
    });
  }
  function fact(a, label, value, mono) {
    return '<div><dt>' + label + '</dt><dd' + (mono ? ' class="mono"' : '') + '>' + e(a, value) + '</dd></div>';
  }
  function section(title, content) {
    return '<section class="hist-section"><h3>' + title + '</h3>' + content + '</section>';
  }
  function note(a, value) { return '<p class="hist-note">' + e(a, value) + '</p>'; }
  function corrections(a, saved, field) {
    var rows = list(saved.corrections);
    if (!rows.length) return note(a, '该快照未留存修正记录。');
    return '<div class="hist-records">' + rows.map(function (row) {
      var outputs = row.machineOutputs || {}, adopted = row.adopted || {};
      var before = first(row.before, row.machine, outputs.ocr && outputs.ocr.value);
      var after = first(row.after, row.value, adopted.value);
      var reason = first(row.reason, adopted.reason);
      return '<article class="hist-record"><div class="hist-record-heading"><strong>' + e(a, first(row.field, field, '字段修正')) + '</strong><time>' + e(a, displayTime(first(row.at, row.time))) + '</time></div>' +
        '<dl class="hist-values">' + fact(a, '修正前 / 初次读取值', before, true) + fact(a, '修正后 / 采用值', after, true) + '</dl>' +
        (outputs.ai ? '<dl class="hist-facts hist-compact">' + fact(a, '复核读取值', outputs.ai.value, true) + '</dl>' : '') +
        '<p><span class="hist-label">修正理由</span>' + e(a, reason) + '</p>' +
        '<p><span class="hist-label">证据来源</span>' + e(a, first(row.source, row.evidenceId, adopted.evidenceId)) + '</p></article>';
    }).join('') + '</div>';
  }
  function supplements(a, saved) {
    if (!list(saved.supplements).length) return '';
    return section('当时的补充材料记录', '<div class="hist-records">' + saved.supplements.map(function (row) {
      var state = row.status === 'received' ? '已接收' : row.status === 'requested' ? '已申请' : row.status;
      var result = row.resultQuality === 'clear' ? '补拍内容清晰' : row.resultQuality === 'still_unclear' ? '补拍后仍不清晰' : row.result;
      return '<article class="hist-record"><div class="hist-record-heading"><strong>' + e(a, first(row.field, row.title, row.id, present(row.version) ? '补充材料 V' + row.version : '补充材料')) + '</strong><span>' + e(a, state) + '</span></div><dl class="hist-facts hist-compact">' +
        fact(a, '补充要求', first(row.requirement, row.reason)) + fact(a, '证据定位', first(row.location, row.source)) +
        (result ? fact(a, '接收后结果', result) : '') + fact(a, '申请时间', displayTime(first(row.at, row.time))) +
        (row.receivedAt ? fact(a, '接收时间', displayTime(row.receivedAt)) : '') + '</dl></article>';
    }).join('') + '</div>');
  }
  function mainDetails(a, saved) {
    var issues = list(saved.issues), comparison = saved.compareEvidence;
    var html = section('当时的审核状态', '<dl class="hist-facts">' +
      fact(a, '材料齐套', typeof saved.materialComplete === 'boolean' ? (saved.materialComplete ? '已齐套' : '未齐套') : null) +
      fact(a, '结构确认', typeof saved.structureConfirmed === 'boolean' ? (saved.structureConfirmed ? '已确认' : '待确认') : null) +
      fact(a, '规则版本', saved.rulesVersion) + fact(a, '当时回传状态', saved.receipt) + '</dl>' +
      '<div class="hist-conclusion"><strong>当时结论</strong><p>' + e(a, first(saved.conclusion, saved.result, '该操作未单独留存审核结论。')) + '</p></div>');
    html += section('当时的疑点与核验结果', issues.length ? '<div class="hist-records">' + issues.map(function (issue) {
      return '<article class="hist-record"><div class="hist-record-heading"><strong>' + e(a, first(issue.title, issue.field, issue.id)) + '</strong>' + a.badge(status(issue.status), tone(issue.status)) + '</div>' +
        '<dl class="hist-values">' + fact(a, '初次读取值', issue.machine, true) + fact(a, '当时采用值', issue.value, true) + '</dl>' +
        '<p><span class="hist-label">核验说明</span>' + e(a, issue.note) + '</p><p><span class="hist-label">证据定位</span>' + e(a, first(issue.location, issue.source)) + '</p></article>';
    }).join('') + '</div>' : note(a, Array.isArray(saved.issues) ? '该快照未包含疑点条目；不能据此认定审核通过。' : '该快照未留存疑点明细。'));
    html += section('已保存的修正前后值', corrections(a, saved));
    var evidence = '';
    if (comparison) {
      evidence += '<div class="hist-evidence-grid">' + ['registration', 'contract'].map(function (side) {
        var value = comparison[side];
        if (!value) return '';
        return '<article class="hist-record"><h4>' + (side === 'registration' ? '登记证' : '合同') + '</h4><dl class="hist-facts hist-compact">' +
          fact(a, '已保存原文', value.original, true) + fact(a, '初次读取值', value.machine, true) + fact(a, '当时采用值', value.value, true) +
          fact(a, '证据定位', first(value.location, value.sources, value.source)) + '</dl></article>';
      }).join('') + '</div><p class="hist-note">处理方式：' + e(a, comparison.disposition) + '；处理依据：' + e(a, comparison.reason) + '</p>';
    }
    if (list(saved.files).length) {
      evidence += '<ul class="hist-files">' + saved.files.map(function (file) {
        return '<li><strong>' + e(a, file.name) + '</strong><span>' + e(a, file.type) + ' · ' + (present(file.version) ? 'V' + e(a, file.version) : '版本未留存') + ' · ' + e(a, file.status) + '</span></li>';
      }).join('') + '</ul>';
    }
    html += section('当时的证据与材料', evidence || note(a, '该快照未留存证据与材料清单。'));
    return html + supplements(a, saved);
  }
  function fieldDetails(a, saved) {
    var evidence = saved.evidence || {}, outputs = saved.outputs || {}, rule = saved.rule || {}, adopted = saved.adopted || {};
    var html = section('当时的字段核对结果', '<dl class="hist-facts">' + fact(a, '处理场景', saved.scenario && saved.scenario.title) +
      fact(a, '核对状态', status(saved.status)) + fact(a, '规则版本', rule.version) + fact(a, '当时采用值', adopted.value, true) + '</dl>' +
      '<div class="hist-conclusion"><strong>当时结论与依据</strong><p>' + e(a, first(adopted.reason, rule.reason, saved.conclusion, '该快照未留存结论依据。')) + '</p></div>');
    html += section('当时保存的读取结果', '<dl class="hist-values">' + fact(a, '初次读取值', outputs.ocr && outputs.ocr.value, true) +
      fact(a, '复核读取值', outputs.ai && outputs.ai.value, true) + '</dl>' +
      note(a, first(outputs.inputBoundary, '该快照未留存读取范围说明。')));
    html += section('当时的疑点', '<dl class="hist-facts">' +
      fact(a, '存在差异的位置', Array.isArray(rule.differences) ? (rule.differences.length ? '第 ' + rule.differences.join('、') + ' 字符' : '未记录字符差异') : null) +
      fact(a, '无法完整读取的位置', Array.isArray(rule.unknownPositions) ? (rule.unknownPositions.length ? '第 ' + rule.unknownPositions.join('、') + ' 字符' : '未记录缺失字符') : null) +
      fact(a, '原文是否清晰', typeof rule.evidenceClear === 'boolean' ? (rule.evidenceClear ? '清晰' : '证据仍不足') : null) + '</dl>');
    html += section('已保存的修正前后值', corrections(a, saved, evidence.field));
    html += section('当时的证据定位', saved.evidence ? '<article class="hist-evidence"><div class="hist-evidence-heading"><strong>' + e(a, evidence.title) + '</strong><span>合成示意 · 只读</span></div>' +
      '<p class="hist-evidence-location">' + e(a, evidence.location) + '</p><p class="hist-evidence-value mono">' + e(a, evidence.display) + '</p>' +
      '<p>' + e(a, evidence.note) + '</p><dl class="hist-facts hist-compact">' + fact(a, '证据编号', evidence.id, true) + fact(a, '对应字段', evidence.field) + '</dl></article>' : note(a, '该快照未留存证据。'));
    return html + supplements(a, saved);
  }
  function details(a, item) {
    if (!item) return '<section class="panel hist-detail"><div class="empty"><h3>暂无可查看的记录</h3><p>调整筛选条件，或完成一次案件处理后查看留痕。</p></div></section>';
    var html = '<section class="panel hist-detail" id="history-detail" aria-label="历史记录详情" tabindex="-1"><div class="panel-head"><div><p class="hist-eyebrow">' + typeLabel(item) + ' · 只读留痕</p><h2>记录详情</h2></div>' + a.badge(item.status, tone(item.statusCode)) + '</div><div class="panel-body">' +
      '<h3 class="hist-operation">' + e(a, item.title) + '</h3><dl class="hist-facts hist-meta">' + fact(a, '记录时间', displayTime(item.at)) +
      fact(a, '所属案件', (item.owner === 'main' ? '材料审核主案' : '字段核对案件') + (item.caseId ? ' · ' + item.caseId : '（未留存编号）')) +
      fact(a, '材料版本', present(item.materialVersion) ? 'V' + item.materialVersion : null) + fact(a, '复核轮次', present(item.round) ? 'r' + item.round : null) + '</dl>';
    if (!item.snapshot) {
      html += '<div class="alert warning hist-legacy"><strong>该记录仅保留操作摘要</strong><p>未留存当时的字段值、修正理由、疑点明细与证据快照。</p></div>';
    } else {
      html += '<p class="hist-snapshot-note">以下内容来自这条记录保存时的快照。</p>' +
        (item.owner === 'field' ? fieldDetails(a, item.snapshot) : mainDetails(a, item.snapshot));
    }
    return html + '</div></section>';
  }
  function option(a, value, label, selected) {
    return '<option value="' + e(a, value) + '"' + (value === selected ? ' selected' : '') + '>' + label + '</option>';
  }
  App.views.history = {
    items: items,
    filtered: filtered,
    render: function (a) {
      init(a);
      var all = items(a), rows = filtered(a, all), selected = rows.find(function (row) { return row.id === a.ui.historyId; }) || rows[0];
      var html = '<div class="hist-page"><div class="hist-toolbar"><a class="hist-back" href="#workspace">← 返回工作台</a><p>查阅案件处理过程及当时保存的证据</p></div>' +
        '<section class="panel hist-filter-panel" aria-label="历史记录筛选"><form id="history-filter-form" class="hist-filters"><label class="field"><span>所属案件</span><select id="history-case">' +
        option(a, 'all', '全部案件', a.ui.historyCase || 'all') + option(a, 'main', '材料审核主案', a.ui.historyCase) + option(a, 'field', '字段核对案件', a.ui.historyCase) + '</select></label>' +
        '<label class="field"><span>记录类型</span><select id="history-type">' + option(a, 'all', '全部类型', a.ui.historyType || 'all') + option(a, 'event', '操作记录', a.ui.historyType) + option(a, 'report', '报告 / 核验记录', a.ui.historyType) + '</select></label>' +
        '<label class="field hist-search"><span>关键词</span><input id="history-query" type="search" value="' + a.esc(a.ui.historyQuery || '') + '" placeholder="搜索操作、案件、字段或证据" autocomplete="off"></label><div class="hist-filter-actions"><button class="btn primary" type="submit">查询</button><button class="btn" type="button" data-history-reset>重置</button></div></form></section>' +
        '<div class="hist-layout"><section class="panel hist-list-panel" aria-label="历史记录列表"><div class="panel-head"><div><h2>全部历史</h2><p class="muted">按时间从新到旧</p></div><span class="hist-count" aria-live="polite">' + rows.length + ' / ' + all.length + ' 条</span></div>';
      html += rows.length ? '<ol class="hist-list">' + rows.map(function (item) {
        return '<li><button type="button" class="hist-item' + (selected && selected.id === item.id ? ' active' : '') + '" data-history-id="' + a.esc(item.id) + '" aria-controls="history-detail" aria-pressed="' + (selected && selected.id === item.id ? 'true' : 'false') + '"><span class="hist-item-top"><span class="hist-kind">' + typeLabel(item) + '</span><time>' + e(a, displayTime(item.at)) + '</time></span><strong>' + e(a, item.title) + '</strong><span class="hist-item-meta">' +
          e(a, item.caseId || (item.owner === 'main' ? '材料审核主案' : '字段核对案件')) + ' · ' + (present(item.materialVersion) ? 'V' + e(a, item.materialVersion) : '版本未留存') + ' / ' + (present(item.round) ? 'r' + e(a, item.round) : '轮次未留存') + '</span><span class="hist-item-bottom">' + a.badge(item.status, tone(item.statusCode)) + '<span>查看详情 →</span></span></button></li>';
      }).join('') + '</ol>' : '<div class="empty hist-list-empty"><h3>' + (all.length ? '未找到符合条件的记录' : '尚无历史记录') + '</h3><p>' + (all.length ? '可减少关键词或重置筛选条件。' : '案件处理操作与保存报告会出现在这里。') + '</p></div>';
      return html + '</section>' + details(a, selected) + '</div></div>';
    },
    bind: function (a) {
      init(a);
      var form = document.getElementById('history-filter-form');
      function applyFilters() {
        a.ui.historyCase = document.getElementById('history-case').value;
        a.ui.historyType = document.getElementById('history-type').value;
        a.ui.historyQuery = document.getElementById('history-query').value;
        a.render();
      }
      if (form) form.onsubmit = function (event) { event.preventDefault(); applyFilters(); };
      ['history-case', 'history-type'].forEach(function (id) {
        var input = document.getElementById(id);
        if (input) input.onchange = applyFilters;
      });
      document.querySelectorAll('[data-history-id]').forEach(function (node) {
        node.onclick = function () {
          a.ui.historyId = node.dataset.historyId;
          a.render();
          var target = document.getElementById('history-detail');
          if (target) {
            target.focus({ preventScroll: true });
            if (window.matchMedia && window.matchMedia('(max-width: 760px)').matches) target.scrollIntoView({ block: 'start' });
          }
        };
      });
      var reset = document.querySelector('[data-history-reset]');
      if (reset) reset.onclick = function () {
        a.ui.historyCase = 'all'; a.ui.historyType = 'all'; a.ui.historyQuery = ''; a.render();
      };
    }
  };
}());
