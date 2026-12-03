const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const script = fs.readFileSync('alima-dispatch.js', 'utf8');
async function setup(token) {
  const calls=[], handlers={};
  const c={
    sessionStorage:{getItem:()=>JSON.stringify(token?{token}:null)},
    document:{createElement:()=>({}),head:{append:()=>{}},addEventListener:(name,fn)=>{handlers[name]=fn}},
    fetch:async(_path,opts)=>{const request=JSON.parse(opts.body);calls.push(request);return {ok:true,json:async()=>request.type==='alima-reps'?{reps:[{id:'02',name:'Robert Ilunga',zone:'Limete'}]}:{ok:true}}},
    boOrderCard:()=>'<article><p>Existing order</p></article>', cust:()=>({commune:'Gombe',city:'Kinshasa'}),
    bl:()=> 'en', esc:s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x])),
    UI:{view:'bo',boUser:'staff'},DELIVERED:7,render:()=>{},console
  };
  vm.runInNewContext(script,c); await new Promise(resolve=>setImmediate(resolve));
  return {c,calls,handlers};
}
(async()=>{
  const {c,calls,handlers}=await setup('staff-token');
  const html=c.boOrderCard({id:'ALM-1',cust:'C1',status:'pending'},false);
  assert.match(html,/Existing order/);assert.match(html,/Robert Ilunga/);assert.match(html,/Confirm the order/);
  const locked=c.boOrderCard({id:'ALM-2',cust:'C1',status:'active',step:4,delivery:{status:'on_the_way',repId:'02'}},false);
  assert.match(locked,/already on the way/);assert.match(locked,/disabled/);
  const result={textContent:''},select={value:'02',blur(){}},panel={querySelector:s=>s==='[data-mx-rep]'?select:result};
  const button={dataset:{mxAssign:'ALM-1'},disabled:false,closest:()=>panel,blur(){}};
  await handlers.click({target:{closest:()=>button}});
  assert.ok(calls.some(x=>x.type==='alima-assign'&&x.token==='staff-token'&&x.orderId==='ALM-1'&&x.repId==='02'));
  assert.match(result.textContent,/Assignment saved/);
  const guest=await setup(null);assert.match(guest.c.boOrderCard({id:'ALM-3',status:'pending'},false),/sign in to Alima/);
  console.log('Alima back-office assignment smoke test passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
