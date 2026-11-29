const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict'),crypto=require('crypto');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'PUBLIC-MANIFEST.json'),'utf8'));
const allowed=new Set(['index.html','app/styles.css','app/v2/style.css',...['domain','main','refinements','review','operations'].map(x=>'app/v2/'+x+'.js'),...[2,4,6,8,10].map(n=>'app/assets/evidence-'+n+'.jpg')]);
const scripts=[...html.matchAll(/<script\s+src="([^"]+)"/g)].map(m=>m[1]);
const styles=[...html.matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"/g)].map(m=>m[1]);
for(const f of [...scripts,...styles])assert(allowed.has(f)&&fs.existsSync(path.join(root,f)),'Invalid runtime reference '+f);
for(const entry of manifest.files){assert(allowed.has(entry.path),'Non-public path');const data=fs.readFileSync(path.join(root,entry.path));assert.equal(crypto.createHash('sha256').update(data).digest('hex'),entry.sha256,'Asset hash mismatch');}
function walk(d){return fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);}
for(const file of walk(path.join(root,'app'))){const name=path.relative(root,file).split(path.sep).join('/');assert(allowed.has(name),'Unexpected app asset '+name);if(/\.(js|css)$/.test(file)){const text=fs.readFileSync(file,'utf8');assert(!/wxid_|xwechat_files|[A-Z]:[\\/]|gh[pousr]_[A-Za-z0-9]{20,}/.test(text),'Local identifier or secret');}}
for(const name of ['references','tmp','checks','docs','prompts'])assert(!fs.existsSync(path.join(root,name)),'Private source copied');
const ctx={window:{},console,structuredClone,Date,Set,Map,JSON,setTimeout,clearTimeout};vm.createContext(ctx);for(const s of scripts){const source=fs.readFileSync(path.join(root,s),'utf8');new vm.Script(source,{filename:s}).runInContext(ctx);}const R=ctx.window.R;R.s=R.seed();R.render=()=>{};R.save=()=>{};R.toast=()=>{};
assert.equal(R.s.cases.length,8);R.s.activeCaseId='DEMO-006';assert(R.gates().pass,'Normal fixture must pass');const c=R.c();c.vehicles[0].pages[2].status='缺失';assert(!R.gates().pass,'Missing page cannot pass');c.vehicles[0].pages[2].status='已提交';R.rule().requiredFields=[];assert(!R.gates().pass,'Empty checklist cannot pass');
console.log(JSON.stringify({status:'passed',assets:allowed.size,scripts:scripts.length,publication:'reviewed runtime allowlist',safetyGates:'passed'}));
