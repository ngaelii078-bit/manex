// Fictional records for the local proof of concept.
const people = [
  ['Joel Mukendi','Gombe','08:00',80,58,-4.315,15.305],['Robert Ilunga','Limete','08:30',60,15,-4.367,15.342],
  ['Patrick Kalala','Kintambo','07:55',55,38,-4.329,15.277],['Grâce Mbuyi','Ngaliema','08:02',60,41,-4.342,15.245],
  ['Christian Tshibangu','Kalamu','08:05',50,29,-4.36,15.309],['Fiston Mbala','Bandalungwa','08:00',45,12,-4.348,15.282],
  ['Aimé Ngoy','Lingwala','08:15',50,25,-4.326,15.309],['Cédric Kasongo','Barumbu','07:58',50,22,-4.32,15.325],
  ['Trésor Mutombo','Matete','08:00',55,44,-4.394,15.344],['Jonathan Banza','Masina','08:04',60,33,-4.389,15.408],
  ['Héritier Kabeya','Ndjili','08:00',50,36,-4.402,15.395],['Patience Mwamba','Lemba','08:10',55,30,-4.384,15.324],
  ['Blaise Kanku','Ngiri-Ngiri','08:00',50,18,-4.353,15.301],['Merveille Nsimba','Kasa-Vubu','07:50',55,47,-4.342,15.307],
  ['Rachel Lukusa','Selembao','08:00',45,27,-4.376,15.271],['Glody Matondo','Makala','08:45',40,9,-4.376,15.303],
  ['Exaucé Lusamba','Mont-Ngafula','08:00',50,31,-4.415,15.27],['Daniel Kapinga','Kimbanseke','08:06',60,35,-4.407,15.421],
  ['Gloire Mpiana','Kinshasa',null,45,0,-4.333,15.325],['Sarah Kitenge','Lingwala','08:00',50,40,-4.331,15.313]
];
const locations = [
  ['Johannesburg warehouse','Loading',-26.2041,28.0473],['Beitbridge border','Clearing',-22.2167,30],
  ['Near Harare','On time',-17.8292,31.0522],['Kasumbalesa border','Delayed',-12.25,27.79],
  ['Near Lusaka','On time',-15.3875,28.3228],['Near Kitwe','On time',-12.8024,28.2132],
  ['Lubumbashi','Offloading',-11.6644,27.4794],['Lubumbashi to Kolwezi','Local delivery',-11.48,27.1]
];
const milestoneNames = ['Johannesburg warehouse','Beitbridge','Harare','Chirundu','Lusaka','Kitwe','Kasumbalesa','Lubumbashi','Kolwezi'];
const makeTime = n => `${String(Math.floor(n / 60)).padStart(2,'0')}:${String(n % 60).padStart(2,'0')}`;
function seed() {
  const reps = people.map(([name,zone,clockIn,planned,at13,lat,lng],i)=>({
    id:String(i+1).padStart(2,'0'),name,zone,clockIn,planned,at13,delivered:0,pickedUp:0,remaining:planned,
    status:'Not clocked in',lat,lng,phone:`+243 810 55 ${String(100+i).padStart(3,'0')}`,
    stops:['Alimentation Maman Nzuzi','Marché du Centre','Maison Matondo','Alimentation Kasaï','Boutique Espoir'].map((name,j)=>({id:`${i+1}-${j+1}`,name,lat:lat+j*.001,lng:lng+j*.001,status:'To do',delivered:0,pickedUp:0})),
    week:['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((day,j)=>({day,zone,stops: Math.max(10,Math.round(planned/5)+(j%3))}))
  }));
  const trucks=locations.map(([location,status,lat,lng],i)=>({id:`T-0${i+1}`,location,status,lat,lng,transporter:['Kivu Transport','Congo Freight','Southern Cross Logistics'][i%3],driver:['Jean Kabamba','Paul Mbuyi','David Mwamba','Joseph Ilunga'][i%4],load:'Mixed building supplies',order:i===3?'MNX-2291':`MNX-${2288+i}`,eta:i===3?'18:30':'On schedule',milestones:milestoneNames.map((name,j)=>({name,status:i===3?(j<6?'Passed':j===6?'In progress':'Upcoming'):'Upcoming',time:i===3&&j===6?'08:10':null}))}));
  const clients=Array.from({length:25},(_,i)=>({id:i===0?'MNX-1042':`MNX-${1042+i}`,name:i===0?'Etablissements Mwamba & Fils':`${['Maison','Etablissements','Commerce','Groupe'][i%4]} ${['Kasongo','Kabeya','Mbuyi','Ilunga','Kalonji','Lukusa'][i%6]} ${i+1}`,city:['Lubumbashi','Kolwezi','Likasi','Kinshasa'][i%4],contact:['Marie Mwamba','Jean Kabeya','Patrick Ilunga','Jeanne Mbuyi'][i%4],balance:i===0?18450:1200+i*355,creditLimit:i===0?50000:25000, status:i%7===0&&i!==0?'Quiet for 90 days':'Active',language:'FR',openOrders:i===0?3:1,lastLogin:'01 Dec 2026',portalCode:i===0?'MNX-1042':`MNX-${1042+i}`,whatsapp:true}));
  const orders=Array.from({length:120},(_,i)=>({id:i===0?'MNX-2291':`MNX-${2292+i}`,clientId:i<17?'MNX-1042':clients[1+(i%24)].id,status:i===0?'At border':i<3?['Confirmed','In transit'][i-1]:i<17?['Delivered','Invoiced','Paid'][i%3]:['Delivered','Invoiced','Paid','In transit','Confirmed'][i%5],value:i===0?24500:2500+(i%15)*750,date:`${['2026-11','2026-10','2026-09','2026-08','2026-07','2026-06'][i%6]}-${String(1+i%27).padStart(2,'0')}`,truckId:i===0?'T-04':trucks[i%8].id,items:[{name:['Cement bags','Steel reinforcement','Electrical cable','Ceramic tiles'][i%4],quantity:20+i%40}],procedure:['Order confirmed','Payment or credit check','Stock reserved','Picked','Loaded and sealed','Export documents ready','Border clearance','Delivered','Invoiced and paid'].map((name,j)=>({name,owner:['Sales','Finance','Warehouse','Warehouse','Warehouse','Admin','Logistics','Driver','Finance'][j],status:i===0?(j<6?'Complete':j===6?'In progress':'Upcoming'):'Complete'}))}));
  for (const order of orders) {
    if (order.id === 'MNX-2291') continue;
    const step = {'Confirmed':0,'In transit':5,'Delivered':7,'Invoiced':8,'Paid':9}[order.status];
    order.procedure.forEach((item,i)=>{item.status=i<step?'Complete':i===step?'In progress':'Upcoming';});
  }
  const deals=Array.from({length:25},(_,i)=>({id:`D-${100+i}`,clientId:clients[i].id,name:`${clients[i].name} supply order`,stage:['New lead','Contacted','Quote sent','Negotiating','Won','Lost'][i%6],value:5000+i*725,owner:['Sarah','Jean','Patrick'][i%3],nextStep:'Follow up with client',due:'2026-12-05'}));
  const stock=Array.from({length:30},(_,i)=>({product:['Cement bags','Steel reinforcement','Electrical cable','Ceramic tiles','Paint','Plumbing fittings'][i%6]+(i>=6?` ${Math.floor(i/6)+1}`:''),warehouse:'Johannesburg',onHand:20+i*11,incoming:30+i,outgoing:10+i,unit:'units'}));
  return {clock:{minutes:475,playing:false,speed:1},reps,trucks,clients,orders,deals,stock,events:[],messages:[],audit:[],generatedAt:'2026-12-02',makeTime};
}
module.exports={seed,makeTime};
