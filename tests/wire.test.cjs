const {chromium}=require('playwright');const fs=require('fs');
const html=fs.readFileSync(require('path').join(__dirname,'..','public','app.html'),'utf8');
const fake=`const T={saved_places:[],inbox_items:[],plan_items:[],expenses:[],profiles:[],places:[],sources:[]};window.__T=T;let rt=null;window.__rt=()=>rt&&rt();window.__hasrt=()=>!!rt;
const sess={user:{id:'u1'},access_token:'jwt'};
function q(t){const o={t,f:[],op:'select',sel:'',ord:null,single:null,payload:null,opts:{}};
 const api={select(s){o.sel=s;return api},order(c,x){o.ord=[c,!(x&&x.ascending===false)?false:true];return api},eq(c,v){o.f.push([c,v]);return api},gte(){return api},single(){o.single='single';return api},maybeSingle(){o.single='maybe';return api},
 insert(p){o.op='insert';o.payload=p;return api},upsert(p,opts){o.op='upsert';o.payload=p;o.opts=opts||{};return api},update(p){o.op='update';o.payload=p;return api},delete(){o.op='delete';return api},
 then(res,rej){return run(o).then(res,rej)}};return api}
const join=(r,sel)=>{const c={...r};if(sel.includes('places(*)'))c.places=T.places.find(p=>p.id==r.place_id)||null;if(sel.includes('sources(url)'))c.sources=T.sources.find(s=>s.id==r.source_id)||null;return c};
async function run(o){const m=r=>o.f.every(([c,v])=>r[c]==v);
 if(o.op=='insert'){const rows=[].concat(o.payload).map(p=>({id:'id'+Math.random().toString(36).slice(2),...p}));T[o.t].push(...rows);return{data:o.single?rows[0]:rows,error:null}}
 if(o.op=='upsert'){const p=o.payload,ks=(o.opts.onConflict||'id').split(',');const r=T[o.t].find(x=>ks.every(k=>x[k]==p[k]));r?Object.assign(r,p):T[o.t].push({...p});return{data:null,error:null}}
 if(o.op=='update'){T[o.t].filter(m).forEach(r=>Object.assign(r,o.payload));return{data:null,error:null}}
 if(o.op=='delete'){T[o.t]=T[o.t].filter(r=>!m(r));return{data:null,error:null}}
 let rows=T[o.t].filter(m).map(r=>join(r,o.sel));if(o.ord){const[c,d]=o.ord;rows.sort((a,b)=>((a[c]||0)>(b[c]||0)?1:-1)*(d?-1:1))}
 return o.single?{data:rows[0]||null,error:null}:{data:rows,error:null}}
export const createClient=()=>({from:q,auth:{getSession:async()=>({data:{session:sess}}),onAuthStateChange(){},signOut:async()=>{},signInWithOtp:async()=>({error:null})},channel:()=>({on(_,__,cb){rt=cb;return this},subscribe(){return this}})});`;
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:844}});const p=await ctx.newPage();const errs=[],fails=[];
p.on('pageerror',e=>errs.push('PAGEERR '+e.message));p.on('console',m=>{if(m.type()=='error'&&!/font|net::|favicon/i.test(m.text()))errs.push('CONSOLE '+m.text())});
await p.addInitScript(()=>sessionStorage.setItem('kk_intro','1'));
await p.route('**/*',async r=>{const u=r.request().url();
 if(u=='http://t.local/')return r.fulfill({contentType:'text/html',body:html});
 if(u.endsWith('/config.js'))return r.fulfill({contentType:'text/javascript',body:"export const KK={url:'http://x',anon:'y'}"});
 if(u.includes('supabase-js'))return r.fulfill({contentType:'text/javascript',body:fake});
 if(u.endsWith('/api/token'))return r.fulfill({status:200,contentType:'application/json',body:'{"token":"kk_test123"}'});
 if(u.endsWith('/api/ingest')){await p.evaluate(()=>{const T=window.__T;T.sources.push({id:'s9',url:'https://www.instagram.com/reel/NEW/'});T.inbox_items.push({id:'i9',user_id:'u1',source_id:'s9',place_id:null,status:'processing',created_at:9})});return r.fulfill({status:202,contentType:'application/json',body:'{"status":"processing"}'})}
 if(/fonts\.(googleapis|gstatic)/.test(u))return r.fulfill({status:200,contentType:'text/css',body:''});
 return r.continue()});
