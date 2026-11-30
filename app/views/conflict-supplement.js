/* Extends intake with a distinct supplement task bound only to q4. */
(function(){
 const base=App.views.intake;
 const render=base.render.bind(base),bind=base.bind.bind(base);
 base.render=function(a){
   let html=render(a);const q=a.state.issues.find(i=>i.id==='q4');
   if(!a.state.ruleReady)html='<div class="alert danger" style="margin-bottom:20px">规则暂不可用：以下保留上次核验记录，当前缺页结论不重新确认。请先交规则负责人处理，补件自动核验暂停。</div>'+html;
   if(!q.pendingSupplement)return html;
   return `<section class="panel" style="margin-bottom:20px"><div class="panel-head"><div><h2>车辆标识冲突 · 独立补件任务</h2><p class="muted">SUP-DEMO-002 · 仅关联 Q4，不替代续页补件</p></div>${a.badge('待补正材料','danger')}</div><div class="panel-body stack"><div class="alert warning">登记证与合同原文的车辆标识不同。需业务专员提供正确合同，并以新材料版重新核对双方证据。</div><div class="grid-2"><div class="inline-info">原合同：<span class="mono">${a.esc(a.state.compareEvidence?.contract.original)}</span><br>本次载入：合成更正合同，车辆标识与登记证原文 <span class="mono">${a.esc(a.state.compareEvidence?.registration.original)}</span> 一致。</div><label class="field"><span>补正材料说明 *</span><textarea id="conflict-supplement-reason" placeholder="说明补正合同的来源及本次核对依据"></textarea></label></div><div class="toolbar"><button class="btn primary" id="conflict-supplement-submit">载入示例更正合同并系统重审</button><span class="muted">受控合成演示；旧材料继续保存在历史报告快照中。</span></div></div></section>`+html;
 };
 base.bind=function(a){bind(a);const button=document.getElementById('conflict-supplement-submit');if(!button)return;button.onclick=()=>{
   if(!a.state.ruleReady){a.toast('规则不可用，请先处理规则状态。');return;}
   const reason=document.getElementById('conflict-supplement-reason').value.trim();if(!reason){a.toast('请填写补正材料说明。');return;}
   const q=a.state.issues.find(i=>i.id==='q4'),e=a.state.compareEvidence;
   a.state.materialVersion++;a.state.round++;
   const previous=JSON.parse(JSON.stringify(e.contract));
   e.contract={original:e.registration.original,machine:e.registration.original,value:e.registration.original,source:'更正合同 · 第01页 · 材料 V'+a.state.materialVersion};
   e.registration.value=e.registration.original;
   e.disposition='supplemented';e.reason=reason;e.correctedSide='contract';
   q.status='resolved';q.value=e.registration.original;q.pendingSupplement=false;q.note='合同补正后系统重新核验，双方原文一致。依据：'+reason;
   a.state.corrections.push({issueId:'q4',kind:'new-material',source:'更正合同 · 第01页 · 材料 V'+a.state.materialVersion,machine:previous.machine,before:previous.value,after:e.contract.value,value:e.contract.value,previousEvidence:previous,newEvidence:JSON.parse(JSON.stringify(e.contract)),reason,materialVersion:a.state.materialVersion,round:a.state.round});
   a.state.files.push({name:'示例更正合同_车辆标识补正',type:'合同',status:'已归属',version:a.state.materialVersion});
   a.state.supplements.push({taskId:'SUP-DEMO-002',time:new Date().toLocaleString('zh-CN',{hour12:false}),version:a.state.materialVersion,result:'更正合同受理 → 系统重新核验同车标识 → Q4关闭；Q3续页状态不受影响。'});
   a.log('独立冲突补件受理并系统重审：Q4关闭，旧合同证据保留在历史快照中。');a.render();a.toast('冲突补件已通过系统重审，其他待办状态不变。');
 };};
}());


