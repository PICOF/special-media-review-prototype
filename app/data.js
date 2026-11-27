/* Synthetic fixtures only. No real customer data or recognition service. */
window.PrototypeData = {
  schema: 1, caseId: 'SMC-2026-001', materialVersion: 1, round: 1,
  materialComplete: false, structureConfirmed: false, ruleReady: true, rulesVersion: 'DEMO-R1',
  issues: [
    {id:'q1',type:'识别质量',title:'打刻编码有一位无法辨认',field:'登记证编号',machine:'DEMO-REG-08?1',value:'DEMO-REG-08?1',status:'open',source:'登记证 · 物理页01 · 编码区',note:''},
    {id:'q2',type:'版面解析',title:'抵押记录跨行，字段归属待确认',field:'抵押权人',machine:'示例融资租赁公司',value:'示例融资租赁公司',status:'open',source:'登记证 · 物理页02 · 抵押登记第2行',note:''},
    {id:'q3',type:'附件归集',title:'缺少当前抵押登记的续页',field:'抵押登记续页',machine:'未提供',value:'未提供',status:'open',source:'登记证 · 物理页03缺失',note:''},
    {id:'q4',type:'一致性',title:'登记证与合同的车辆标识不一致',field:'车辆识别代号',machine:'DEMO-VIN-00000005',value:'DEMO-VIN-00000005',status:'open',source:'登记证01与合同01',note:''}
  ],
  compareEvidence: {scenario:'misread',registration:{machine:'DEMO-VIN-00000005',original:'DEMO-VIN-00000006',value:'DEMO-VIN-00000005'},contract:{machine:'DEMO-VIN-00000006',original:'DEMO-VIN-00000006',value:'DEMO-VIN-00000006'},disposition:'',reason:''},
  corrections: [], supplements: [], reports: [], receipt:'未回传',
  events: [{time:'2026-11-26 09:20',text:'创建合成演示案件，载入登记证两页及对照合同。'}, {time:'2026-11-26 09:21',text:'演示系统完成初检，发现四类待处理事项；缺页进入定向补件。'}],
  files: [{name:'示例登记证_物理页01',type:'登记证',status:'已归属',version:1},{name:'示例登记证_物理页02',type:'登记证',status:'已归属',version:1},{name:'示例融资租赁合同_第01页',type:'合同',status:'已归属',version:1}]
};
