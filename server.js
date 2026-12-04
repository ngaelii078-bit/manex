// Local, fictional-data demonstration server. No external services or dependencies.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');
const {seed,makeTime} = require('./seed');

// The hosted demo opens during the workday so the field map is populated.
// Local walkthroughs retain their original 07:55 starting time.
function seedDemo() {
  const demo=seed();
  if(process.env.RENDER==='true') demo.clock.minutes=780;
  return demo;
}
let data = seedDemo();
// Alima portal state (alima.html), seeded on startup and when the demo is reset.
// Each write must name the version it was based on, so a stale tab cannot overwrite newer changes.
let alima = {version:0,state:null};
const ALIMA_MAX = 2*1024*1024;
function alimaSummary(){
  const st=alima.state;if(!st)return {orders:0,payments:0,problems:0,approvals:0,todo:0,toAssign:0,onTheWay:0};
  const orders=(st.orders||[]).filter(o=>o.status==='pending').length,payments=(st.payments||[]).filter(p=>p.status==='pending').length;
  const problems=(st.orders||[]).filter(o=>o.problem&&o.problem.status==='open').length,approvals=(st.approvals||[]).filter(x=>x.status==='pending').length;
  const open=(st.orders||[]).filter(o=>o.status==='active'&&!(o.step>=7));
  const toAssign=open.filter(o=>!(o.delivery&&o.delivery.repId)).length,onTheWay=open.filter(o=>o.delivery&&o.delivery.status==='on_the_way').length;
  return {orders,payments,problems,approvals,todo:orders+payments+problems+approvals,toAssign,onTheWay};
}
const sessions = new Map();
let tickAt = Date.now();
const port = Number(process.env.PORT || 3000);
const host = process.env.RENDER === 'true' ? '0.0.0.0' : '127.0.0.1';
const password = process.env.DEMO_PIN || '1234';
const base = __dirname;

