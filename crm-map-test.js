const assert=require('node:assert/strict');
const test=require('node:test');
const handlers={};
global.window=global;
global.document={addEventListener:(name,fn)=>(handlers[name]??=[]).push(fn),getElementById:id=>id==='fx-network-map'?{}:null};
let currentMap, invalidations=0, removals=0;
const layer=()=>({addTo(){return this},bindTooltip(){return this}});
global.L={map:()=>{let center=[-16,27],zoom=5;currentMap={setView(c,z){center=c;zoom=z;return this},getCenter(){return {lat:center[0],lng:center[1]}},getZoom(){return zoom},fitBounds(){return this},remove(){removals++},invalidateSize(){invalidations++}};return currentMap},control:{zoom:layer},tileLayer:layer,polyline:layer,marker:layer,divIcon:()=>({}),latLngBounds:()=>({pad(){return this}})};
require('./crm');
function makeRoot(){let frame;return {set innerHTML(value){this.html=value;const expanded=value.includes('crm-map-frame is-expanded');const button={dataset:{},attrs:{},addEventListener(name,fn){this[name]=fn},setAttribute(name,value){this.attrs[name]=value},focus(){this.focused=true}};frame={expanded,classList:{toggle(_name,on){frame.expanded=on}},querySelector:()=>button,button};},get innerHTML(){return this.html},querySelector(){return frame},get frame(){return frame}};}
test('network map expands, retains zoom on refresh, and restores on Escape',async()=>{
  const root=makeRoot(), state={clock:{minutes:780},reps:[],trucks:[],clients:[],orders:[]};
  crmGo('Dashboard');renderCRM(root,state,async()=>{});
  const first=root.frame.button;first.click({stopPropagation(){}});
  assert.equal(root.frame.expanded,true);assert.equal(first.attrs['aria-expanded'],'true');
  currentMap.setView([-4.4,15.4],14);
  renderCRM(root,state,async()=>{});
  assert.equal(root.frame.expanded,true);assert.deepEqual(currentMap.getCenter(),{lat:-4.4,lng:15.4});assert.equal(currentMap.getZoom(),14);
  handlers.keydown.forEach(fn=>fn({key:'Escape',preventDefault(){},target:{}}));
  assert.equal(root.frame.expanded,false);assert.equal(root.frame.button.attrs['aria-expanded'],'false');
  await new Promise(r=>setTimeout(r,100));assert.ok(invalidations>0);assert.ok(removals>0);
  cleanupCrmMap();
});
