const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const test = require('node:test');
const port = 31988;
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.js'], {cwd:__dirname,env:{...process.env,PORT:String(port),RENDER:'true',DEMO_PIN:'1234'}});
async function ready() { for(let i=0;i<80;i++){try{await fetch(base);return;}catch{await new Promise(r=>setTimeout(r,100));}}throw Error('Render-mode server did not start'); }
async function post(body){const r=await fetch(`${base}/api/action`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json()};}
async function getState(token){const r=await fetch(`${base}/api/state?token=${encodeURIComponent(token)}`);assert.equal(r.status,200);return r.json();}
function assertDemo(state){
  assert.equal(state.clock.minutes,780,'the hosted demo starts at 13:00');
  assert.ok(state.alimaShops.length>0,'Alima demo shops are ready without a browser seeding them');
  assert.ok(state.reps.filter(r=>r.active&&r.lat!=null&&r.lng!=null).length>=18,'on-shift reps have map positions');
  const offShift=state.reps.find(r=>!r.active);
  assert.ok(offShift,'the demo includes an off-shift rep');
  assert.equal(offShift.lat,null,'off-shift locations are not shared');
  assert.equal(offShift.lng,null,'off-shift locations are not shared');
}
test('Render demo starts and resets with Alima data and visible active reps',async()=>{
  await ready();
  const login=await post({type:'login',role:'operations',id:'manager',pin:'1234'});
  assert.equal(login.status,200);const token=login.body.token;
  assertDemo(await getState(token));
  assert.equal((await post({type:'clock',token,minutes:480})).status,200);
  assert.equal((await post({type:'reset',token})).status,200);
  assertDemo(await getState(token));
});
test.after(()=>server.kill());
