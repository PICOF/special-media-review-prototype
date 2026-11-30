/* Field checks share the business review surface; method details stay behind the UI. */
(function () {
  const original = App.views.review;
  App.views.review = {
    render(a) {
      const field = a.ui.reviewCase === 'field';
      return `<div class="review-case-picker"><label for="review-case-select">核验材料</label><select id="review-case-select"><option value="main" ${!field?'selected':''}>SMC-2026-001 · 材料审核</option><option value="field" ${field?'selected':''}>C19-DEMO · 登记证车辆标识</option></select><span>示例数据</span></div>${field ? a.views.cooperation.render(a) : original.render(a)}`;
    },
    bind(a) {
      document.getElementById('review-case-select').onchange = event => { a.ui.reviewCase = event.target.value; a.render(); };
      if (a.ui.reviewCase === 'field') a.views.cooperation.bind(a); else original.bind(a);
    }
  };
}());
