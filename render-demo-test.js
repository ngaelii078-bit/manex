const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const test = require('node:test');
const port = 31988;
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.js'], {cwd:__dirname,env:{...process.env,PORT:String(port),RENDER:'true',DEMO_PIN:'1234'}});
async function ready() { for(let i=0;i<80;i++){try{await fetch(base);return;}catch{await new Promise(r=>setTimeout(r,100));}}throw Error('Render-mode server did not start'); }
async function post(body){const r=await fetch(`${base}/api/action`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json()};}
async function getState(token){const r=await fetch(`${base}/api/state?token=${encodeURIComponent(token)}`);assert.equal(r.status,200);return r.json();}
async function getAlima(){const r=await fetch(`${base}/api/alima`);assert.equal(r.status,200);return r.json();}
function assertDemo(state){
  assert.equal(state.clock.minutes,780,'the hosted demo starts at 13:00');
  assert.equal(state.alimaShops.length,5,'all Alima demo shops are ready without a browser seeding them');
  assert.ok(state.reps.filter(r=>r.active&&r.lat!=null&&r.lng!=null).length>=18,'on-shift reps have map positions');
  const offShift=state.reps.find(r=>!r.active);
  assert.ok(offShift,'the demo includes an off-shift rep');
  assert.equal(offShift.lat,null,'off-shift locations are not shared');
  assert.equal(offShift.lng,null,'off-shift locations are not shared');
}
function assertAlima(state){
  assert.equal(state.customers.length,5,'both migrated demo shops are included');
  assert.equal(state.orders.length,14,'all migrated and linked shop orders are included');
  assert.equal(state.products.length,20,'the full migrated catalogue is included');
  assert.equal(state.v9,true,'the same data upgrade used by the browser has run');
  assert.ok(state.customers.some(c=>c.id==='C04'));
  assert.ok(state.customers.some(c=>c.id==='C05'));
  assert.ok(state.products.every(p=>Number.isFinite(p.qty)),'stock quantities are initialized');
  assert.ok(state.cfg && state.parcelRates && state.offers,'prototype features retain their demo configuration');
}
test('Render demo starts and resets with Alima data and visible active reps',async()=>{
  await ready();
  const login=await post({type:'login',role:'operations',id:'manager',pin:'1234'});
  assert.equal(login.status,200);const token=login.body.token;
  assertDemo(await getState(token));
  const seeded=await getAlima();assertAlima(seeded.state);
  seeded.state.customers[0].shop='Updated demo shop';
  const saved=await fetch(`${base}/api/alima`,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({base:seeded.version,state:seeded.state})});
  assert.equal(saved.status,200);
  const afterSave=await getAlima();
  assert.equal(afterSave.state.customers[0].shop,'Updated demo shop','normal reads do not overwrite current data');
  assert.ok(afterSave.version>seeded.version,'changes advance the shared version');
  assert.equal((await post({type:'clock',token,minutes:480})).status,200);
  assert.equal((await post({type:'reset',token})).status,200);
  assertDemo(await getState(token));
  const reset=await getAlima();assertAlima(reset.state);
  assert.notEqual(reset.state.customers[0].shop,'Updated demo shop','reset restores the demo');
  assert.ok(reset.version>afterSave.version,'reset advances the shared version');
});
test.after(()=>server.kill());
