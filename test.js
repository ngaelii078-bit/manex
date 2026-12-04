const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const test = require('node:test');
const port = 31987;
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.js'], {cwd:__dirname,env:{...process.env,PORT:String(port),DEMO_PIN:'1234'}});
async function ready() { for(let i=0;i<50;i++){ try { await fetch(base);return; } catch { await new Promise(r=>setTimeout(r,100)); } } throw Error('Server did not start'); }
async function post(body) { const r=await fetch(`${base}/api/action`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json()}; }
async function get(path,token) { const r=await fetch(`${base}${path}${token?`?token=${token}`:''}`);return {status:r.status,body:await r.json()}; }
test('demo paths share state and enforce account boundaries', async () => {
  await ready();
  assert.equal((await get('/api/state')).status,401);
  assert.equal((await post({type:'login',role:'operations',id:'manager',pin:'bad'})).status,401);
  const manager=(await post({type:'login',role:'operations',id:'manager',pin:'1234'})).body.token;
  const rep=(await post({type:'login',role:'rep',id:'02',pin:'1234'})).body.token;
  const customer=(await post({type:'login',role:'client',id:'MNX-1042',pin:'1234'})).body.token;
  assert.ok(manager && rep && customer);
  assert.equal((await get('/api/state',customer)).status,403);
  const clientData=(await get('/api/portal',customer)).body;
  assert.ok(clientData.orders.some(x=>x.id==='MNX-2291'));
  assert.ok(clientData.orders.every(x=>x.clientId==='MNX-1042'));
  assert.equal((await get('/api/state',rep)).body.reps.length,1);
  assert.equal((await post({type:'clock',token:customer,minutes:780})).status,403);
  await post({type:'clock',token:manager,minutes:720});
  let all=(await get('/api/state',manager)).body;
  const joel=all.reps.find(x=>x.id==='01');
  assert.deepEqual([joel.delivered,joel.pickedUp,joel.remaining],[50,60,30]);
  await post({type:'clock',token:manager,minutes:780});
  all=(await get('/api/state',manager)).body;
  assert.equal(all.reps.find(x=>x.id==='02').delivered,15);
  assert.equal((await post({type:'ping',token:manager,repId:'02',text:'How are you?'})).status,200);
  assert.ok((await get('/api/state',rep)).body.messages.some(x=>x.text==='How are you?'));
  assert.equal((await post({type:'reply',token:rep,text:'Traffic'})).status,200);
  assert.ok((await get('/api/state',manager)).body.events.some(x=>x.text.includes('Traffic')));
  const stop=(await get('/api/state',rep)).body.reps[0].stops[0];
  assert.equal((await post({type:'check-in',token:rep,stopId:stop.id,lat:0,lng:0,delivered:1})).status,400);
  assert.equal((await post({type:'check-in',token:rep,stopId:stop.id,lat:stop.lat,lng:stop.lng,delivered:1})).status,200);
  const deal=all.deals.find(x=>x.stage==='Quote sent');
  assert.equal((await post({type:'pipeline',token:manager,dealId:deal.id,stage:'Won'})).status,200);
  assert.equal((await get('/api/state',manager)).body.deals.find(x=>x.id===deal.id).stage,'Won');
  assert.equal((await post({type:'reset',token:manager})).status,200);
  assert.equal((await get('/api/state',manager)).body.clock.minutes,475);
});
test('Alima portal data is shared, versioned and opened from Manex sessions', async () => {
  await ready();
  const put = body => fetch(`${base}/api/alima`,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  let j = await (await fetch(`${base}/api/alima`)).json();
  assert.ok(j.state && j.state.customers.length > 0 && j.state.products.length > 0, 'the demo is ready before a browser seeds it');
  const st = {customers:[{id:'C05',shop:'Alimentation Maman Nzuzi',users:[]}],orders:[{id:'ALM-1',status:'pending'}],payments:[{id:'P-1',status:'pending'}],staff:[],approvals:[]};
  let r = await put({base:j.version,state:st});
  assert.equal(r.status,200);
  const v1 = (await r.json()).version;
  r = await put({base:v1-1,state:{...st,orders:[]}});
  assert.equal(r.status,409,'a write based on an old version is refused');
  assert.equal((await r.json()).state.orders.length,1,'the refusal returns the newer state');
  assert.equal((await put({base:v1,state:{customers:'x'}})).status,400);
  assert.equal((await fetch(`${base}/api/alima?since=${v1}`)).status,204);
  const manager=(await post({type:'login',role:'operations',id:'manager',pin:'1234'})).body.token;
  assert.deepEqual((await get('/api/state',manager)).body.alima,{orders:1,payments:1,problems:0,approvals:0,todo:2,toAssign:0,onTheWay:0});
  assert.equal((await post({type:'alima-sso',token:manager})).body.staff.id,'MX1');
  const shop=(await post({type:'login',role:'shop',id:'AL-001',pin:'1234'})).body.token;
  assert.equal((await post({type:'alima-sso',token:shop})).body.customer,'C05');
  const rep=(await post({type:'login',role:'rep',id:'02',pin:'1234'})).body.token;
  assert.equal((await post({type:'alima-sso',token:rep})).status,403);
  assert.equal((await post({type:'alima-sso'})).status,401);
  await post({type:'reset',token:manager});
  j = await (await fetch(`${base}/api/alima`)).json();
  assert.ok(j.state && j.state.customers.length > 0 && j.state.products.length > 0,'reset restores Alima demo data');
  assert.ok(!j.state.orders.some(o=>o.id==='ALM-1' && o.status==='pending'),'reset removes the synthetic order');
  assert.ok(j.version>v1);
});
test('per-person logins, record management and hiding', async () => {
  await ready();
  const manager=(await post({type:'login',role:'operations',id:'manager',pin:'1234'})).body.token;
  const st=(await get('/api/state',manager)).body;
  assert.ok(st.accounts.length>20);
  assert.ok(st.accounts.every(a=>!('pin' in a)),'PIN hashes never leave the server');
  // A new customer with a login: the PIN works once, five wrong PINs lock it, a reset unlocks it.
  let r=await post({type:'client-save',token:manager,client:{name:'Quincaillerie Test',city:'Kinshasa',contact:'Ada',creditLimit:5000,language:'FR'},createLogin:true});
  assert.equal(r.status,200);
  const {pin,account}=r.body;
  assert.match(pin,/^\d{6}$/);
  assert.equal((await post({type:'login',role:'client',id:account.login,pin})).status,200);
  for(let i=0;i<5;i++)await post({type:'login',role:'client',id:account.login,pin:'000000'});
  assert.equal((await post({type:'login',role:'client',id:account.login,pin})).status,401,'locked after 5 wrong PINs');
  const pin2=(await post({type:'account-reset-pin',token:manager,accountId:account.id})).body.pin;
  assert.equal((await post({type:'login',role:'client',id:account.login,pin:pin2})).status,200);
  // Only the office can manage records.
  const rep=(await post({type:'login',role:'rep',id:'03',pin:'1234'})).body.token;
  assert.equal((await post({type:'truck-save',token:rep,truck:{}})).status,403);
  // A new truck, then hidden: it leaves the live list but is kept.
  r=await post({type:'truck-save',token:manager,truck:{transporter:'Kivu Transport',driver:'Ana Kalala',location:'Near Lusaka',status:'On time'}});
  const tid=r.body.id;
  assert.ok(r.body.state.trucks.some(t=>t.id===tid));
  r=await post({type:'record-hide',token:manager,kind:'truck',id:tid,hidden:true});
  assert.ok(!r.body.state.trucks.some(t=>t.id===tid));
  assert.ok(r.body.state.hidden.trucks.some(t=>t.id===tid));
  // Hiding a rep ends their session and blocks their login.
  await post({type:'record-hide',token:manager,kind:'rep',id:'03',hidden:true});
  assert.equal((await get('/api/state',rep)).status,401);
  assert.equal((await post({type:'login',role:'rep',id:'03',pin:'1234'})).status,401);
  // A new rep with a login; a disabled login cannot sign in.
  r=await post({type:'rep-save',token:manager,rep:{name:'Nouvelle Rep',zone:'Gombe',phone:'+243 810 000 000',planned:40},createLogin:true});
  assert.equal(r.status,200);
  assert.ok(r.body.state.reps.some(x=>x.id===r.body.id));
  await post({type:'account-active',token:manager,accountId:r.body.account.id,active:false});
  assert.equal((await post({type:'login',role:'rep',id:r.body.account.login,pin:r.body.pin})).status,401);
  // An Alima shop added from Manex gets a login, becomes a stop on its rep's route, and loses access when hidden.
  const live=await (await fetch(`${base}/api/alima`)).json();
  await fetch(`${base}/api/alima`,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({base:live.version,state:{customers:[],orders:[],payments:[],staff:[]}})});
  r=await post({type:'alima-shop-save',token:manager,shop:{shop:'Boutique Test',owner:'Ana',phone:'+243 899 000 111',city:'Kinshasa',commune:'Gombe',limit:800,lang:'fr',repId:'01',lat:'-4.31',lng:'15.30'},createLogin:true});
  assert.equal(r.status,200);
  assert.equal(r.body.account.login,'AL-002');
  assert.ok(r.body.state.reps.find(x=>x.id==='01').stops.some(x=>x.shopId===r.body.id));
  const shopToken=(await post({type:'login',role:'shop',id:'AL-002',pin:r.body.pin})).body.token;
  assert.equal((await post({type:'alima-sso',token:shopToken})).body.customer,r.body.id);
  await post({type:'alima-shop-hide',token:manager,id:r.body.id,hidden:true});
  assert.equal((await post({type:'login',role:'shop',id:'AL-002',pin:r.body.pin})).status,401);
  // Logins for everyone who is missing one, each with its own PIN.
  r=await post({type:'account-bulk',token:manager,roles:['client']});
  assert.ok(r.body.created.length>=20);
  assert.ok(r.body.created.every(x=>/^\d{6}$/.test(x.pin)));
  await post({type:'reset',token:manager});
});
test('a shop signs up, orders, is assigned a rep and gets its delivery', async () => {
  await ready();
  const put = async state => { const live=await (await fetch(`${base}/api/alima`)).json(); return fetch(`${base}/api/alima`,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({base:live.version,state})}); };
  await put({customers:[],orders:[],payments:[],staff:[]});
  const shop={email:'Ana@Boutique.test',password:'motdepasse1',phone:'+243 899 123 456',code:'123456',shop:'Boutique Ana',owner:'Ana Mbuyi',sells:['alimentation','boissons'],city:'Kinshasa',commune:'Gombe, av. Kasa-Vubu',landmark:'Near the pharmacy',lat:-4.31,lng:15.30,lang:'fr'};
  assert.equal((await post({type:'signup-check',email:'x',phone:'1'})).status,409);
  assert.equal((await post({type:'shop-signup',...shop,code:'000000'})).status,400,'wrong WhatsApp code');
  assert.equal((await post({type:'shop-signup',...shop,password:'short'})).status,400,'short password');
  let r=await post({type:'shop-signup',...shop});
  assert.equal(r.status,200);
  const custId=r.body.id;
  assert.equal(r.body.role,'shop');
  assert.equal((await post({type:'shop-signup',...shop})).status,409,'the same email cannot sign up twice');
  // Sign in again with the email and password; the new shop appears for the office.
  const shopToken=(await post({type:'login',role:'shop',id:'ana@boutique.test',pin:'motdepasse1'})).body.token;
  assert.ok(shopToken);
  assert.equal((await post({type:'alima-sso',token:shopToken})).body.customer,custId);
  const manager=(await post({type:'login',role:'operations',id:'manager',pin:'1234'})).body.token;
  await post({type:'clock',token:manager,minutes:780});
  let st=(await get('/api/state',manager)).body;
  assert.ok(st.alimaShops.some(c=>c.id===custId&&c.status==='new'&&c.sells.includes('boissons')));
  // The shop's order (placed in the Alima app) shows on the dispatch board and is assigned to rep 01.
  const live=(await (await fetch(`${base}/api/alima`)).json()).state;
  live.orders.push({id:'ALM-2000',cust:custId,date:new Date().toISOString().slice(0,10),lines:[{sku:'HUI-12',name:'Huile',qty:2,price:21.5}],status:'active',step:0,stepDates:[new Date().toISOString().slice(0,10)]});
  await put(live);
  st=(await get('/api/state',manager)).body;
  assert.equal(st.alima.toAssign,1);
  assert.ok(st.alimaOrders.some(o=>o.id==='ALM-2000'&&o.shop==='Boutique Ana'&&o.lat===-4.31));
  assert.deepEqual(st.alimaOrders.find(o=>o.id==='ALM-2000').lines,[{sku:'HUI-12',name:'Huile',qty:2,price:21.5}]);
  const rep=(await post({type:'login',role:'rep',id:'01',pin:'1234'})).body.token;
  assert.equal((await post({type:'alima-assign',token:rep,orderId:'ALM-2000',repId:'01'})).status,403,'reps cannot assign');
  assert.equal((await post({type:'alima-assign',token:manager,orderId:'ALM-2000',repId:'01'})).status,200);
  // The rep sees it, starts, and delivers it; the shop and the office see each step.
  assert.ok((await get('/api/state',rep)).body.deliveries.some(d=>d.id==='ALM-2000'&&d.status==='assigned'));
  assert.equal((await post({type:'delivery-done',token:rep,orderId:'ALM-2000',receivedBy:'Ana'})).status,409,'delivery must start first');
  const other=(await post({type:'login',role:'rep',id:'04',pin:'1234'})).body.token;
  assert.equal((await post({type:'delivery-start',token:other,orderId:'ALM-2000'})).status,404,'only the assigned rep');
  assert.equal((await post({type:'delivery-start',token:rep,orderId:'ALM-2000'})).status,200);
  assert.equal((await post({type:'delivery-start',token:rep,orderId:'ALM-2000'})).status,409,'starting twice cannot create duplicate updates');
  assert.equal((await post({type:'alima-assign',token:manager,orderId:'ALM-2000',repId:'04'})).status,409,'cannot reassign a delivery already on the way');
  assert.equal((await post({type:'delivery-done',token:rep,orderId:'ALM-2000'})).status,400,'recipient is required');
  assert.equal((await post({type:'delivery-done',token:rep,orderId:'ALM-2000',lat:-4.31,receivedBy:'Ana'})).status,400,'partial GPS coordinates are rejected');
  assert.equal((await get('/api/portal',shopToken)).body.deliveries[0].status,'on_the_way');
  r=await post({type:'delivery-done',token:rep,orderId:'ALM-2000',lat:-4.3101,lng:15.3001,receivedBy:'Ana'});
  assert.equal(r.status,200);
  const done=(await (await fetch(`${base}/api/alima`)).json()).state.orders.find(o=>o.id==='ALM-2000');
  assert.equal(done.step,7);
  assert.equal(done.delivery.status,'delivered');
  assert.ok(done.delivery.distanceM<75);
  assert.deepEqual((await (await fetch(`${base}/api/alima`)).json()).state.msgs.map(m=>m.key),['mx_wa_assigned','mx_wa_onway','mx_wa_delivered']);
  const more=(await (await fetch(`${base}/api/alima`)).json()).state;
  for(const id of ['ALM-2001','ALM-2002'])more.orders.push({id,cust:custId,date:new Date().toISOString().slice(0,10),lines:[{sku:'HUI-12',name:'Huile',qty:1,price:21.5}],status:'active',step:0,stepDates:[]});
  await put(more);
  for(const id of ['ALM-2001','ALM-2002']){
    assert.equal((await post({type:'alima-assign',token:manager,orderId:id,repId:'01'})).status,200);
    assert.equal((await post({type:'delivery-start',token:rep,orderId:id})).status,200);
  }
  assert.equal((await post({type:'clock-out',token:rep})).status,200);
  assert.equal((await post({type:'delivery-done',token:rep,orderId:'ALM-2001',receivedBy:'Ana',lat:-4.31,lng:15.3})).status,403,'GPS is not accepted after clocking out');
  assert.equal((await post({type:'delivery-done',token:rep,orderId:'ALM-2001',receivedBy:'Ana'})).status,200,'delivery can be recorded when GPS is unavailable');
  assert.equal((await post({type:'clock-in',token:rep})).status,200);
  assert.equal((await post({type:'delivery-done',token:rep,orderId:'ALM-2002',receivedBy:'Ana',lat:-4.4,lng:15.4})).status,200);
  const updated=(await (await fetch(`${base}/api/alima`)).json()).state.orders;
  assert.equal(updated.find(o=>o.id==='ALM-2001').delivery.distanceM,null,'missing GPS is not treated as verified');
  assert.ok(updated.find(o=>o.id==='ALM-2002').delivery.distanceM>75);
  assert.ok((await get('/api/state',manager)).body.events.some(x=>x.text.includes('ALM-2002')&&x.text.includes('m from the shop')),'distant delivery is flagged');
  await post({type:'reset',token:manager});
});
test('the catalogue is available before the first customer signup or staff visit', async () => {
  await ready();
  const shop={email:'first@boutique.test',password:'motdepasse1',phone:'+243 899 444 555',code:'123456',shop:'Premier Commerce',owner:'Marie',sells:['alimentation'],city:'Kinshasa',commune:'Gombe',lang:'fr'};
  assert.ok((await (await fetch(`${base}/api/alima`)).json()).state.products.length>0);
  assert.equal((await post({type:'signup-check',email:shop.email,phone:shop.phone})).status,200);
  const seeded=(await (await fetch(`${base}/api/alima`)).json()).state;
  assert.ok(seeded.products.some(x=>x.sku==='HUI-12'&&x.price===21.5));
  assert.ok(seeded.customers.some(x=>x.id==='C05'));
  assert.equal((await post({type:'signup-check',email:'marie@tshibangu.test',phone:'+243 899 444 556'})).status,409,'existing prototype customer email is reserved');
  const created=await post({type:'shop-signup',...shop});assert.equal(created.status,200);
  assert.ok((await (await fetch(`${base}/api/alima`)).json()).state.customers.some(x=>x.id===created.body.id));
});
test.after(()=>server.kill());