await p.goto('http://t.local/');await p.waitForFunction('window.__T');
await p.evaluate(()=>{const T=window.__T;T.places.push({id:'p1',name_en:'Din Tai Fung',name_zh:'鼎泰豐',address:'台北市大安區信義路二段194號',lat:25.0336,lng:121.5296,category:'Food',cost_twd:null},{id:'p2',name_en:'Elephant Mountain',name_zh:'象山步道',address:'台北市信義區',lat:25.0275,lng:121.5707,category:'Hikes',cost_twd:0});
 T.sources.push({id:'s1',url:'https://www.instagram.com/reel/AAA/'},{id:'s2',url:'https://www.instagram.com/reel/BBB/'},{id:'s3',url:'https://www.instagram.com/reel/CCC/'});
 T.inbox_items.push({id:'i1',user_id:'u1',source_id:'s1',place_id:'p1',status:'ready',created_at:3},{id:'i2',user_id:'u1',source_id:'s2',place_id:'p2',status:'ready',created_at:2},{id:'i3',user_id:'u1',source_id:'s3',place_id:null,status:'no_place',created_at:1});
 T.places.push({id:'p4',name_en:'<img src=x onerror="window.__xss=1">',name_zh:'<img src=x onerror="window.__xss=2">',category:'<b>Food</b>',address:'',lat:null,lng:null,cost_twd:null});T.inbox_items.push({id:'i4',user_id:'u1',source_id:'s3',place_id:'p4',status:'ready',created_at:0});});
await p.waitForFunction('window.__hasrt()');await p.evaluate(()=>window.__rt());
await p.waitForTimeout(900);
const T=()=>p.evaluate(()=>JSON.parse(JSON.stringify(window.__T))),txt=s=>p.locator(s).innerText();
const chk=(n,c)=>{if(!c)fails.push(n)};const w=ms=>p.waitForTimeout(ms);
let t=await txt('#t-inbox');chk('place names are escaped (no XSS)',t.includes('<img src=x')&&!(await p.evaluate(()=>window.__xss)));chk('inbox shows DB places',t.includes('Din Tai Fung')&&t.includes('Elephant Mountain')&&t.includes('Price not listed')&&t.includes('Caption names no location'));
await p.click('[data-a=add][data-id="i1"]');await w(900);let d=await T();chk('add saves place + removes inbox row',d.saved_places.length==1&&d.saved_places[0].place_id=='p1'&&!d.inbox_items.some(r=>r.id=='i1'));
await p.click('.nav [data-v=map]');await w(900);chk('map pin from DB',(await p.locator('#t-map g.pin').count())==1&&(await txt('#t-map')).includes('鼎泰豐'));
await p.click('[data-a=plan]');await w(500);d=await T();chk('plan insert 09:30',d.plan_items.length==1&&d.plan_items[0].start_time=='09:30'&&/^\d{4}-\d\d-\d\d$/.test(d.plan_items[0].day));
await p.click('[data-a=vis]');await w(500);d=await T();chk('visited flag',d.saved_places[0].visited===true);
await p.click('.nav [data-v=plan]');await w(1200);chk('plan screen shows stop',(await txt('#t-plan')).includes('09:30'));
await p.click('[data-a=rm]');await w(600);d=await T();chk('remove deletes row',d.plan_items.length==0);
await p.click('#toast [data-a=undo]');await w(600);d=await T();chk('undo restores row',d.plan_items.length==1);
await p.click('.nav [data-v=budget]');await w(900);await p.fill('#amt','200');await p.click('[data-a=spend]');await w(500);d=await T();chk('expense insert',d.expenses.length==1&&d.expenses[0].amount==200);
await p.fill('#cap','25000');await p.press('#cap','Tab');await w(500);d=await T();chk('cap upsert',d.profiles.length==1&&d.profiles[0].monthly_cap==25000);
await p.click('.nav [data-v=inbox]');await w(900);
await p.fill('#url','not a link');await p.click('[data-a=find]');chk('bad link inline error',(await txt('#uerr')).includes('reel link'));
await p.fill('#url','https://www.instagram.com/reel/NEW/');await p.click('[data-a=find]');await w(800);chk('processing card shows after ingest',(await txt('#t-inbox')).toLowerCase().includes('reading reel'));
await p.evaluate(()=>{const T=window.__T;T.places.push({id:'p3',name_en:'Raohe Night Market',name_zh:'饒河街夜市',address:'台北市松山區',lat:25.0508,lng:121.5776,category:'Markets',cost_twd:250});const r=T.inbox_items.find(x=>x.id=='i9');r.status='ready';r.place_id='p3';window.__rt()});await w(900);
chk('realtime turns processing into a place',(await txt('#t-inbox')).includes('Raohe Night Market'));
await p.fill('#ty-'+(await p.locator('[data-a=type]').getAttribute('data-id')),'Ice Monster');await p.click('[data-a=type]');await w(700);d=await T();chk('typed place created+saved',d.places.some(x=>x.name_en=='Ice Monster'&&x.created_by=='u1')&&d.saved_places.length==2);
await p.click('[data-a=mktoken]');await w(500);chk('token shown',(await txt('#t-inbox')).includes('kk_test123'));
await p.click('.nav [data-v=stickers]');await w(1500);chk('sticker rendered',(await p.locator('.stk').count())==1);
await p.locator('.stk').focus();await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowDown');await w(1000);d=await T();chk('sticker position persisted',d.saved_places.find(x=>x.visited).stick_x!=null);
console.log('errors:',errs.length?errs.join(' | '):'none');console.log(fails.length?'FAILED: '+fails.join('; '):'all wiring checks passed (18 checks)');await b.close()})();
