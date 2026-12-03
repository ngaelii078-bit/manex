const assert = require('node:assert/strict');
const test = require('node:test');
global.window=global;
global.scrollTo=()=>{};
global.location={href:''};
const session={};
global.sessionStorage={setItem:(k,v)=>{session[k]=v;}};
global.FormData=class { constructor(form){this.data=form.data;} get(k){return this.data[k] ?? null;} getAll(k){return Array.isArray(this.data[k])?this.data[k]:[];} };
require('./customer.js');
function fakeRoot(){
  const error={textContent:''},button={textContent:'',disabled:false},back={};
  const form={data:{},elements:{lat:{value:''},lng:{value:''}},querySelector(s){return s==='.ca-error'?error:button;}};
  const tabs={signin:[{}],signup:[{}]};
  return {innerHTML:'',form,error,button,back,tabs,querySelector(s){return ({'#ca-form':form,'[data-ca="back"]':back,'[data-ca="location"]':null})[s]||null;},querySelectorAll(s){return s.includes('signin')?tabs.signin:tabs.signup;}};
}
test('shop signs in and the session opens the Alima customer app',async()=>{
  const calls=[];
  global.fetch=async(_url,options)=>{calls.push(JSON.parse(options.body));return {ok:true,json:async()=>({token:'shop-token',role:'shop',id:'C05',name:'Shop'})};};
  const root=fakeRoot();renderCustomerAuth(root,()=>{});
  root.form.data={email:' shop@example.test ',password:'secret123'};
  await root.form.onsubmit({preventDefault(){}});
  assert.deepEqual(calls,[{type:'login',role:'shop',id:'shop@example.test',pin:'secret123'}]);
  assert.equal(JSON.parse(session['manex-session']).token,'shop-token');
  assert.equal(location.href,'alima.html?view=client');
});
test('shop registration submits its profile and location to the shared server',async()=>{
  const calls=[];global.fetch=async(_url,options)=>{const body=JSON.parse(options.body);calls.push(body);return {ok:true,json:async()=>body.type==='shop-signup'?{token:'new-token',role:'shop',id:'C06',name:'New shop'}:{ok:true}};};
  const root=fakeRoot();renderCustomerAuth(root,()=>{});root.tabs.signup[0].onclick();
  root.form.data={email:'new@example.test',phone:'+243 812 345 678',password:'strongpass',confirm:'strongpass',code:'123456',shop:'New shop',owner:'Marie',city:'Kinshasa',commune:'Gombe',landmark:'Market',lat:'-4.315',lng:'15.305',sells:['alimentation','boissons']};
  await root.form.onsubmit({preventDefault(){}});
  assert.equal(calls[0].type,'signup-check');assert.equal(calls[1].type,'shop-signup');
  assert.deepEqual(calls[1].sells,['alimentation','boissons']);assert.equal(calls[1].lat,'-4.315');
  assert.equal(JSON.parse(session['manex-session']).id,'C06');assert.equal(location.href,'alima.html?view=client');
});
test('registration rejects mismatched passwords before contacting the server',async()=>{
  let calls=0;global.fetch=async()=>{calls++;throw Error('unexpected call');};
  const root=fakeRoot();renderCustomerAuth(root,()=>{});root.tabs.signup[0].onclick();
  root.form.data={password:'strongpass',confirm:'different'};
  await root.form.onsubmit({preventDefault(){}});
  assert.equal(calls,0);assert.match(root.error.textContent,/passwords do not match/i);
});