/* ---------- per-person logins ---------- */
// Each person has their own login ID and PIN. PINs are stored only as salted scrypt hashes.
// Demo accounts start with the demo PIN (DEMO_PIN, default 1234); logins created in the app get a
// random 6-digit PIN that is shown once to the manager. Five wrong PINs lock a login until it is reset.
const MAX_FAILS = 5;
const ROLE_NAMES = {operations:'Manex office',alima:'Alima back office',rep:'Alima rep',client:'Manex customer',shop:'Alima shop'};
const ALIMA_ROLES = ['admin','sales','finance','warehouse'];
const hashPin = (pin,salt=crypto.randomBytes(16).toString('hex')) => ({salt,hash:crypto.scryptSync(String(pin),salt,32).toString('hex')});
function pinOk(a,pin){
  if(!a.pin||!['string','number'].includes(typeof pin))return false;
  const got=crypto.scryptSync(String(pin),a.pin.salt,32),want=Buffer.from(a.pin.hash,'hex');
  return got.length===want.length&&crypto.timingSafeEqual(got,want);
}
const newPin = () => String(crypto.randomInt(0,1000000)).padStart(6,'0');
function seedAccounts(d){
  const demo=hashPin(password),at=new Date().toISOString();
  const acc=(id,login,role,name,ref,extra={})=>({id,login,role,name,ref,active:true,fails:0,pin:demo,created:at,createdBy:'Demo setup',lastLogin:null,logins:0,...extra});
  return [
    acc('U-manager','manager','operations','Operations manager','U-manager',{alimaStaff:'MX1'}),
    acc('U-grace','grace','alima','Grace Ilunga','U2',{alimaRole:'sales'}),
    acc('U-david','david','alima','David Kabeya','U3',{alimaRole:'finance'}),
    ...d.reps.map(r=>acc(`U-rep-${r.id}`,r.id,'rep',r.name,r.id)),
    acc('U-MNX-1042','MNX-1042','client',d.clients[0].name,d.clients[0].id),
    acc('U-AL-001','AL-001','shop','Alimentation Maman Nzuzi','C05',{repId:'01',demoEta:true})
  ];
}
data.accounts = seedAccounts(data);
const publicAccount = a => ({id:a.id,login:a.login,role:a.role,name:a.name,ref:a.ref,alimaRole:a.alimaRole||null,repId:a.repId||null,active:a.active,locked:a.fails>=MAX_FAILS,created:a.created,createdBy:a.createdBy,lastLogin:a.lastLogin,logins:a.logins});
const accountOf = s => s&&s.accountId ? data.accounts.find(a=>a.id===s.accountId) : null;
const actorName = s => (accountOf(s)||{}).name || ROLE_NAMES[s.role] || s.role;
const alimaCustomer = id => alima.state ? (alima.state.customers||[]).find(c=>c.id===id) : null;
// Why a login cannot be used right now (its person or shop is hidden or missing); '' when it can.
function linkProblem(a){
  if(a.role==='rep'){const r=data.reps.find(x=>x.id===a.ref);if(!r||r.hidden)return 'This rep is not active. Ask your manager.';}
  if(a.role==='client'){const c=data.clients.find(x=>x.id===a.ref);if(!c||c.hidden)return 'This customer account is not active. Ask Manex.';}
  if(a.role==='shop'&&alima.state){const c=alimaCustomer(a.ref);if(!c||c.active===false)return 'This shop is not active. Ask Alima.';}
  return '';
}
function defaultLogin(role,name,ref){
  const taken=l=>data.accounts.some(a=>a.login.toLowerCase()===l.toLowerCase());
  if((role==='rep'||role==='client')&&!taken(ref))return ref;
  if(role==='shop'){let n=1;while(taken(`AL-${String(n).padStart(3,'0')}`))n++;return `AL-${String(n).padStart(3,'0')}`;}
  const base=(String(name).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').match(/[a-z0-9]+/)||['user'])[0];
  let l=base,n=2;while(taken(l))l=base+n++;return l;
}
function createAccount(role,login,name,ref,extra,who){
  const id='U-'+crypto.randomUUID().slice(0,8),pin=newPin();
  if(role==='operations'){ref=id;extra={alimaStaff:'MX-'+login.toLowerCase(),...extra};}
  if(role==='alima')ref='MX-'+login.toLowerCase();
  const a={id,login,role,name,ref,active:true,fails:0,pin:hashPin(pin),created:new Date().toISOString(),createdBy:who,lastLogin:null,logins:0,...extra};
  data.accounts.push(a);audit(`Login ${login} created for ${name} (${ROLE_NAMES[role]}) by ${who}`);
  return {account:a,pin};
}

/* ---------- route, validation and Alima helpers ---------- */
const ROUTE_POINTS = [['Johannesburg warehouse',-26.2041,28.0473],['Beitbridge border',-22.2167,30],['Near Harare',-17.8292,31.0522],['Chirundu',-16.032,28.852],['Near Lusaka',-15.3875,28.3228],['Near Kitwe',-12.8024,28.2132],['Kasumbalesa border',-12.25,27.79],['Lubumbashi',-11.6644,27.4794],['Kolwezi',-10.7167,25.4667]];
const MILESTONES = ['Johannesburg warehouse','Beitbridge','Harare','Chirundu','Lusaka','Kitwe','Kasumbalesa','Lubumbashi','Kolwezi'];
const TRUCK_STATUSES = ['Loading','On time','Clearing','Delayed','Offloading','Local delivery'];
const txt = (v,max=80) => String(v??'').replace(/\s+/g,' ').trim().slice(0,max);
const num = (v,min,max) => { if(v===''||v===null||v===undefined)return null; const n=Number(v); return Number.isFinite(n)&&n>=min&&n<=max?n:null; };
const nextId = (list,prefix,pad,start) => prefix+String(Math.max(start-1,...list.map(x=>Number(String(x.id).replace(/\D/g,''))||0))+1).padStart(pad,'0');
function alimaLog(key,vars,who){
  alima.state.log=alima.state.log||[];
  alima.state.log.push({at:new Date().toISOString(),who:who+' · Manex',key,vars});
  alima={version:alima.version+1,state:alima.state};
}
/* ---------- Alima self sign-up, dispatch and deliveries ---------- */
const SIGNUP_CODE = '123456';   // WhatsApp verification is simulated in the demo
const SELLS = ['alimentation','boissons','hygiene','menage','pharmacie','resto','quincaillerie','autre'];
const today = () => new Date().toISOString().slice(0,10);
// The Alima prototype owns its catalogue and demo seed. Initialise from that same
// source when the first visitor signs up, without requiring a staff member to open it.
function ensureAlima() {
  if (alima.state) return;
  const html=fs.readFileSync(path.join(base,'alima.html'),'utf8');
  const start=html.indexOf('const DAY = 864e5;'), end=html.indexOf('const STORE = "alima-portal-v1";',start);
  const authStart=html.indexOf('function pwHash(email, pw)'), authEnd=html.indexOf('const maskEmail =',authStart);
  const migrateStart=html.indexOf('function migrate(){'), migrateEnd=html.indexOf('\nmigrate();',migrateStart);
  const upgradeStart=html.indexOf('function migrate9(){'), upgradeEnd=html.indexOf('/* ---------- business rules ---------- */',upgradeStart);
  if(start<0||end<0||authStart<0||authEnd<0||migrateStart<0||migrateEnd<0||upgradeStart<0||upgradeEnd<0)throw new Error('Alima demo seed is unavailable');
  // Run the same data migrations the prototype uses in the browser. Otherwise
  // a server-seeded state skips its migrated shops, orders, products and config.
  const helpers=`
    const S = seed();
    const cust = id => S.customers.find(c => c.id === id);
    const prod = sku => S.products.find(p => p.sku === sku);
    const addDays = (iso, n) => new Date(new Date(iso + 'T12:00:00').getTime() + n * DAY).toISOString().slice(0,10);
    function nowIso(){ return new Date().toISOString(); }
    function refreshStock(){ S.products.forEach(p => { p.stock = p.qty<=0 ? 'out' : p.qty<=30 ? 'low' : 'in'; }); }
  `;
  const source=html.slice(authStart,authEnd)+'\n'+html.slice(start,end)+'\n'+helpers+'\n'+html.slice(migrateStart,migrateEnd)+'\n'+html.slice(upgradeStart,upgradeEnd)+'\nmigrate(); migrate9(); S';
  const st=JSON.parse(JSON.stringify(vm.runInNewContext(source,{}, {timeout:1000})));
  // The bridge normally adds the Manex demo shop on its first visit. Do it here
  // too, so the built-in shop login works before anyone opens the portal.
  if(!st.customers.some(c=>c.id==='C05')) {
    const date=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10);
    const line=(sku,qty)=>{const p=st.products.find(x=>x.sku===sku);return {sku,name:p.name,qty,price:p.price};};
    st.customers.push({id:'C05',shop:'Alimentation Maman Nzuzi',owner:'Nzuzi Makiese',city:'Kinshasa',commune:'Gombe, av. du Commerce',phone:'850000501',limit:1500,lang:'fr',channel:'wa',country:'CD',bonus:0,users:[{name:'Nzuzi Makiese',phone:'850000501',role:'owner'}]});
    st.orders.push({id:'ALM-'+st.nextOrder++,cust:'C05',date:date(-34),lines:[line('HUI-12',4),line('SUC-10',6),line('SOD-24',10),line('SAV-72',2)],status:'active',step:7,stepDates:Array.from({length:8},(_,i)=>date(-33+i*2)),received:true,note:'',eta:date(-18)},
      {id:'ALM-'+st.nextOrder++,cust:'C05',date:date(-8),lines:[line('RIZ-25',5),line('TOM-48',4),line('EAU-12',15),line('LES-20',3)],status:'active',step:3,stepDates:Array.from({length:4},(_,i)=>date(-7+i*2)),received:false,note:'',eta:date(6)});
    st.payments.push({id:'P-'+st.nextPay++,cust:'C05',date:date(-20),method:'m_mpesa',amount:300,ref:'QHN4K8PL2',status:'ok',shot:true,verified:{by:'Finance',ref:'QHN4K8PL2'}});
  }
  if(!st.staff.some(s=>s.id==='MX1'))st.staff.push({id:'MX1',name:'Opérations Manex',email:'operations@manex.test',role:'admin',pw:null,active:true,last:null,fails:0,sso:true});
  alima={version:alima.version+1,state:st};
}
// The office, customer and rep views must all see the demo immediately, even
// before a browser has opened Alima. Never replace an existing running state.
ensureAlima();
const ROUTE_STEPS = {Kinshasa:['Confirmed','Packed at the warehouse','Truck departed','Matadi port','Customs','At the Kinshasa warehouse','Out for delivery','Delivered'],Lubumbashi:['Confirmed','Packed at the warehouse','Truck departed','Kasumbalesa border','Customs','At the Lubumbashi warehouse','Out for delivery','Delivered']};
const validEmail = e => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e);
const cleanPhone = v => String(v||'').replace(/\D/g,'').replace(/^243/,'').replace(/^0/,'');
const isDelivered = o => o.status==='active'&&o.step>=7;
const orderCases = o => (o.lines||[]).reduce((n,l)=>n+Number(l.qty||0),0);
const orderValue = o => Math.round(((o.lines||[]).reduce((n,l)=>n+Number(l.qty||0)*Number(l.price||0),0)-(o.discount?Number(o.discount.amount||0):0))*100)/100;
function signupProblem(email,phone){
  if(email.length>254||!validEmail(email))return 'Enter a valid email address.';
  if(data.accounts.some(a=>a.email===email)||(alima.state&&(alima.state.customers||[]).some(c=>String(c.email||'').toLowerCase()===email||(c.users||[]).some(u=>String(u.email||'').toLowerCase()===email))))return 'An account already uses this email. Sign in instead.';
  if(!/^\d{9}$/.test(phone))return 'Enter your WhatsApp number: 9 digits after +243.';
  if(alima.state&&(alima.state.customers||[]).some(c=>cleanPhone(c.phone)===phone||(c.users||[]).some(u=>cleanPhone(u.phone)===phone)))return 'This WhatsApp number already has a shop account. Sign in instead.';
  return '';
}
function alimaMsg(cust,key,vars){alima.state.msgs=alima.state.msgs||[];alima.state.msgs.push({cust,date:today(),key,vars,ch:'wa'});}
// Minutes until the rep reaches the shop, from the rep's live position and the shop's GPS (about 15 km/h in town).
function etaMinutes(rep,c){if(!rep||!rep.active||rep.lat==null||c.lat==null||c.lng==null)return null;return Math.max(3,Math.round(distance(rep.lat,rep.lng,c.lat,c.lng)/1000/15*60)+3);}
function shopInfo(c,o){return {name:c.shop||o.cust,owner:c.owner||'',phone:c.phone||'',city:c.city||'',commune:c.commune||'',landmark:c.landmark||'',lat:c.lat??null,lng:c.lng??null};}
// Open and recent Alima orders for the dispatch board.
function alimaOrders(reps){
  if(!alima.state)return null;
  const cs=alima.state.customers||[],recent=new Date(Date.now()-3*864e5).toISOString().slice(0,10);
  return (alima.state.orders||[]).filter(o=>o.status==='pending'||(o.status==='active'&&(!isDelivered(o)||String((o.delivery&&o.delivery.deliveredAt)||(o.stepDates||[])[7]||'').slice(0,10)>=recent)))
    .map(o=>{const c=cs.find(x=>x.id===o.cust)||{},d=o.delivery||null,r=d&&reps.find(x=>x.id===d.repId);
      return {id:o.id,cust:o.cust,...shopInfo(c,o),shop:c.shop||o.cust,newShop:c.status==='new',status:o.status,step:o.step,
        stepLabel:o.status==='pending'?'Waiting for confirmation':(ROUTE_STEPS[c.city]||ROUTE_STEPS.Kinshasa)[Math.max(0,Math.min(7,o.step))],
        date:o.date,cases:orderCases(o),total:orderValue(o),lines:(o.lines||[]).map(l=>({sku:l.sku,name:l.name,qty:l.qty,price:l.price})),note:o.note||'',delivered:isDelivered(o),
        delivery:d?{...d,status:isDelivered(o)?'delivered':d.status,etaMin:d.status==='on_the_way'?etaMinutes(r,c):null}:null};})
    .sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.id).localeCompare(String(a.id)));
}
// What one rep has to deliver (open, plus what they delivered today).
function repDeliveries(repId){
  if(!alima.state)return [];
  const cs=alima.state.customers||[],t=today();
  return (alima.state.orders||[]).filter(o=>o.delivery&&o.delivery.repId===repId&&o.status!=='cancelled'&&(!isDelivered(o)||String(o.delivery.deliveredAt||'').slice(0,10)===t))
    .map(o=>{const c=cs.find(x=>x.id===o.cust)||{};return {id:o.id,status:isDelivered(o)?'delivered':o.delivery.status,confirmed:o.status==='active',shop:shopInfo(c,o),items:(o.lines||[]).map(l=>`${l.qty} × ${l.name}`),cases:orderCases(o),total:orderValue(o),note:o.note||'',deliveredAt:o.delivery.deliveredAt||null,distanceM:o.delivery.distanceM??null};});
}
function alimaShops(){
  if(!alima.state)return null;
  return (alima.state.customers||[]).map(c=>({id:c.id,shop:c.shop,owner:c.owner,city:c.city,commune:c.commune,phone:c.phone,limit:c.limit,lang:c.lang,active:c.active!==false,repId:c.repId||null,lat:c.lat??null,lng:c.lng??null,status:c.status||'',sells:c.sells||[],landmark:c.landmark||'',email:c.email||''}));
}
// Alima revenue, using the portal's own rules: an order is invoiced when its truck departs (step 2),
// a parcel is charged when it is received and weighed (step 1), and cash counts once a payment is approved.
function alimaRevenue(){
  const st=alima.state;if(!st)return null;
  const total=o=>(o.lines||[]).reduce((n,l)=>n+Number(l.qty||0)*Number(l.price||0),0)-(o.discount?Number(o.discount.amount||0):0);
  const months={},shops={},month=d=>String(d||'').slice(0,7);
  const add=(m,k,v)=>{(months[m]=months[m]||{orders:0,parcels:0,collected:0})[k]+=v;};
  const shop=id=>shops[id]=shops[id]||{orders:0,parcels:0,onAccount:0,collected:0};
  for(const o of st.orders||[])if(o.status==='active'&&o.step>=2&&o.stepDates&&o.stepDates[2]){const v=total(o);add(month(o.stepDates[2]),'orders',v);shop(o.cust).orders+=v;shop(o.cust).onAccount+=v;}
  for(const p of st.parcels||[])if(p.status==='active'&&p.step>=1&&p.stepDates&&p.stepDates[1]){const v=Number(p.price||0);add(month(p.stepDates[1]),'parcels',v);shop(p.cust).parcels+=v;if(p.pay==='account')shop(p.cust).onAccount+=v;}
  for(const p of st.payments||[])if(p.status==='ok'){add(month(p.date),'collected',Number(p.amount||0));shop(p.cust).collected+=Number(p.amount||0);}
  const pipeline=(st.orders||[]).filter(o=>o.status==='pending'||(o.status==='active'&&o.step<2)).reduce((n,o)=>n+total(o),0);
  const name=id=>((st.customers||[]).find(c=>c.id===id)||{}).shop||id;
  return {months,pipeline,shops:Object.entries(shops).map(([id,v])=>({id,name:name(id),...v,outstanding:Math.max(0,v.onAccount-v.collected)}))};
}
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon'};
function send(res,code,body) { res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(body)); }
function issue(role,id,account) {const token=crypto.randomBytes(32).toString('hex'); sessions.set(token,{role,id,accountId:account?account.id:null}); return {token,role,id,name:account?account.name:''};}
function audit(text) {data.audit.unshift({id:crypto.randomUUID(),time:makeTime(Math.floor(data.clock.minutes)),text});}
function tick() {
  const now=Date.now();
  if(data.clock.playing) data.clock.minutes=Math.min(1439,data.clock.minutes+(now-tickAt)/60000*data.clock.speed);
  tickAt=now;
}
function minutes(t) {if(!t)return Infinity; const [h,m]=t.split(':').map(Number);return h*60+m;}
function snapshot() {
  tick(); const time=data.clock.minutes;
  const reps=data.reps.filter(r=>!r.hidden).map(r=>{
    const active=!!r.clockIn&&time>=minutes(r.clockIn)&&!r.clockedOut;
    let delivered=0,pickedUp=0,status='Not clocked in';
    if(active){
      const ratio=Math.min(1,Math.max(0,(time-480)/300));
      delivered=Math.round(r.at13*ratio); pickedUp=Math.round(delivered*1.1);
      if(r.id==='01' && time>=720 && time<780){delivered=50;pickedUp=60;}
      if(r.id==='02' && time>=780) delivered=15;
      status='On track';
      if(r.id==='02'&&time>=780)status='Outside zone';
      else if(r.id==='06'&&time>=760)status='Stopped too long';
      else if(r.id==='08'&&time>=702)status='Signal lost';
      else if(['13','16'].includes(r.id)&&time>=720)status='Behind pace';
      else if(minutes(r.clockIn)>490)status='Late';
    }
    if(r.clockedOut)status='Clocked out';
    delivered=Math.min(r.planned,delivered+(r.extraDelivered||0)); pickedUp+=r.extraPickedUp||0;
    return {...r,lat:active?r.lat:null,lng:active?r.lng:null,delivered,pickedUp,remaining:Math.max(0,r.planned-delivered),status,active};
  });
  const generated=[];
  for(const r of data.reps)if(!r.hidden&&r.clockIn&&time>=minutes(r.clockIn))generated.push({id:`clock-${r.id}`,time:r.clockIn,text:`Rep ${r.id} ${r.name} clocked in${minutes(r.clockIn)>490?`, ${minutes(r.clockIn)-480} min late`:''}`});
  if(time>=490)generated.push({id:'truck-04',time:'08:10',text:'T-04 arrived at Kasumbalesa border'});
  const events=[...data.events,...generated].sort((a,b)=>b.time.localeCompare(a.time));
  const hidden={trucks:data.trucks.filter(t=>t.hidden),clients:data.clients.filter(c=>c.hidden),reps:data.reps.filter(r=>r.hidden).map(({id,name,zone,phone,planned})=>({id,name,zone,phone,planned}))};
  return {...data,accounts:data.accounts.map(publicAccount),trucks:data.trucks.filter(t=>!t.hidden),clients:data.clients.filter(c=>!c.hidden),hidden,clock:{...data.clock,minutes:Math.floor(time)},reps,events,alima:alimaSummary(),alimaShops:alimaShops(),alimaRevenue:alimaRevenue(),alimaOrders:alimaOrders(reps)};
}
function repState(s) {const all=snapshot();return {clock:all.clock,deliveries:repDeliveries(s.id),reps:all.reps.filter(r=>r.id===s.id),messages:all.messages.filter(m=>m.repId===s.id),events:all.events.filter(e=>e.repId===s.id||e.id===`clock-${s.id}`)};}
function portalState(s) {const all=snapshot();if(s.role==='shop'){
    const a=accountOf(s),c=alimaCustomer(s.id),r=all.reps.find(x=>x.id===(a&&a.repId));
    const shop={id:a?a.login:s.id,name:c?c.shop:(a?a.name:'Alima shop'),rep:null,stopsAway:null,eta:null};
    if(r){const left=(r.stops||[]).filter(x=>x.status!=='Visited').length,n=a&&a.demoEta?3:Math.max(1,Math.min(left||3,5));Object.assign(shop,{rep:r.name,stopsAway:n,eta:a&&a.demoEta?'14:20':makeTime(Math.min(1439,all.clock.minutes+n*25))});}
    const deliveries=alima.state?(alima.state.orders||[]).filter(o=>o.cust===s.id&&o.delivery).map(o=>{const d=o.delivery,dr=all.reps.find(x=>x.id===d.repId);return {id:o.id,rep:d.rep,status:isDelivered(o)?'delivered':d.status,assignedAt:d.assignedAt||null,startedAt:d.startedAt||null,deliveredAt:d.deliveredAt||null,etaMin:d.status==='on_the_way'&&c?etaMinutes(dr,c):null};}):[];
    return {clock:all.clock,shop,deliveries,reps:r?[{id:r.id,name:r.name,lat:r.lat,lng:r.lng,status:r.status}]:[],clients:[],orders:[],trucks:[]};
  }const client=all.clients.find(c=>c.id===s.id);const orders=all.orders.filter(o=>o.clientId===s.id);const ids=new Set(orders.map(o=>o.truckId));const trucks=all.trucks.filter(t=>ids.has(t.id)).map(({order,driver,...t})=>t);return {clock:all.clock,client,clients:client?[client]:[],orders,trucks};}
function session(req,url,body) {
  const s=sessions.get((body&&body.token)||url.searchParams.get('token')||(req.headers.authorization||'').replace(/^Bearer /i,''));
  if(!s)return null;
  if(s.accountId){const a=accountOf(s);if(!a||!a.active||linkProblem(a))return null;}
  return s;
}
function event(text,repId) {data.events.unshift({id:crypto.randomUUID(),time:makeTime(Math.floor(data.clock.minutes)),text,repId});}
function distance(a,b,c,d){const rad=x=>x*Math.PI/180;const p=rad(c-a),q=rad(d-b);const h=Math.sin(p/2)**2+Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(q/2)**2;return 12742000*Math.asin(Math.sqrt(h));}
/* ---------- manager actions: records and logins ---------- */
const MANAGE = ['account-create','account-bulk','account-reset-pin','account-active','truck-save','client-save','rep-save','record-hide','alima-shop-save','alima-shop-hide'];
function manage(s,b,res){
  const who=actorName(s);
  const bad=msg=>send(res,400,{error:msg});
  const done=(extra={})=>send(res,200,{ok:true,...extra,state:snapshot()});
  const alimaLoading=()=>send(res,409,{error:'The Alima portal is still loading. Try again in a moment.'});
  switch(b.type){
    case 'truck-save': {
      const f=b.truck||{},loc=ROUTE_POINTS.findIndex(p=>p[0]===f.location);
      const transporter=txt(f.transporter,60),driver=txt(f.driver,60),order=txt(f.order,20);
      if(transporter.length<2||driver.length<2)return bad('Enter the transporter and the driver.');
      if(loc<0)return bad('Choose where the truck is on the route.');
      if(order&&!data.orders.some(o=>o.id===order))return bad(`Order ${order} does not exist.`);
      let t=f.id?data.trucks.find(x=>x.id===f.id):null;if(f.id&&!t)return send(res,404,{error:'Truck not found'});
      const isNew=!t;if(isNew){t={id:nextId(data.trucks,'T-',2,1)};data.trucks.push(t);}
      const [location,lat,lng]=ROUTE_POINTS[loc];
      Object.assign(t,{transporter,driver,load:txt(f.load,80)||'Mixed building supplies',location,lat,lng,status:TRUCK_STATUSES.includes(f.status)?f.status:'On time',order:order||null,eta:txt(f.eta,20)||'On schedule',
        milestones:MILESTONES.map((name,j)=>({name,status:j<loc?'Passed':j===loc?'In progress':'Upcoming',time:j===loc?makeTime(Math.floor(data.clock.minutes)):null}))});
      audit(`Truck ${t.id} ${isNew?'added':'updated'} by ${who}`);
      return done({id:t.id});
    }
    case 'client-save': {
      const f=b.client||{},name=txt(f.name,80),city=txt(f.city,40),contact=txt(f.contact,60),limit=num(f.creditLimit,0,1e7);
      if(name.length<2)return bad('Enter the customer name.');
      if(!city)return bad('Enter the city.');
      if(limit===null)return bad('Enter a credit limit of 0 or more.');
      let c=f.id?data.clients.find(x=>x.id===f.id):null;if(f.id&&!c)return send(res,404,{error:'Customer not found'});
      const isNew=!c;if(isNew){c={id:nextId(data.clients,'MNX-',4,1042),balance:0,openOrders:0,lastLogin:null,whatsapp:true};c.portalCode=c.id;data.clients.push(c);}
      Object.assign(c,{name,city,contact,creditLimit:limit,language:['FR','EN'].includes(f.language)?f.language:'FR',status:['Active','At risk','Quiet for 90 days'].includes(f.status)?f.status:'Active'});
      const acc=data.accounts.find(a=>a.role==='client'&&a.ref===c.id);if(acc)acc.name=name;
      audit(`Customer ${c.id} ${name} ${isNew?'added':'updated'} by ${who}`);
      if(isNew&&b.createLogin){const {account,pin}=createAccount('client',defaultLogin('client',name,c.id),name,c.id,{},who);return done({id:c.id,account:publicAccount(account),pin});}
      return done({id:c.id});
    }
    case 'rep-save': {
      const f=b.rep||{},name=txt(f.name,60),zone=txt(f.zone,40),phone=txt(f.phone,24),planned=num(f.planned,1,300);
      if(name.length<2)return bad('Enter the rep’s name.');
      if(!zone)return bad('Enter the zone (commune) the rep covers.');
      if(planned===null||!Number.isInteger(planned))return bad('Planned deliveries must be a whole number from 1 to 300.');
      let r=f.id?data.reps.find(x=>x.id===f.id):null;if(f.id&&!r)return send(res,404,{error:'Rep not found'});
      const isNew=!r;
      if(isNew){
        const same=data.reps.find(x=>x.zone.toLowerCase()===zone.toLowerCase());
        r={id:nextId(data.reps,'',2,1),clockIn:null,at13:0,delivered:0,pickedUp:0,status:'Not clocked in',lat:same?same.lat:-4.325,lng:same?same.lng:15.322,stops:[]};
        data.reps.push(r);
      }
      Object.assign(r,{name,zone,phone,planned,remaining:planned,week:['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((day,j)=>({day,zone,stops:Math.max(10,Math.round(planned/5)+(j%3))}))});
      const acc=data.accounts.find(a=>a.role==='rep'&&a.ref===r.id);if(acc)acc.name=name;
      audit(`Rep ${r.id} ${name} ${isNew?'added':'updated'} by ${who}`);
      if(isNew&&b.createLogin){const {account,pin}=createAccount('rep',defaultLogin('rep',name,r.id),name,r.id,{},who);return done({id:r.id,account:publicAccount(account),pin});}
      return done({id:r.id});
    }
    case 'record-hide': {
      const list={truck:data.trucks,client:data.clients,rep:data.reps}[b.kind];if(!list)return bad('Unknown record type.');
      const r=list.find(x=>x.id===b.id);if(!r)return send(res,404,{error:'Not found'});
      r.hidden=!!b.hidden;audit(`${b.kind} ${r.name||r.id} ${r.hidden?'hidden':'shown again'} by ${who}`);
      return done();
    }
    case 'alima-shop-save': {
      if(!alima.state)return alimaLoading();
      const f=b.shop||{},cs=alima.state.customers;
      const shop=txt(f.shop,60),owner=txt(f.owner,60),commune=txt(f.commune,80),city=['Kinshasa','Lubumbashi'].includes(f.city)?f.city:null;
      const phone=String(f.phone||'').replace(/\D/g,'').replace(/^243/,'').replace(/^0/,'');
      if(shop.length<2||owner.length<2)return bad('Enter the shop name and the owner’s name.');
      if(!city)return bad('Choose Kinshasa or Lubumbashi.');
      if(!/^\d{9}$/.test(phone))return bad('Enter the owner’s WhatsApp number: 9 digits after +243.');
      let c=f.id?cs.find(x=>x.id===f.id):null;if(f.id&&!c)return send(res,404,{error:'Shop not found'});
      if(cs.some(x=>x!==c&&(x.users||[]).some(u=>u.phone===phone)))return send(res,409,{error:'Another shop already uses this WhatsApp number.'});
      const repId=f.repId&&data.reps.some(r=>r.id===f.repId&&!r.hidden)?f.repId:null;
      const lat=num(f.lat,-90,90),lng=num(f.lng,-180,180);
      if((lat===null)!==(lng===null))return bad('Enter both GPS numbers, or leave both empty.');
      const isNew=!c;
      if(isNew){
        const limit=num(f.limit,0,1e6);if(limit===null)return bad('Enter a credit limit of 0 or more.');
        c={id:nextId(cs,'C',2,1),channel:'wa',country:'CD',bonus:0,limit,users:[{name:owner,phone,role:'owner'}]};cs.push(c);
      } else if(c.users&&c.users[0]){c.users[0].name=owner;c.users[0].phone=phone;}
      Object.assign(c,{shop,owner,city,commune,phone,lang:['fr','sw','ln','en','pt','rw'].includes(f.lang)?f.lang:(c.lang||'fr'),repId,lat,lng});
      // The shop becomes a stop on its rep's route when its GPS position is known, so the rep can check in there.
      data.reps.forEach(r=>{r.stops=(r.stops||[]).filter(x=>x.shopId!==c.id);});
      if(repId&&lat!==null&&c.active!==false){const r=data.reps.find(x=>x.id===repId);r.stops.push({id:`${r.id}-${c.id}`,name:shop,address:commune,lat,lng,status:'To do',delivered:0,pickedUp:0,shopId:c.id});}
      const acc=data.accounts.find(a=>a.role==='shop'&&a.ref===c.id);if(acc){acc.name=shop;acc.repId=repId;}
      alimaLog(isNew?'l_mx_shop_add':'l_mx_shop_edit',{shop},who);
      audit(`Alima shop ${shop} ${isNew?'added':'updated'} by ${who}`);
      if(isNew&&b.createLogin){const {account,pin}=createAccount('shop',defaultLogin('shop',shop,c.id),shop,c.id,{repId},who);return done({id:c.id,account:publicAccount(account),pin});}
      return done({id:c.id});
    }
    case 'alima-shop-hide': {
      if(!alima.state)return alimaLoading();
      const c=alimaCustomer(b.id);if(!c)return send(res,404,{error:'Shop not found'});
      c.active=!b.hidden;
      data.reps.forEach(r=>{r.stops=(r.stops||[]).filter(x=>x.shopId!==c.id);});
      if(c.active&&c.repId&&c.lat!=null&&c.lng!=null){const r=data.reps.find(x=>x.id===c.repId);if(r)r.stops.push({id:`${r.id}-${c.id}`,name:c.shop,address:c.commune,lat:c.lat,lng:c.lng,status:'To do',delivered:0,pickedUp:0,shopId:c.id});}
      alimaLog(c.active?'l_mx_shop_show':'l_mx_shop_hide',{shop:c.shop},who);
      audit(`Alima shop ${c.shop} ${c.active?'shown again':'hidden'} by ${who}`);
      return done();
    }
    case 'account-create': {
      const role=String(b.role||'');if(!ROLE_NAMES[role])return bad('Choose who the login is for.');
      let name=txt(b.name,60);const ref=txt(b.ref,20),extra={};
      if(role==='rep'){const r=data.reps.find(x=>x.id===ref&&!x.hidden);if(!r)return bad('Choose an active rep.');name=r.name;}
      else if(role==='client'){const c=data.clients.find(x=>x.id===ref&&!x.hidden);if(!c)return bad('Choose an active customer.');name=c.name;}
      else if(role==='shop'){if(!alima.state)return alimaLoading();const c=alimaCustomer(ref);if(!c||c.active===false)return bad('Choose an active Alima shop.');name=c.shop;extra.repId=c.repId||null;}
      else{if(name.length<2)return bad('Enter the person’s name.');if(role==='alima'){if(!ALIMA_ROLES.includes(b.alimaRole))return bad('Choose what they do at Alima.');extra.alimaRole=b.alimaRole;}}
      if(['rep','client','shop'].includes(role)&&data.accounts.some(a=>a.role===role&&a.ref===ref))return send(res,409,{error:`${name} already has a login. Reset its PIN instead.`});
      const login=txt(b.login,32)||defaultLogin(role,name,ref);
      if(!/^[A-Za-z0-9._-]{2,32}$/.test(login))return bad('Login IDs use 2 to 32 letters, numbers, dots, dashes or underscores.');
      if(data.accounts.some(a=>a.login.toLowerCase()===login.toLowerCase()))return send(res,409,{error:`The login ID ${login} is already taken.`});
      const {account,pin}=createAccount(role,login,name,ref,extra,who);
      return done({account:publicAccount(account),pin});
    }
    case 'account-bulk': {
      const roles=(Array.isArray(b.roles)?b.roles:[]).filter(r=>['rep','client','shop'].includes(r));
      if(!roles.length)return bad('Choose who needs logins.');
      if(roles.includes('shop')&&!alima.state)return alimaLoading();
      const has=(role,ref)=>data.accounts.some(a=>a.role===role&&a.ref===ref),created=[];
      const make=(role,ref,name,extra={})=>{const {account,pin}=createAccount(role,defaultLogin(role,name,ref),name,ref,extra,who);created.push({name,role,login:account.login,pin});};
      if(roles.includes('shop'))alima.state.customers.filter(c=>c.active!==false&&!has('shop',c.id)).forEach(c=>make('shop',c.id,c.shop,{repId:c.repId||null}));
      if(roles.includes('rep'))data.reps.filter(r=>!r.hidden&&!has('rep',r.id)).forEach(r=>make('rep',r.id,r.name));
      if(roles.includes('client'))data.clients.filter(c=>!c.hidden&&!has('client',c.id)).forEach(c=>make('client',c.id,c.name));
      return done({created});
    }
    case 'account-reset-pin': {
      const a=data.accounts.find(x=>x.id===b.accountId);if(!a)return send(res,404,{error:'Login not found'});
      const pin=newPin();a.pin=hashPin(pin);a.fails=0;audit(`PIN reset for ${a.name} (${a.login}) by ${who}`);
      return done({account:publicAccount(a),pin});
    }
    case 'account-active': {
      const a=data.accounts.find(x=>x.id===b.accountId);if(!a)return send(res,404,{error:'Login not found'});
      if(a.id===s.accountId)return bad('You can’t disable your own login.');
      a.active=!!b.active;audit(`Login ${a.login} ${a.active?'enabled':'disabled'} by ${who}`);
      return done();
    }
  }
  return bad('Unknown action');
}

function action(req,res,url,b) {
  if(b.type==='login') {
    const role=String(b.role||''),login=String(b.id||'').trim();
    const a=data.accounts.find(x=>x.role===role&&(x.login.toLowerCase()===login.toLowerCase()||(x.email&&x.email===login.toLowerCase())));
    const fail=(msg='Invalid login ID or PIN')=>{audit(`Failed sign-in: ${ROLE_NAMES[role]||'unknown role'} ${login.slice(0,32)}`);return send(res,401,{error:msg});};
    if(!a)return fail();
    if(!a.active)return fail('This login is disabled. Ask your manager.');
    if(a.fails>=MAX_FAILS)return fail('This login is locked after 5 wrong PINs. Ask your manager to reset the PIN.');
    if(!pinOk(a,b.pin)){a.fails++;return fail(a.fails>=MAX_FAILS?'This login is now locked after 5 wrong PINs. Ask your manager to reset the PIN.':undefined);}
    const why=linkProblem(a);if(why)return fail(why);
    a.fails=0;a.lastLogin=new Date().toISOString();a.logins++;audit(`${a.name} signed in (${ROLE_NAMES[role]})`);
    return send(res,200,issue(role,a.ref,a));
  }
  if(b.type==='signup-check'){try{ensureAlima();}catch(e){return send(res,503,{error:'The Alima demo could not be initialized.'});}const why=signupProblem(String(b.email||'').trim().toLowerCase(),cleanPhone(b.phone));return why?send(res,409,{error:why}):send(res,200,{ok:true});}
  if(b.type==='shop-signup'){
    try { ensureAlima(); } catch(e) { return send(res,503,{error:'The Alima demo could not be initialized.'}); }
    const email=String(b.email||'').trim().toLowerCase(),phone=cleanPhone(b.phone),why=signupProblem(email,phone);
    if(why)return send(res,409,{error:why});
    if(String(b.password||'').length<8||String(b.password||'').length>200)return send(res,400,{error:'The password needs 8 to 200 characters.'});
    if(String(b.code||'').trim()!==SIGNUP_CODE)return send(res,400,{error:'That WhatsApp code doesn’t match.'});
    const shop=txt(b.shop,60),owner=txt(b.owner,60),commune=txt(b.commune,80),landmark=txt(b.landmark,120),city=['Kinshasa','Lubumbashi'].includes(b.city)?b.city:null;
    const sells=(Array.isArray(b.sells)?b.sells:[]).filter(x=>SELLS.includes(x)),lang=['fr','sw','ln','en','pt','rw'].includes(b.lang)?b.lang:'fr';
    const lat=num(b.lat,-90,90),lng=num(b.lng,-180,180);
    if(shop.length<2||owner.length<2)return send(res,400,{error:'Enter the shop name and your name.'});
    if(!city)return send(res,400,{error:'Choose Kinshasa or Lubumbashi.'});
    if(commune.length<2)return send(res,400,{error:'Enter the commune and street of the shop.'});
    if(!sells.length)return send(res,400,{error:'Choose what the shop sells.'});
    if((lat===null)!==(lng===null))return send(res,400,{error:'The shop location is incomplete. Try the location button again.'});
    if(data.accounts.filter(a=>a.createdBy==='Self sign-up').length>=500)return send(res,429,{error:'Sign-ups are paused in this demo.'});
    const cs=alima.state.customers,now=new Date().toISOString();
    const c={id:nextId(cs,'C',2,1),shop,owner,city,commune,landmark,phone,email,sells,lang,limit:0,channel:'wa',country:'CD',bonus:0,status:'new',createdVia:'signup',createdAt:now,lat,lng,users:[{name:owner,phone,role:'owner',email}]};
    cs.push(c);
    const a={id:'U-'+crypto.randomUUID().slice(0,8),login:defaultLogin('shop',shop,c.id),role:'shop',name:shop,ref:c.id,email,repId:null,active:true,fails:0,pin:hashPin(String(b.password)),created:now,createdBy:'Self sign-up',lastLogin:now,logins:1};
    data.accounts.push(a);
    alimaLog('l_mx_signup',{shop},owner);
    audit(`New Alima shop signed up: ${shop} (${c.commune}, ${city})`);
    return send(res,200,{...issue('shop',c.id,a),login:a.login});
  }
  const s=session(req,url,b);if(!s)return send(res,401,{error:'Sign in required'});
  tick();
  if(b.type==='alima-sso'){
    // Manex sessions that may open the Alima portal, and who they become there.
    const a=accountOf(s);
    if(s.role==='operations'){audit(`${actorName(s)} opened the Alima back office`);const own=a&&a.id!=='U-manager';return send(res,200,{staff:{id:(a&&a.alimaStaff)||'MX1',name:own?a.name:'Opérations Manex',email:`${a?a.login:'operations'}@manex.test`,role:'admin'}});}
    if(s.role==='alima'&&a){audit(`${a.name} opened the Alima back office`);return send(res,200,{staff:{id:a.ref,name:a.name,email:`${a.login}@alima.test`,role:a.alimaRole||'sales'}});}
    if(s.role==='shop'){audit(`${actorName(s)} opened the Alima customer app`);return send(res,200,{customer:s.id});}
    return send(res,403,{error:'Not permitted'});
  }
  if(b.type==='alima-reps'){
    if(!['operations','alima'].includes(s.role))return send(res,403,{error:'Not permitted'});
    return send(res,200,{reps:data.reps.filter(r=>!r.hidden).map(r=>({id:r.id,name:r.name,zone:r.zone}))});
  }
  if(b.type==='alima-assign'){
    if(!['operations','alima'].includes(s.role))return send(res,403,{error:'Not permitted'});
    if(!alima.state)return send(res,409,{error:'The Alima portal is still loading. Try again in a moment.'});
    const o=(alima.state.orders||[]).find(x=>x.id===b.orderId);if(!o)return send(res,404,{error:'Order not found'});
    if(o.status==='cancelled'||isDelivered(o))return send(res,409,{error:'This order is already closed.'});
    if(o.delivery&&o.delivery.status==='on_the_way')return send(res,409,{error:'The rep is already on the way with this order.'});
    const who=actorName(s);
    if(!b.repId){
      delete o.delivery;alimaLog('l_mx_unassign',{id:o.id},who);audit(`Alima order ${o.id} unassigned by ${who}`);return send(res,200,{ok:true});
    }
    const r=data.reps.find(x=>x.id===b.repId&&!x.hidden);if(!r)return send(res,400,{error:'Choose an active rep.'});
    o.delivery={repId:r.id,rep:r.name,status:'assigned',assignedAt:new Date().toISOString(),assignedBy:who};
    alimaMsg(o.cust,'mx_wa_assigned',{id:o.id,rep:r.name});
    alimaLog('l_mx_assign',{id:o.id,rep:r.name},who);
    audit(`Alima order ${o.id} assigned to ${r.name} by ${who}`);
    return send(res,200,{ok:true});
  }
  if(['delivery-start','delivery-done'].includes(b.type)){
    if(s.role!=='rep')return send(res,403,{error:'Not permitted'});
    if(!alima.state)return send(res,409,{error:'Alima data is still loading. Try again in a moment.'});
    const o=(alima.state.orders||[]).find(x=>x.id===b.orderId);
    if(!o||!o.delivery||o.delivery.repId!==s.id)return send(res,404,{error:'This delivery is not assigned to you.'});
    if(isDelivered(o))return send(res,409,{error:'This order is already delivered.'});
    if(o.status!=='active')return send(res,409,{error:'Alima has not confirmed this order yet.'});
    const r=data.reps.find(x=>x.id===s.id),c=alimaCustomer(o.cust)||{},now=new Date().toISOString(),t=today();
    o.stepDates=o.stepDates||[];
    if(b.type==='delivery-start'){
      if(o.delivery.status!=='assigned')return send(res,409,{error:'This delivery has already started.'});
      o.delivery.status='on_the_way';o.delivery.startedAt=now;
      if(o.step<6){for(let i=o.step+1;i<=6;i++)o.stepDates[i]=t;o.step=6;}
      alimaMsg(o.cust,'mx_wa_onway',{id:o.id,rep:r.name});
      alimaLog('l_mx_onway',{id:o.id,rep:r.name},r.name);
      event(`${r.name} is on the way with Alima order ${o.id}`,r.id);
    } else {
      if(o.delivery.status!=='on_the_way')return send(res,409,{error:'Start the delivery before marking it delivered.'});
      const receivedBy=txt(b.receivedBy,60);
      if(!receivedBy)return send(res,400,{error:'Enter the name of the person who received the order.'});
      const lat=num(b.lat,-90,90),lng=num(b.lng,-180,180);
      const hasLat=b.lat!==undefined&&b.lat!==null&&b.lat!=='',hasLng=b.lng!==undefined&&b.lng!==null&&b.lng!=='';
      if(hasLat!==hasLng||(hasLat&&(lat===null||lng===null)))return send(res,400,{error:'The delivery location is incomplete or invalid.'});
      if(hasLat&&(!r.clockIn||r.clockedOut||data.clock.minutes<minutes(r.clockIn)))return send(res,403,{error:'Location can only be shared while clocked in. Clock in, or complete the delivery without GPS.'});
      const dist=lat!==null&&lng!==null&&c.lat!=null&&c.lng!=null?Math.round(distance(lat,lng,c.lat,c.lng)):null;
      for(let i=o.step+1;i<=7;i++)o.stepDates[i]=t;o.step=7;
      Object.assign(o.delivery,{status:'delivered',deliveredAt:now,distanceM:dist,gps:lat!==null,receivedBy});
      r.extraDelivered=(r.extraDelivered||0)+1;
      alimaMsg(o.cust,'mx_wa_delivered',{id:o.id,rep:r.name});
      alimaLog('l_mx_delivered',{id:o.id,rep:r.name,d:dist===null?'':` · ${dist} m`},r.name);
      event(`${r.name} delivered Alima order ${o.id}${dist!==null&&dist>75?` ${dist} m from the shop`:''}`,r.id);
    }
    audit(`${r.name}: ${b.type} ${o.id}`);
    return send(res,200,{ok:true,state:repState(s)});
  }
  if(['view-as-client','impersonate'].includes(b.type)) {
    if(s.role!=='operations')return send(res,403,{error:'Not permitted'});
    const id=b.id||b.clientId;if(!data.clients.some(c=>c.id===id))return send(res,404,{error:'Client not found'});
    audit(`Operations viewed ${id} portal`);return send(res,200,issue('client',id));
  }
  if(b.type==='language'){
    const id=s.role==='client'?s.id:b.clientId;if(s.role!=='client'&&s.role!=='operations')return send(res,403,{error:'Not permitted'});
    const c=data.clients.find(c=>c.id===id);if(!c||!['FR','EN'].includes(b.language))return send(res,400,{error:'Invalid language or customer'});c.language=b.language;audit(`${id} language changed`);return send(res,200,{ok:true});
  }
  if(['clock','reset','ping','pipeline',...MANAGE].includes(b.type)&&s.role!=='operations')return send(res,403,{error:'Not permitted'});
  if(MANAGE.includes(b.type))return manage(s,b,res);
  if(['reply','clock-in','clock-out','check-in'].includes(b.type)&&s.role!=='rep')return send(res,403,{error:'Not permitted'});
  if(b.type==='reset'){data=seedDemo();data.accounts=seedAccounts(data);alima={version:alima.version+1,state:null};ensureAlima();tickAt=Date.now();audit('Demo data reset');}
  else if(b.type==='clock'){
    if(b.minutes!==undefined){const n=Number(b.minutes);if(!Number.isFinite(n)||n<0||n>1439)return send(res,400,{error:'Invalid time'});data.clock.minutes=n;}
    if(b.playing!==undefined)data.clock.playing=!!b.playing;
    if(b.speed!==undefined){const n=Number(b.speed);if(![1,10,60].includes(n))return send(res,400,{error:'Invalid speed'});data.clock.speed=n;}
    tickAt=Date.now();audit('Demo clock updated');
  } else if(b.type==='ping'){
    const rep=data.reps.find(r=>r.id===String(b.repId));if(!rep)return send(res,404,{error:'Rep not found'});
    const text=String(b.text||`${rep.name.split(' ')[0]}, what’s going on?`).slice(0,500);data.messages.unshift({id:crypto.randomUUID(),repId:rep.id,text,from:'office',time:makeTime(Math.floor(data.clock.minutes))});event(`Office pinged ${rep.name}: ${text}`,rep.id);audit(`Ping sent to ${rep.name}`);
  } else if(b.type==='reply'){
    const text=String(b.text||'').trim().slice(0,500);if(!text)return send(res,400,{error:'Reply cannot be empty'});
    const rep=data.reps.find(r=>r.id===s.id);data.messages.unshift({id:crypto.randomUUID(),repId:s.id,text,from:'rep',time:makeTime(Math.floor(data.clock.minutes))});event(`${rep.name} replied: ${text}`,s.id);audit(`${rep.name} replied`);
  } else if(b.type==='pipeline'){
    const deal=data.deals.find(d=>d.id===b.dealId);if(!deal||!['New lead','Contacted','Quote sent','Negotiating','Won','Lost'].includes(b.stage))return send(res,400,{error:'Invalid deal or stage'});deal.stage=b.stage;audit(`${deal.name} moved to ${b.stage}`);
  } else if(['clock-in','clock-out','check-in'].includes(b.type)){
    const r=data.reps.find(r=>r.id===s.id);
    if(b.type==='clock-in'){
      if(b.lat!==undefined||b.lng!==undefined){const lat=Number(b.lat),lng=Number(b.lng);if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return send(res,400,{error:'Invalid location'});r.lat=lat;r.lng=lng;}
      r.clockIn=makeTime(Math.floor(data.clock.minutes));r.clockedOut=false;
    }
    if(b.type==='clock-out'){r.clockedOut=true;event(`${r.name} clocked out`,r.id);}
    if(b.type==='check-in'){
      if(!r.clockIn||r.clockedOut||data.clock.minutes<minutes(r.clockIn))return send(res,400,{error:'Clock in before checking in'});
      const stop=r.stops.find(x=>x.id===b.stopId);if(!stop)return send(res,404,{error:'Stop not found'});
      if(stop.status==='Visited')return send(res,400,{error:'Stop already visited'});
      if(b.lat===undefined||b.lng===undefined||b.lat===null||b.lng===null)return send(res,400,{error:'Location is required for check-in'});
      const lat=Number(b.lat),lng=Number(b.lng);if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return send(res,400,{error:'Invalid location'});
      const metres=Math.round(distance(lat,lng,stop.lat,stop.lng));if(metres>75)return send(res,400,{error:`Outside the 75 m geofence (${metres} m away)`,distance:metres});
      const delivered=Number(b.delivered||0),pickedUp=Number(b.pickedUp||0);if(!Number.isInteger(delivered)||delivered<0||!Number.isInteger(pickedUp)||pickedUp<0)return send(res,400,{error:'Invalid parcel counts'});
      Object.assign(stop,{status:'Visited',delivered,pickedUp});r.extraDelivered=(r.extraDelivered||0)+delivered;r.extraPickedUp=(r.extraPickedUp||0)+pickedUp;event(`${r.name} checked in at ${stop.name}`,r.id);
    }
    audit(`${r.name}: ${b.type}`);
  } else return send(res,400,{error:'Unknown action'});
  return send(res,200,{ok:true,state:s.role==='rep'?repState(s):snapshot()});
}
http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/api/alima'){
    if(req.method==='GET'){
      const since=url.searchParams.get('since');
      if(since!==null&&Number(since)===alima.version){res.writeHead(204,{'Cache-Control':'no-store'});return res.end();}
      return send(res,200,{version:alima.version,state:alima.state});
    }
    if(req.method==='PUT'){
      let raw='',over=false;
      req.on('data',chunk=>{if(over)return;raw+=chunk;if(raw.length>ALIMA_MAX){over=true;send(res,413,{error:'Alima data is too large'});req.destroy();}});
      req.on('end',()=>{
        if(over)return;
        let b;try{b=JSON.parse(raw);}catch{return send(res,400,{error:'Invalid request'});}
        const st=b&&b.state;
        if(!st||typeof st!=='object'||!['customers','orders','payments','staff'].every(k=>Array.isArray(st[k])))return send(res,400,{error:'Invalid Alima data'});
        if(alima.state!==null&&Number(b.base)!==alima.version)return send(res,409,{version:alima.version,state:alima.state});
        alima={version:alima.version+1,state:st};return send(res,200,{version:alima.version});
      });
      return;
    }
    return send(res,405,{error:'Method not allowed'});
  }
  if(req.method==='GET'&&['/api/state','/api/portal'].includes(url.pathname)){
    const s=session(req,url);if(!s)return send(res,401,{error:'Sign in required'});
    if(url.pathname==='/api/state'){if(s.role==='operations')return send(res,200,snapshot());if(s.role==='rep')return send(res,200,repState(s));return send(res,403,{error:'Not permitted'});}
    if(!['client','shop'].includes(s.role))return send(res,403,{error:'Not permitted'});return send(res,200,portalState(s));
  }
  if(req.method==='POST'&&url.pathname==='/api/action'){
    let raw='';req.on('data',chunk=>{raw+=chunk;if(raw.length>16384)req.destroy();});req.on('end',()=>{try{action(req,res,url,JSON.parse(raw));}catch(e){send(res,400,{error:'Invalid request'});}});return;
  }
  if(req.method!=='GET'&&req.method!=='HEAD')return send(res,405,{error:'Method not allowed'});
  let pathname;try{pathname=decodeURIComponent(url.pathname);}catch{return send(res,400,{error:'Invalid path'});}
  if(pathname==='/')pathname='/index.html';
  const file=path.resolve(base,'.'+pathname);if(!file.startsWith(base+path.sep)||!mime[path.extname(file).toLowerCase()]||['server.js','seed.js'].includes(path.basename(file)))return send(res,404,{error:'Not found'});
  fs.readFile(file,(err,content)=>{if(err)return send(res,404,{error:'Not found'});res.writeHead(200,{'Content-Type':mime[path.extname(file).toLowerCase()],'X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:content);});
}).listen(port,host,()=>console.log(`Demo listening on ${host}:${port}`));
