(() => {
  const $ = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = n => '$' + Number(n || 0).toLocaleString('en-US', {maximumFractionDigits:0});
  const arr = a => Array.isArray(a) ? a : [];
  const ui = { page:'Dashboard', client:null, order:null, filter:'all', query:'', portal:'Home', language:null, notice:'', map:null, mapKey:null, mapViews:{}, expandedMap:null };
  let expandedRoot = null;
  function rememberMap() {
    if(!ui.map||!ui.mapKey)return;
    try{const center=ui.map.getCenter(),zoom=ui.map.getZoom();if(center&&Number.isFinite(zoom))ui.mapViews[ui.mapKey]={center:[center.lat,center.lng],zoom};}catch(_){}
  }
  function removeMap() {if(ui.map){try{ui.map.remove()}catch(_){}ui.map=null;}ui.mapKey=null;}
  window.cleanupCrmMap=()=>{rememberMap();removeMap();ui.expandedMap=null;expandedRoot=null;};
  function expandButton(id, label='Expand map', close='Close expanded map') {
    const expanded=ui.expandedMap===id;
    return `<button type="button" class="crm-map-expand" data-expand-map="${id}" aria-expanded="${expanded}" aria-label="${expanded?close:label}">${expanded?close:label}</button>`;
  }
  function mapFrame(id, content, label='Expand map', close='Close expanded map') {
    return `<div class="crm-map-frame ${ui.expandedMap===id?'is-expanded':''}" data-map-frame="${id}">${content}${expandButton(id,label,close)}</div>`;
  }
  function setMapExpanded(id, expanded, root, focus) {
    const frame=root?.querySelector?.(`[data-map-frame="${id}"]`), button=frame?.querySelector?.('[data-expand-map]');
    if(!frame||!button) return;
    ui.expandedMap=expanded?id:null; expandedRoot=expanded?root:null;
    frame.classList.toggle('is-expanded',expanded);
    button.setAttribute('aria-expanded',String(expanded));
    const text=expanded?(button.dataset.closeLabel||'Close expanded map'):(button.dataset.openLabel||'Expand map');
    button.textContent=text; button.setAttribute('aria-label',text);
    if(ui.map) setTimeout(()=>{try{ui.map.invalidateSize({pan:false})}catch(_){}},60);
    if(focus) button.focus();
  }
  function bindMapExpansion(root,id,open='Expand map',close='Close expanded map') {
    const frame=root?.querySelector?.(`[data-map-frame="${id}"]`),button=frame?.querySelector?.('[data-expand-map]');
    if(!button?.addEventListener) return;
    button.dataset.openLabel=open; button.dataset.closeLabel=close;
    if(ui.expandedMap===id) expandedRoot=root;
    button.addEventListener('click',e=>{e.stopPropagation();setMapExpanded(id,ui.expandedMap!==id,root,false)});
  }
  if(typeof document!=='undefined'&&document.addEventListener) document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&ui.expandedMap&&expandedRoot){e.preventDefault();setMapExpanded(ui.expandedMap,false,expandedRoot,true)}
  });
  const icon = (name, size=18) => typeof window.fxIcon === 'function' ? window.fxIcon(name,size) : '';
  const steps = ['Order confirmed','Payment or credit check','Stock reserved','Picked','Loaded and sealed','Export documents ready','Border clearance','Delivered','Invoiced and paid'];
  const owners = ['Sales','Finance','Warehouse','Warehouse','Warehouse','Admin','Logistics','Driver','Finance'];
  const badges = (s) => { const x = String(s || 'Active'); const l=x.toLowerCase(); return `<span class="crm-pill ${/outside|lost|alert/.test(l)?'red':/delay|border|risk|late|behind|stopped|progress|low/.test(l)?'amber':/quiet|planned|paid|clocked|demo/.test(l)?'gray':''}">${$(x)}</span>`; };
  const metric = (label,value,meta) => `<div class="crm-card crm-metric"><div class="crm-metric-label">${label}</div><div class="crm-metric-value">${value}</div><div class="crm-metric-meta">${meta}</div></div>`;
  // Demo clock helpers
  const clockMin = s => Number(s?.clock?.minutes ?? 475);
  const hhmm = m => `${String(Math.floor(m/60)%24).padStart(2,'0')}:${String(Math.floor(m)%60).padStart(2,'0')}`;
  const toMin = t => { const m=/^(\d{1,2}):(\d{2})/.exec(String(t||'')); return m ? Number(m[1])*60+Number(m[2]) : null; };
  const span = m => m < 60 ? `${m} min` : `${Math.floor(m/60)}h ${String(m%60).padStart(2,'0')}m`;
  const compact = n => { n=Number(n||0); return n>=1e6 ? `$${(n/1e6).toFixed(1)}M` : n>=1e5 ? '$'+Math.round(n/1e3)+'k' : n>=1e3 ? '$'+(n/1e3).toFixed(1)+'k' : money(n); };
  const pct = (a,b) => b ? Math.round(a/b*100) : 0;
  const two = n => String(n).padStart(2,'0');
  const isOn = r => r.active ?? !/not clock|clocked out|offline/i.test(r.status||'');
  // What needs a person's attention right now, derived from the shared demo state.
  function signals(s){
    const reps=arr(s?.reps), t=clockMin(s);
    const field=reps.filter(r=>/outside|stopped|signal|behind|late/i.test(r.status||''));
    const absent=t>=540?reps.filter(r=>/not clocked/i.test(r.status||'')):[];
    const delayed=arr(s?.trucks).filter(x=>/delay/i.test(x.status||''));
    const quiet=arr(s?.clients).filter(c=>/quiet/i.test(c.status||''));
    const low=arr(s?.stock).filter(x=>Number(x.onHand)<30);
    return {field,absent,reps:[...field,...absent],delayed,quiet,low,attention:field.length+absent.length+delayed.length};
  }
  let cur = null; // the staff state being rendered; null inside the customer portal
  const tools = (action='') => {
    if(!cur) return action;
    const sig=signals(cur), events=arr(cur.events).length;
    return `<div class="fx-tools"><label class="fx-search">${icon('search',17)}<input data-input="global" placeholder="Search orders, clients, trucks…" aria-label="Search orders, clients and trucks"><kbd>Ctrl K</kbd></label><button class="fx-chip" data-act="brief"><span class="fx-agent sm" aria-hidden="true"></span>Watching ${arr(cur.trucks).length} trucks · ${arr(cur.reps).length} reps<b>${sig.attention} to review</b></button>${action}<button class="fx-round" data-act="operations" aria-label="Activity feed${events?`, ${events} updates`:''}">${icon('bell',18)}${events?`<em>${events>99?'99+':events}</em>`:''}</button></div>`;
  };
  const title = (eyebrow,heading,desc,action='') => `<header class="fx-head"><div class="fx-head-text"><div class="fx-eyebrow">${eyebrow}</div><h1>${heading}</h1><p>${desc}</p></div>${tools(action)}</header>`;
  const panel = (heading, content, action='') => `<section class="crm-card"><div class="crm-card-title"><h2>${heading}</h2>${action}</div>${content}</section>`;
  const table = (heads,rows) => `<div class="crm-table-wrap"><table class="crm-table"><thead><tr>${heads.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  const row = (cells,action='',id='') => `<tr ${action?`data-act="${action}" data-id="${$(id)}"`:''}>${cells.map(x=>`<td>${x}</td>`).join('')}</tr>`;
  const clientName = (state,id) => (arr(state.clients).find(c=>c.id===id)||arr(state.hidden?.clients).find(c=>c.id===id))?.name || id || '—';
  const relatedOrders = (state,id) => arr(state.orders).filter(o=>o.clientId===id);
  const openOrders = (state,id) => relatedOrders(state,id).filter(o=> !/paid|delivered|invoiced/i.test(o.status || ''));
  const orderTable = (state,orders) => table(['Order','Client','Date','Status','Truck','Value'],orders.map(o=>row([`<strong>${$(o.id)}</strong>`,$(clientName(state,o.clientId)),$(o.date || '—'),badges(o.status),$(o.truckId || '—'),`<strong>${money(o.value)}</strong>`],'order',o.id)));
  const clientTable = (state,clients) => table(['Client','City','Contact','Balance','Status','Open orders'],clients.map(c=>row([`<strong>${$(c.name)}</strong><br><small>${$(c.id)}</small>`,$(c.city),$(c.contact),money(c.balance),badges(c.status),String(c.openOrders ?? openOrders(state,c.id).length)],'client',c.id)));
  const tag = (text,tone='') => `<em class="fx-tag ${tone}">${text}</em>`;
  const kpi = (label,value,pill,meta,act='',id='') => `<${act?'button':'div'} class="fx-kpi" ${act?`data-act="${act}" data-id="${$(id)}"`:''}><span class="fx-kpi-label">${label}</span><span class="fx-kpi-row"><strong>${value}</strong>${pill}</span><small>${meta}</small></${act?'button':'div'}>`;
  const short = n => String(n||'').replace(/ warehouse| border/i,'');
  const initials = n => String(n||'?').split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();
  const hue = id => (Number(String(id).replace(/\D/g,''))*47)%360;
  const tone = st => /outside|signal|lost|alert/i.test(st||'') ? 'red' : /stopped|behind|late|delay/i.test(st||'') ? 'amber' : /not clock|clocked out|offline/i.test(st||'') ? 'muted' : 'good';
  function greeting(t){ return t<720 ? 'Good morning' : t<1080 ? 'Good afternoon' : 'Good evening'; }
  function dateLine(s){ const d=new Date(`${s.generatedAt||'2026-12-02'}T12:00:00`); const day=isNaN(d)?'Today':d.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'}); return `${day} · ${hhmm(clockMin(s))} demo time <span class="fx-demo">Demo data</span>`; }

  function heroTruck(s){
    const trucks=arr(s.trucks), t=trucks.find(x=>/delay/i.test(x.status||''))||trucks[0];
    if(!t) return `<section class="fx-card fx-hero"><div class="crm-empty">No trucks are in the network.</div></section>`;
    const order=arr(s.orders).find(o=>o.id===t.order), ms=arr(t.milestones), now=clockMin(s);
    const ci=ms.findIndex(m=>/progress/i.test(m.status||'')), here=ms[ci], since=toMin(here?.time);
    const delayed=/delay/i.test(t.status||''), waited=since!=null&&now>=since?now-since:null;
    const from=short(ms[0]?.name||'Johannesburg'), to=short(ms[ms.length-1]?.name||t.location);
    const stats=`<div class="fx-hero-stats"><div><span>Order value</span><strong>${order?money(order.value):'—'}</strong><small>${$(order?.id||t.order||'No order')}</small></div><div><span>${waited!=null?'Held at border':'Reaches border'}</span><strong class="${waited!=null&&delayed?'fx-red':''}">${waited!=null?span(waited):$(here?.time||'—')}</strong><small class="${delayed?'fx-red':''}">${since!=null?`since ${$(here.time)}`:$(short(here?.name||t.location))}</small></div><div><span>Estimated arrival</span><strong class="fx-violet">${$(t.eta||'—')}</strong><small class="fx-violet">${/^\d/.test(t.eta||'')?`into ${$(to)}`:$(to)}</small></div></div>`;
    const stops=ms.map((m,i)=>{const cls=i<ci||/passed|complete|clear/i.test(m.status||'')?'passed':i===ci?'current':'upcoming';const sub=cls==='current'?(waited!=null?`held ${span(waited)}`:`due ${$(m.time||'')}`):cls==='passed'?'Passed':i===ms.length-1?`ETA ${$(t.eta||'—')}`:'Upcoming';return `<li class="fx-stop ${cls}${i===ci+1?' after':''}"><span class="fx-dot">${cls==='current'?icon('truck',15):''}</span><strong>${$(short(m.name))}</strong><small>${sub}</small></li>`}).join('');
    return `<section class="fx-card fx-hero"><div class="fx-hero-top"><div class="fx-hero-title"><button class="fx-flag" data-act="${order?'order':'page'}" data-id="${$(order?.id||'Deliveries')}"><span class="fx-agent xs" aria-hidden="true"></span>${delayed?'Flagged · border delay':'Shipment on the road'}${since!=null?` · ${$(here.time)}`:''}</button><h2><button class="fx-title-btn" data-act="${order?'order':'page'}" data-id="${$(order?.id||'Deliveries')}">${$(from)} ${icon('arrow',20)} ${$(to)}</button>${delayed?`<span class="fx-risk">${icon('alert',13)} ${$(t.status)}</span>`:badges(t.status)}</h2><p class="fx-hero-sub">${$(t.id)} · ${$(order?.id||t.order||'—')} · ${$(order?clientName(s,order.clientId):'Manex')}</p></div>${stats}</div>
      <div class="fx-truck-stage"><img class="fx-truck" src="assets/truck.png" alt="Manex freight truck ${$(t.id)}" width="1774" height="887" decoding="async">
        <div class="fx-note l n1"><span class="fx-av" style="--h:${hue(t.id)}">${$(initials(t.driver))}</span><div><b>${$(t.driver||'Driver')}</b><small>${$(t.id)} · ${$(t.transporter||'')}</small></div></div>
        <div class="fx-note l n2"><span>Current location</span><b>${$(t.location||'—')}</b></div>
        <div class="fx-note r n3"><span>Customer</span><b>${$(order?clientName(s,order.clientId):'—')}</b></div>
        <div class="fx-note r n4"><span>Load</span><b>${$(t.load||'—')}</b></div>
      </div>
      <div class="fx-journey-wrap"><ol class="fx-journey" style="--n:${ms.length||1}">${stops}</ol></div></section>`;
  }

  function brief(s){
    const sig=signals(s), t=clockMin(s), d=sig.delayed[0], dOrder=d?arr(s.orders).find(o=>o.id===d.order):null;
    const causes=[[sig.field.length,'Reps flagged in the field'],[sig.delayed.length,'Trucks delayed on route'],[sig.absent.length,'Reps not clocked in'],[sig.quiet.length,'Accounts quiet for 90 days'],[sig.low.length,'Stock lines running low']].sort((a,b)=>b[0]-a[0]).slice(0,4);
    const max=Math.max(1,...causes.map(c=>c[0]));
    const head=sig.attention?`${sig.attention} ${sig.attention===1?'thing needs':'things need'} your attention. The rest of the network is on plan.`:'Nothing urgent right now. The network is running on plan.';
    const acts=[];
    if(sig.reps.length) acts.push(`<button class="fx-action" data-act="ping-flagged">${icon('message',17)}<span><strong>Ping ${sig.reps.length} flagged rep${sig.reps.length===1?'':'s'}</strong><small>sends a check-in message</small></span>${icon('chevron',16)}</button>`);
    if(d) acts.push(`<button class="fx-action" data-act="${dOrder?'order':'page'}" data-id="${$(dOrder?.id||'Deliveries')}">${icon('truck',17)}<span><strong>Review ${$(dOrder?.id||d.id)}</strong><small>${$(d.id)} held at ${$(short(d.location))}</small></span>${icon('chevron',16)}</button>`);
    const al=s.alima||{}, cnt=(n,w)=>n?`${n} ${w}${n===1?'':'s'}`:'';
    if(al.todo) acts.push(`<button class="fx-action" data-act="alima">${icon('store',17)}<span><strong>Review ${al.todo} Alima item${al.todo===1?'':'s'}</strong><small>${[cnt(al.orders,'order'),cnt(al.payments,'payment'),cnt(al.problems,'problem'),cnt(al.approvals,'approval')].filter(Boolean).join(' · ')}</small></span>${icon('chevron',16)}</button>`);
    if(sig.quiet.length) acts.push(`<button class="fx-action" data-act="quiet">${icon('users',17)}<span><strong>Follow up ${sig.quiet.length} quiet client${sig.quiet.length===1?'':'s'}</strong><small>no orders in 90 days</small></span>${icon('chevron',16)}</button>`);
    if(sig.low.length) acts.push(`<button class="fx-action" data-act="page" data-id="Stock">${icon('warehouse',17)}<span><strong>Check ${sig.low.length} low stock line${sig.low.length===1?'':'s'}</strong><small>under 30 units on hand</small></span>${icon('chevron',16)}</button>`);
    return `<section class="fx-brief" id="fx-brief"><div class="fx-brief-top"><span class="fx-agent" aria-hidden="true"></span><div><strong>Operations brief</strong><small>Auto summary · live demo data · ${hhmm(t)}</small></div></div><h2>${head}</h2><div class="fx-label">Why · contributing causes</div><ul class="fx-causes">${causes.map(([n,label])=>`<li><b>${two(n)}</b><span>${label}</span><i style="--w:${Math.round(n/max*100)}%"></i></li>`).join('')}</ul><div class="fx-label">Suggested · needs your call</div><div class="fx-actions">${acts.slice(0,4).join('')||'<p class="crm-empty">No actions suggested.</p>'}</div><div class="fx-brief-foot"><button class="crm-btn primary sm" data-act="operations">${icon('check',15)} Review on live map</button><button class="fx-link" data-act="page" data-id="Settings">View activity log</button></div></section>`;
  }

  function fieldTimeline(s){
    const reps=arr(s.reps), t=clockMin(s), T0=420, T1=1140, END=1020;
    const x=m=>Math.max(0,Math.min(100,(m-T0)/(T1-T0)*100));
    const rank=r=>/outside|signal|lost/i.test(r.status||'')?0:/stopped|behind|late/i.test(r.status||'')?1:isOn(r)?2:3;
    const rows=reps.slice().sort((a,b)=>rank(a)-rank(b)||Number(b.delivered||0)-Number(a.delivered||0)).slice(0,4);
    const ticks=[480,600,720,840,960,1080].filter(m=>Math.abs(m-t)>45).map(m=>`<span style="left:${x(m)}%">${hhmm(m)}</span>`).join('');
    const bar=(a,b,cls,label)=>`<span class="fx-bar ${cls}" style="left:${x(a)}%;width:${Math.max(.8,x(b)-x(a))}%" title="${$(label)}">${label}</span>`;
    const rowHtml=rows.map(r=>{
      const start=toMin(r.clockIn), st=r.status||'', k=tone(st);
      let bars='';
      if(/clocked out/i.test(st)) bars=bar(start??480,Math.min(t,END),'off',`${r.delivered}/${r.planned} · clocked out`);
      else if(start==null) bars=bar(480,END,'missing','Not clocked in');
      else if(t<start) bars=bar(start,END,'plan',`Starts ${hhmm(start)}`);
      else { bars=bar(start,Math.min(t,END),k==='red'?'alert':k==='amber'?'warn':'done',`${r.delivered}/${r.planned}`); if(t<END) bars+=bar(t,END,'plan',`${r.remaining} left`); }
      return `<div class="fx-tl-who"><span class="fx-av" style="--h:${hue(r.id)}">${$(initials(r.name))}</span><div><b>${$(r.name)}</b><small class="t-${k}">${$(r.zone)} · ${$(st||'On track')}</small></div></div><div class="fx-tl-track">${bars}<i class="fx-now" style="left:${x(t)}%"></i></div>`;
    }).join('');
    const shown=rows.length, onShift=reps.filter(isOn).length;
    return `<section class="fx-card fx-timeline"><div class="fx-card-head"><div><h3>Field timeline</h3><small>${shown} of ${reps.length} reps · ${onShift} on shift · planned time is dashed</small></div><button class="fx-link" data-act="page" data-id="Field sales">Open field sales ${icon('arrow',15)}</button></div><div class="fx-tl"><div class="fx-tl-label">Rep</div><div class="fx-tl-axis">${ticks}<span class="now" style="left:${x(t)}%">${hhmm(t)}</span></div>${rowHtml}</div></section>`;
  }

  function networkCard(s){
    const trucks=arr(s.trucks);
    return `<section class="fx-card fx-mapcard crm-map-frame ${ui.expandedMap==='network'?'is-expanded':''}" data-map-frame="network"><div id="fx-network-map" class="fx-map" aria-label="Map of trucks between Johannesburg and the DRC"></div><div class="fx-map-chip"><i class="fx-live"></i>Live network <span>${trucks.length} trucks on road</span></div>${expandButton('network')}</section>`;
  }

  const ROUTE=[[-26.2041,28.0473],[-22.2167,30],[-17.8252,31.0335],[-16.032,28.852],[-15.3875,28.3228],[-12.8024,28.2132],[-12.227,27.806],[-11.664,27.479],[-10.7167,25.4667]];
  function networkMap(s){
    const el=typeof document!=='undefined'&&document.getElementById?document.getElementById('fx-network-map'):null;
    removeMap();
    if(!el) return;
    if(!window.L){el.innerHTML='<div class="fx-map-off">The map needs an internet connection.</div>';return}
    try{
      const map=L.map(el,{zoomControl:false,scrollWheelZoom:false,attributionControl:true});
      L.control.zoom({position:'topright'}).addTo(map);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{className:'fx-tiles',maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);
      const d=arr(s.trucks).find(x=>/delay/i.test(x.status||''));
      const split=d?ROUTE.reduce((best,p,i)=>Math.hypot(p[0]-d.lat,p[1]-d.lng)<Math.hypot(ROUTE[best][0]-d.lat,ROUTE[best][1]-d.lng)?i:best,0):-1;
      if(split>0){
        L.polyline(ROUTE.slice(0,split),{color:'#111110',weight:2.5,opacity:.85}).addTo(map);
        L.polyline(ROUTE.slice(split-1,split+1),{color:'#e0383e',weight:3.5,opacity:.95}).addTo(map);
        L.polyline(ROUTE.slice(split),{color:'#6a3bf5',weight:2.5,opacity:.9,dashArray:'2 7',lineCap:'round'}).addTo(map);
      } else L.polyline(ROUTE,{color:'#111110',weight:2.5,opacity:.85}).addTo(map);
      arr(s.trucks).forEach(tr=>{
        const lat=Number(tr.lat),lng=Number(tr.lng); if(!Number.isFinite(lat)||!Number.isFinite(lng)) return;
        const late=/delay/i.test(tr.status||'');
        const html=late?`<div class="fx-pin-wrap"><i class="fx-pin red"></i><span class="fx-pin-label"><b>${$(tr.id)}</b> ${$(tr.status)} · ${$(short(tr.location))}</span></div>`:`<i class="fx-pin"></i>`;
        L.marker([lat,lng],{icon:L.divIcon({className:'fx-divicon',html,iconSize:[16,16],iconAnchor:[8,8]}),zIndexOffset:late?1000:0}).addTo(map).bindTooltip(`${$(tr.id)} · ${$(tr.location)} · ${$(tr.status)}`);
      });
      if(ui.mapViews.network)map.setView(ui.mapViews.network.center,ui.mapViews.network.zoom);else map.fitBounds(L.latLngBounds(ROUTE).pad(.06));
      ui.map=map;ui.mapKey='network';setTimeout(()=>map.invalidateSize(),60);
    }catch(e){el.innerHTML='<div class="fx-map-off">The map could not be loaded.</div>';console.warn('Map unavailable',e)}
  }

  function renderDashboard(s){
    const clients=arr(s.clients), orders=arr(s.orders), reps=arr(s.reps), trucks=arr(s.trucks), sig=signals(s), t=clockMin(s);
    const on=reps.filter(isOn).length, delivered=reps.reduce((n,r)=>n+Number(r.delivered||0),0), planned=reps.reduce((n,r)=>n+Number(r.planned||0),0);
    const open=orders.filter(o=>!/paid|delivered|invoiced/i.test(o.status||'')), openValue=open.reduce((n,o)=>n+Number(o.value||0),0), moving=orders.filter(o=>/transit|border/i.test(o.status||'')).length;
    const balance=clients.reduce((n,c)=>n+Number(c.balance||0),0), limit=clients.reduce((n,c)=>n+Number(c.creditLimit||0),0);
    const kpis=[
      kpi('Reps on shift',on,on?tag(`${pct(on,reps.length)}%`,'lime'):tag('Pre-shift'),`of ${reps.length} reps in Kinshasa`,'page','Field sales'),
      kpi('Delivered today',delivered,tag(`${pct(delivered,planned)}%`),`of ${planned} planned drops`,'page','Field sales'),
      kpi('Trucks on road',trucks.length,sig.delayed.length?tag(`${sig.delayed.length} delayed`,'red'):tag('On time','lime'),'Johannesburg to the DRC','page','Deliveries'),
      kpi('Orders in progress',open.length,tag(`${moving} moving`),`${compact(openValue)} in flight`,'page','Orders'),
      kpi('Outstanding',compact(balance),tag(`${pct(balance,limit)}% used`),`across ${clients.length} accounts`,'page','Clients'),
      kpi('Need attention',sig.attention,tag('Watching','violet'),`${sig.reps.length} rep${sig.reps.length===1?'':'s'} · ${sig.delayed.length} truck${sig.delayed.length===1?'':'s'}`,'brief')
    ].join('');
    return title(dateLine(s),`${greeting(t)}, Operations`,'Here’s what needs your attention across today’s operation.',`<button class="crm-btn primary" data-act="operations">${icon('map',16)} Open live map</button>`)+
      `<div class="fx-kpis">${kpis}</div>`+
      `<div class="fx-row top">${heroTruck(s)}${brief(s)}</div>`+
      `<div class="fx-row bottom">${networkCard(s)}${fieldTimeline(s)}</div>`+
      `<div class="crm-section">${panel('Recent orders',orderTable(s,orders.slice(0,5)),`<button class="fx-link" data-act="page" data-id="Orders">View all orders ${icon('arrow',15)}</button>`)}</div>`;
  }
  /* ---------- people, fleet and logins: shared pieces ---------- */
  const ROLE_LABEL = {operations:'Manex office',alima:'Alima back office',rep:'Alima rep',client:'Manex customer',shop:'Alima shop'};
  const TEAMS = [['operations','Manex office · full access'],['alima:admin','Alima back office · Admin'],['alima:sales','Alima back office · Sales'],['alima:finance','Alima back office · Finance'],['alima:warehouse','Alima back office · Warehouse']];
  const LANGS = [['fr','Français'],['sw','Kiswahili'],['ln','Lingala'],['en','English'],['pt','Português'],['rw','Kinyarwanda']];
  const ROUTE_STOPS = ['Johannesburg warehouse','Beitbridge border','Near Harare','Chirundu','Near Lusaka','Near Kitwe','Kasumbalesa border','Lubumbashi','Kolwezi'];
  const TRUCK_STATUSES = ['Loading','On time','Clearing','Delayed','Offloading','Local delivery'];
  const PIN_NOTE = 'Give each person their login ID and PIN privately, in person or by phone. PINs are shown only now; if one is lost, reset it from Logins.';
  let ctx = {s:null, api:null, go:()=>{}};
  const accountFor = (s,role,ref) => arr(s.accounts).find(a=>a.role===role&&a.ref===ref);
  const since = iso => { if(!iso) return 'Never'; const m=Math.round((Date.now()-new Date(iso).getTime())/60000); return m<1?'Just now':m<60?`${m} min ago`:m<1440?`${Math.round(m/60)} h ago`:`${Math.round(m/1440)} d ago`; };
  const mini = (act,label,attrs='',cls='') => `<button class="fx-mini ${cls}" data-act="${act}" ${attrs}>${label}</button>`;
  const rowActs = (kind,id) => `<span class="fx-row-acts">${mini(`${kind}-edit`,`${icon('pencil',14)} Edit`,`data-id="${$(id)}"`)}${mini('hide',`${icon('eyeOff',14)} Hide`,`data-kind="${kind}" data-id="${$(id)}"`)}</span>`;
  const loginCell = (s,role,ref) => { const a=accountFor(s,role,ref); return a ? `<span class="crm-pill ${!a.active||a.locked?'red':''}" title="Last sign-in: ${$(since(a.lastLogin))}">${$(a.login)}${!a.active?' · off':a.locked?' · locked':''}</span>` : mini('login-new',`${icon('key',14)} Create login`,`data-role="${role}" data-id="${$(ref)}"`); };
  const hiddenPanel = (heading,items,kind,act='unhide') => items.length ? `<div class="crm-section">${panel(`${heading} (${items.length})`,table(['Name','Details',''],items.map(x=>row([`<strong>${$(x.label)}</strong>`,$(x.detail),mini(act,`${icon('eye',14)} Show again`,`data-kind="${kind}" data-id="${$(x.id)}"`)]))),'<small>Hidden records are kept, never deleted</small>')}</div>` : '';
  const tabs = (key,items) => `<div class="fx-tabs" role="tablist">${items.map(([id,label,n])=>`<button role="tab" aria-selected="${ui[key]===id}" class="${ui[key]===id?'on':''}" data-act="tab" data-key="${key}" data-id="${id}">${label}${n!=null?` <em>${n}</em>`:''}</button>`).join('')}</div>`;

  /* ---------- dialogs (appended to <body>, so live refreshes of the page do not close them) ---------- */
  let dialog = null;
  function closeDialog(){ if(dialog){ dialog.remove(); dialog=null; } }
  function field(f){
    const id=`fx-f-${f.name}`, req=f.required?' required':'';
    if(f.type==='check') return `<label class="fx-check ${f.wide?'wide':''}"><input type="checkbox" name="${f.name}" ${f.value?'checked':''}><span>${f.label}</span></label>`;
    const input = f.type==='select'
      ? `<select id="${id}" name="${f.name}"${req}>${f.options.map(([v,l])=>`<option value="${$(v)}" ${String(v)===String(f.value??'')?'selected':''}>${$(l)}</option>`).join('')}</select>`
      : `<input id="${id}" name="${f.name}" type="${f.type||'text'}" value="${$(f.value??'')}"${f.placeholder?` placeholder="${$(f.placeholder)}"`:''}${f.inputmode?` inputmode="${f.inputmode}"`:''}${f.step?` step="${f.step}"`:''}${req} autocomplete="off">`;
    return `<div class="fx-field ${f.wide?'wide':''}"><label for="${id}">${$(f.label)}${f.optional?' <em>optional</em>':''}</label>${input}${f.hint?`<small>${$(f.hint)}</small>`:''}</div>`;
  }
  function openDialog({title:heading,intro='',fields=[],submit='Save',danger=false,extra='',onSubmit,onOpen}){
    if(typeof document==='undefined'||!document.body) return;
    closeDialog();
    dialog=document.createElement('div'); dialog.className='fx-scrim';
    dialog.innerHTML=`<form class="fx-dialog" role="dialog" aria-modal="true" aria-labelledby="fx-dlg-t" novalidate><div class="fx-dialog-head"><h2 id="fx-dlg-t">${$(heading)}</h2><button type="button" class="fx-x" data-close aria-label="Close">${icon('plus',18)}</button></div>${intro?`<p class="fx-dialog-intro">${intro}</p>`:''}${fields.length?`<div class="fx-fields">${fields.map(field).join('')}</div>`:''}${extra}<p class="fx-error" role="alert"></p><div class="fx-dialog-foot"><button type="button" class="crm-btn" data-close>Cancel</button><button type="submit" class="crm-btn primary ${danger?'danger':''}">${$(submit)}</button></div></form>`;
    document.body.append(dialog);
    const form=dialog.querySelector('form'), err=form.querySelector('.fx-error'), btn=form.querySelector('[type=submit]');
    dialog.addEventListener('mousedown',e=>{ if(e.target===dialog) closeDialog(); });
    dialog.addEventListener('click',e=>{ if(e.target.closest('[data-close]')) closeDialog(); });
    dialog.addEventListener('keydown',e=>{ if(e.key==='Escape') closeDialog(); });
    form.onsubmit=async e=>{
      e.preventDefault(); const v={};
      new FormData(form).forEach((x,k)=>{ v[k]=typeof x==='string'?x.trim():x; });
      form.querySelectorAll('input[type=checkbox]').forEach(c=>{ v[c.name]=c.checked; });
      btn.disabled=true; err.textContent='';
      try { await onSubmit(v,form); } catch(x) { err.textContent=x.message||'Something went wrong.'; btn.disabled=false; }
    };
    if(onOpen) onOpen(form);
    setTimeout(()=>form.querySelector('input:not([type=checkbox]),select,[type=submit]')?.focus(),30);
  }
  const confirmDialog = (heading,intro,submit,run,danger=true) => openDialog({title:heading,intro,submit,danger,onSubmit:run});
  // New PINs are shown once, with copy and a CSV download for handing them out.
  function showPins(heading,rows){
    if(typeof document==='undefined'||!document.body) return;
    closeDialog();
    dialog=document.createElement('div'); dialog.className='fx-scrim';
    const csv='Name,Type,Login ID,PIN\r\n'+rows.map(r=>[r.name,ROLE_LABEL[r.role]||r.role,r.login,r.pin].map(x=>`"${String(x).replace(/"/g,'""')}"`).join(',')).join('\r\n');
    dialog.innerHTML=`<div class="fx-dialog" role="dialog" aria-modal="true" aria-labelledby="fx-dlg-t"><div class="fx-dialog-head"><h2 id="fx-dlg-t">${$(heading)}</h2><button type="button" class="fx-x" data-close aria-label="Close">${icon('plus',18)}</button></div><p class="fx-dialog-intro">${$(PIN_NOTE)}</p><div class="fx-pins">${rows.map(r=>`<div class="fx-pin-row"><div><b>${$(r.name)}</b><small>${$(ROLE_LABEL[r.role]||r.role)}</small></div><div class="fx-cred"><span>Login ID</span><code>${$(r.login)}</code></div><div class="fx-cred"><span>PIN</span><code class="pin">${$(r.pin)}</code></div></div>`).join('')}</div><div class="fx-dialog-foot"><button type="button" class="crm-btn" data-copy>${icon('copy',15)} Copy all</button><button type="button" class="crm-btn" data-csv>${icon('download',15)} Download CSV</button><button type="button" class="crm-btn primary" data-close>Done</button></div></div>`;
    document.body.append(dialog);
    dialog.addEventListener('click',e=>{
      const t=e.target;
      if(t.closest('[data-close]')) closeDialog();
      else if(t.closest('[data-copy]')){ const b=t.closest('[data-copy]'); navigator.clipboard?.writeText(rows.map(r=>`${r.name} · login ${r.login} · PIN ${r.pin}`).join('\n')).then(()=>{ b.textContent='Copied'; },()=>{}); }
      else if(t.closest('[data-csv]')){ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob(['﻿'+csv],{type:'text/csv'})); a.download=`manex-logins-${new Date().toISOString().slice(0,10)}.csv`; document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),5000); }
    });
    dialog.addEventListener('keydown',e=>{ if(e.key==='Escape') closeDialog(); });
    setTimeout(()=>dialog&&dialog.querySelector('.crm-btn.primary')?.focus(),30);
  }
  const finish = (note,patch={}) => { closeDialog(); Object.assign(ui,patch); ui.notice=note; ctx.go(); };
  const pinOrFinish = (r,note,patch) => r.pin ? (Object.assign(ui,patch), ctx.go(), showPins(note,[{name:r.account.name,role:r.account.role,login:r.account.login,pin:r.pin}])) : finish(note,patch);

  /* ---------- forms ---------- */
  function truckForm(t){
    const s=ctx.s, open=arr(s.orders).filter(o=>!/paid|delivered|invoiced/i.test(o.status||'')||o.id===t?.order);
    openDialog({title:t?`Edit truck ${t.id}`:'Add a truck',submit:t?'Save truck':'Add truck',fields:[
      {name:'transporter',label:'Transporter',value:t?.transporter,required:true,placeholder:'e.g. Kivu Transport'},
      {name:'driver',label:'Driver',value:t?.driver,required:true},
      {name:'location',label:'Where is it now?',type:'select',options:ROUTE_STOPS.map(x=>[x,x]),value:t?.location||ROUTE_STOPS[0]},
      {name:'status',label:'Status',type:'select',options:TRUCK_STATUSES.map(x=>[x,x]),value:t?.status||'Loading'},
      {name:'load',label:'Load',value:t?.load,optional:true,placeholder:'Mixed building supplies'},
      {name:'order',label:'Order on board',type:'select',options:[['','None'],...open.map(o=>[o.id,`${o.id} · ${clientName(s,o.clientId)}`])],value:t?.order||''},
      {name:'eta',label:'Estimated arrival',value:t&&t.eta!=='On schedule'?t.eta:'',optional:true,placeholder:'e.g. 18:30 or Fri 6 Dec',wide:true}],
      onSubmit:async v=>{ const r=await ctx.api('truck-save',{truck:{...v,id:t?.id}}); finish(`${t?'Saved':'Added'} truck ${r.id}.`); }});
  }
  function clientForm(c){
    openDialog({title:c?`Edit ${c.name}`:'Add a Manex customer',submit:c?'Save customer':'Add customer',fields:[
      {name:'name',label:'Company name',value:c?.name,required:true,wide:true},
      {name:'city',label:'City',value:c?.city,required:true,placeholder:'e.g. Lubumbashi'},
      {name:'contact',label:'Contact person',value:c?.contact,optional:true},
      {name:'creditLimit',label:'Credit limit (USD)',type:'number',inputmode:'decimal',value:c?.creditLimit??25000,required:true},
      {name:'language',label:'Language',type:'select',options:[['FR','Français'],['EN','English']],value:c?.language||'FR'},
      {name:'status',label:'Status',type:'select',options:[['Active','Active'],['At risk','At risk'],['Quiet for 90 days','Quiet for 90 days']],value:c?.status||'Active'},
      ...(c?[]:[{name:'createLogin',label:'Create a login for this customer’s portal now',type:'check',value:true,wide:true}])],
      onSubmit:async v=>{ const r=await ctx.api('client-save',{client:{...v,id:c?.id},createLogin:!c&&v.createLogin}); pinOrFinish(r,c?`Saved ${v.name}.`:`Added ${v.name}.`,{page:'Clients',client:r.id,order:null}); }});
  }
  function repForm(r){
    openDialog({title:r?`Edit ${r.name}`:'Add an Alima rep',submit:r?'Save rep':'Add rep',fields:[
      {name:'name',label:'Full name',value:r?.name,required:true,wide:true},
      {name:'zone',label:'Zone (commune)',value:r?.zone,required:true,placeholder:'e.g. Gombe'},
      {name:'phone',label:'Phone',type:'tel',value:r?.phone,optional:true,placeholder:'+243 …'},
      {name:'planned',label:'Planned deliveries per day',type:'number',inputmode:'numeric',value:r?.planned??50,required:true},
      ...(r?[]:[{name:'createLogin',label:'Create a login for the rep app now',type:'check',value:true,wide:true}])],
      onSubmit:async v=>{ const x=await ctx.api('rep-save',{rep:{...v,id:r?.id},createLogin:!r&&v.createLogin}); pinOrFinish(x,r?`Saved ${v.name}.`:`Added rep ${x.id} ${v.name}.`,{fieldTab:'reps'}); }});
  }
  function shopForm(c){
    const reps=arr(ctx.s.reps);
    openDialog({title:c?`Edit ${c.shop}`:'Add an Alima shop',submit:c?'Save shop':'Add shop',
      intro:c?'':'The shop signs in to the Alima customer app with its login, or with this WhatsApp number.',
      fields:[
        {name:'shop',label:'Shop name',value:c?.shop,required:true,wide:true},
        {name:'owner',label:'Owner',value:c?.owner,required:true},
        {name:'phone',label:'Owner’s WhatsApp',type:'tel',inputmode:'tel',value:c?.phone?`+243 ${c.phone}`:'',required:true,placeholder:'+243 97 000 0000',hint:'9 digits after +243'},
        {name:'city',label:'City',type:'select',options:[['Kinshasa','Kinshasa'],['Lubumbashi','Lubumbashi']],value:c?.city||'Kinshasa'},
        {name:'commune',label:'Commune and street',value:c?.commune,optional:true,placeholder:'e.g. Gombe, av. du Commerce'},
        ...(c?[]:[{name:'limit',label:'Credit limit (USD)',type:'number',inputmode:'decimal',value:1000,required:true,hint:'Later increases follow the Alima approval rules'}]),
        {name:'lang',label:'Language for messages',type:'select',options:LANGS,value:c?.lang||'fr'},
        {name:'repId',label:'Delivery rep',type:'select',options:[['','No rep yet'],...reps.map(r=>[r.id,`${r.name} · ${r.zone}`])],value:c?.repId||'',wide:!c},
        {name:'lat',label:'GPS latitude',inputmode:'decimal',value:c?.lat??'',optional:true,placeholder:'-4.3217'},
        {name:'lng',label:'GPS longitude',inputmode:'decimal',value:c?.lng??'',optional:true,placeholder:'15.3125'}],
      extra:`<div class="fx-gps"><button type="button" class="crm-btn sm" data-gps>${icon('pin',15)} Use my current location</button><small>Standing in the shop? With a rep and a GPS position, the shop becomes a stop on that rep’s route, so the rep can check in there.</small></div>`+
        (c?'':`<div class="fx-fields">${field({name:'createLogin',label:'Create a login for this shop now',type:'check',value:true,wide:true})}</div>`),
      onOpen:form=>{ form.querySelector('[data-gps]').onclick=()=>{ const err=form.querySelector('.fx-error'); if(!navigator.geolocation){ err.textContent='This device cannot share its location.'; return; }
        navigator.geolocation.getCurrentPosition(p=>{ form.lat.value=p.coords.latitude.toFixed(6); form.lng.value=p.coords.longitude.toFixed(6); err.textContent=''; },()=>{ err.textContent='Location permission was refused.'; },{enableHighAccuracy:true,timeout:10000}); }; },
      onSubmit:async v=>{ const r=await ctx.api('alima-shop-save',{shop:{...v,id:c?.id},createLogin:!c&&v.createLogin}); pinOrFinish(r,c?`Saved ${v.shop}.`:`Added ${v.shop}.`,{fieldTab:'shops'}); }});
  }
  function staffLoginForm(){
    openDialog({title:'Add a staff login',intro:'For people in the Manex office or the Alima back office. Reps, customers and shops get their login from their own row.',fields:[
      {name:'name',label:'Full name',required:true,wide:true},
      {name:'team',label:'Works in',type:'select',options:TEAMS,value:'alima:sales',wide:true},
      {name:'login',label:'Login ID',optional:true,placeholder:'Leave empty to use their first name',wide:true}],
      onSubmit:async v=>{ const [role,alimaRole]=v.team.split(':'); const r=await ctx.api('account-create',{role,alimaRole,name:v.name,login:v.login}); ctx.go(); showPins('Login created',[{name:r.account.name,role,login:r.account.login,pin:r.pin}]); }});
  }
  function missingLogins(s){
    const has=(role,ref)=>!!accountFor(s,role,ref);
    return {shop:s.alimaShops?arr(s.alimaShops).filter(c=>c.active&&!has('shop',c.id)):null, rep:arr(s.reps).filter(r=>!has('rep',r.id)), client:arr(s.clients).filter(c=>!has('client',c.id))};
  }
  function bulkForm(){
    const m=missingLogins(ctx.s), n=k=>m[k]?m[k].length:0;
    if(!n('shop')&&!n('rep')&&!n('client')){ ui.notice='Everyone already has a login.'; ctx.go(); return; }
    openDialog({title:'Create the missing logins',intro:'Each person gets their own login ID and a random 6-digit PIN. You will see the list once, to copy or download.',submit:'Create logins',fields:[
      {name:'shop',label:`Alima shops <b>${n('shop')}</b>${m.shop?'':' · open the Alima portal first'}`,type:'check',value:n('shop')>0,wide:true},
      {name:'rep',label:`Alima reps <b>${n('rep')}</b>`,type:'check',value:n('rep')>0,wide:true},
      {name:'client',label:`Manex customers <b>${n('client')}</b>`,type:'check',value:n('client')>0,wide:true}],
      onSubmit:async v=>{ const roles=['shop','rep','client'].filter(k=>v[k]&&n(k)>0); if(!roles.length) throw new Error('Tick at least one group that is missing logins.');
        const r=await ctx.api('account-bulk',{roles}); ctx.go(); if(r.created.length) showPins(`${r.created.length} login${r.created.length===1?'':'s'} created`,r.created); else finish('Everyone already has a login.'); }});
  }
  async function createLogin(role,ref){ const r=await ctx.api('account-create',{role,ref}); showPins('Login created',[{name:r.account.name,role,login:r.account.login,pin:r.pin}]); }
  const KIND = {truck:'truck',client:'customer',rep:'rep'};
  function confirmHide(kind,id){
    const s=ctx.s, rec=kind==='truck'?arr(s.trucks).find(x=>x.id===id):kind==='client'?arr(s.clients).find(x=>x.id===id):arr(s.reps).find(x=>x.id===id);
    const label=rec?(rec.name||rec.id):id;
    confirmDialog(`Hide ${KIND[kind]} ${label}?`,`It leaves lists, maps and counts but is kept with its history, and you can show it again from the Hidden list.${kind==='truck'?'':' Their login stops working while hidden.'}`,'Hide',async()=>{ await ctx.api('record-hide',{kind,id,hidden:true}); finish(`${label} is hidden.`,kind==='client'?{client:null,page:'Clients'}:{}); });
  }
  function confirmShopHide(id){
    const c=arr(ctx.s.alimaShops).find(x=>x.id===id);
    confirmDialog(`Hide ${c?c.shop:id}?`,'The shop can no longer sign in, and it is taken off its rep’s route. Its orders, invoices and payments stay in Alima.','Hide',async()=>{ await ctx.api('alima-shop-hide',{id,hidden:true}); finish(`${c?c.shop:id} is hidden.`,{fieldTab:'shops'}); });
  }
  function resetPin(accountId){
    const a=arr(ctx.s.accounts).find(x=>x.id===accountId); if(!a) return;
    confirmDialog(`Give ${a.name} a new PIN?`,'The old PIN stops working at once, and a lock from wrong PINs is cleared.','Reset PIN',async()=>{ const r=await ctx.api('account-reset-pin',{accountId}); ctx.go(); showPins('New PIN',[{name:a.name,role:a.role,login:a.login,pin:r.pin}]); },false);
  }
  function toggleLogin(accountId){
    const a=arr(ctx.s.accounts).find(x=>x.id===accountId); if(!a) return;
    if(!a.active){ ctx.api('account-active',{accountId,active:true}).then(()=>finish(`${a.name} can sign in again.`),()=>{}); return; }
    confirmDialog(`Disable ${a.name}’s login?`,'They are signed out at once and cannot sign in until you enable the login again.','Disable',async()=>{ await ctx.api('account-active',{accountId,active:false}); finish(`${a.name}’s login is disabled.`); });
  }

  /* ---------- pages ---------- */
  function renderDeliveries(s){
    const trucks=arr(s.trucks), hid=arr(s.hidden?.trucks);
    return title('Logistics','Deliveries','Track the fleet and the orders on the road.',`<button class="crm-btn" data-act="operations">${icon('map',16)} Live map</button><button class="crm-btn primary" data-act="truck-new">${icon('plus',16)} Add truck</button>`)+
      panel('Fleet overview',table(['Truck','Location','Transporter · driver','Order','ETA','Status',''],trucks.map(t=>row([`<strong>${$(t.id)}</strong>`,$(t.location),`${$(t.transporter)}<br><small>${$(t.driver||'—')}</small>`,$(t.order||'—'),$(t.eta||'—'),badges(t.status),rowActs('truck',t.id)]))),`<small>${trucks.length} trucks</small>`)+
      hiddenPanel('Hidden trucks',hid.map(t=>({id:t.id,label:t.id,detail:`${t.transporter} · ${t.driver||'—'} · ${t.location}`})),'truck');
  }
  function renderClients(s){
    const cs=arr(s.clients).filter(c=>(ui.filter==='all'||String(c.status||'').toLowerCase().includes(ui.filter))&&`${c.id} ${c.name} ${c.city}`.toLowerCase().includes(ui.query.toLowerCase()));
    return title('Relationships','Clients','A clear view of every customer and their account.',`<button class="crm-btn primary" data-act="client-new">${icon('plus',16)} Add customer</button>`)+
      panel('Customer directory',`<div class="crm-toolbar" style="margin-bottom:18px"><input class="crm-search" data-input="search" placeholder="Search clients, city or code" value="${$(ui.query)}"><select class="crm-select" data-input="filter"><option value="all">All customers</option><option value="quiet" ${ui.filter==='quiet'?'selected':''}>Quiet for 90 days</option><option value="risk" ${ui.filter==='risk'?'selected':''}>At risk</option><option value="active" ${ui.filter==='active'?'selected':''}>Active</option></select></div>`+
        table(['Client','City','Contact','Balance','Status','Login'],cs.map(c=>row([`<strong>${$(c.name)}</strong><br><small>${$(c.id)}</small>`,$(c.city),$(c.contact),money(c.balance),badges(c.status),loginCell(s,'client',c.id)],'client',c.id)))+
        (!cs.length?'<div class="crm-empty">No customers match your search.</div>':''),`<small>${cs.length} customers</small>`)+
      hiddenPanel('Hidden customers',arr(s.hidden?.clients).map(c=>({id:c.id,label:c.name,detail:`${c.id} · ${c.city}`})),'client');
  }
  function renderClient(s){
    const c=arr(s.clients).find(x=>x.id===ui.client); if(!c){ui.client=null;return renderClients(s)}
    const orders=relatedOrders(s,c.id); const latest=orders.find(o=>o.id==='MNX-2291')||orders[0]; const acc=accountFor(s,'client',c.id);
    const login=acc?`<div class="crm-info-row"><span>Portal login</span><strong>${$(acc.login)}${!acc.active?' · disabled':acc.locked?' · locked':''}</strong></div><div class="crm-info-row"><span>Last sign-in</span><strong>${$(since(acc.lastLogin))}</strong></div>`:`<div class="crm-info-row"><span>Portal login</span>${mini('login-new',`${icon('key',14)} Create login`,`data-role="client" data-id="${$(c.id)}"`)}</div>`;
    return title('Clients / '+$(c.id),$(c.name),`${$(c.city)} · Customer account`, `<div class="crm-toolbar"><button class="crm-btn" data-act="back-clients">All clients</button><button class="crm-btn" data-act="client-edit" data-id="${$(c.id)}">${icon('pencil',15)} Edit</button><button class="crm-btn" data-act="hide" data-kind="client" data-id="${$(c.id)}">${icon('eyeOff',15)} Hide</button><button class="crm-btn primary" data-act="portal" data-id="${$(c.id)}">View as client</button></div>`)+
      `<div class="crm-grid three">${metric('Outstanding balance',money(c.balance),'Current account')}${metric('Credit available',money(Math.max(0,Number(c.creditLimit||0)-Number(c.balance||0))),'Credit limit '+money(c.creditLimit))}${metric('Open orders',c.openOrders ?? openOrders(s,c.id).length,'Orders in progress')}</div>`+
      `<div class="crm-grid dashboard crm-section"><div>${panel('Orders',orders.length?orderTable(s,orders):'<div class="crm-empty">No orders yet.</div>')}<div class="crm-section">${panel('Activity timeline',`<div class="crm-activity"><i>✓</i><div><strong>${latest?$(latest.id)+' · '+$(latest.status):'Account active'}</strong>Latest order status</div></div><div class="crm-activity"><i>◷</i><div><strong>Customer account reviewed</strong>Demo account activity</div></div>`)}</div></div><div>${panel('Client details',`<div class="crm-detail-top"><div class="crm-company-icon">${$(c.name?.[0]||'M')}</div><div><h2>${$(c.name)}</h2><span class="crm-muted">${$(c.id)}</span></div></div><hr class="crm-divider"><div class="crm-info-row"><span>Contact</span><strong>${$(c.contact||'—')}</strong></div><div class="crm-info-row"><span>City</span><strong>${$(c.city)}</strong></div><div class="crm-info-row"><span>Account status</span>${badges(c.status)}</div><div class="crm-info-row"><span>Language</span><strong>${$(c.language||'FR')}</strong></div>${login}<hr class="crm-divider"><button class="crm-btn" data-act="download" data-id="${$(c.id)}">Download statement</button>`)}</div></div>`;
  }
  function renderField(s){
    ui.fieldTab = ui.fieldTab || 'reps';
    const shops=s.alimaShops, reps=arr(s.reps), repName=id=>(reps.find(r=>r.id===id)||{}).name;
    const head=title('Alima','Field sales','Reps, the shops they deliver to, and their logins.',ui.fieldTab==='reps'?`<button class="crm-btn" data-act="operations">${icon('map',16)} Live map</button><button class="crm-btn primary" data-act="rep-new">${icon('plus',16)} Add rep</button>`:`<button class="crm-btn" data-act="alima">${icon('store',16)} Alima portal</button><button class="crm-btn primary" data-act="shop-new" ${shops?'':'disabled'}>${icon('plus',16)} Add shop</button>`)+
      tabs('fieldTab',[['reps','Reps',reps.length],['shops','Alima shops',shops?shops.filter(x=>x.active).length:null]]);
    if(ui.fieldTab==='reps') return head+panel('Representatives',table(['Rep','Zone','Clock-in','Delivered','Remaining','Status','Login',''],reps.map(r=>row([`<strong>${$(r.name)}</strong><br><small>${$(r.id)}${r.phone?' · '+$(r.phone):''}</small>`,$(r.zone),$(r.clockIn||'—'),`${$(r.delivered)} / ${$(r.planned)}`,$(r.remaining),badges(r.status),loginCell(s,'rep',r.id),rowActs('rep',r.id)]))),`<small>${reps.length} reps</small>`)+
      hiddenPanel('Hidden reps',arr(s.hidden?.reps).map(r=>({id:r.id,label:r.name,detail:`Rep ${r.id} · ${r.zone}`})),'rep');
    if(!shops) return head+panel('Alima shops','<div class="crm-empty">The Alima shops load the first time the Alima portal opens. Open it once from the sidebar, then come back.</div>');
    const live=shops.filter(x=>x.active), off=shops.filter(x=>!x.active);
    return head+panel('Shops',table(['Shop','City','Owner · WhatsApp','Delivery rep','On route','Login',''],live.map(c=>row([`<strong>${$(c.shop)}</strong><br><small>${$(c.id)}</small>`,`${$(c.city)}<br><small>${$(c.commune||'')}</small>`,`${$(c.owner)}<br><small>+243 ${$(c.phone||'')}</small>`,$(repName(c.repId)||'—'),c.repId&&c.lat!=null?badges('GPS set'):'<small>No GPS</small>',loginCell(s,'shop',c.id),`<span class="fx-row-acts">${mini('shop-edit',`${icon('pencil',14)} Edit`,`data-id="${$(c.id)}"`)}${mini('shop-hide',`${icon('eyeOff',14)} Hide`,`data-id="${$(c.id)}"`)}</span>`]))),`<small>${live.length} active shops</small>`)+
      hiddenPanel('Hidden shops',off.map(c=>({id:c.id,label:c.shop,detail:`${c.id} · ${c.city}`})),'shop','shop-show');
  }
  function renderLogins(s){
    const all=arr(s.accounts), day=Date.now()-864e5, m=missingLogins(s), missing=(m.shop?m.shop.length:0)+m.rep.length+m.client.length;
    const q=(ui.accQuery||'').toLowerCase(), role=ui.accRole||'all';
    const list=all.filter(a=>(role==='all'||a.role===role)&&`${a.name} ${a.login} ${ROLE_LABEL[a.role]}`.toLowerCase().includes(q)).sort((a,b)=>String(b.lastLogin||'').localeCompare(String(a.lastLogin||''))||a.name.localeCompare(b.name));
    const status=a=>!a.active?badges('Disabled'):a.locked?'<span class="crm-pill red">Locked</span>':a.lastLogin?badges('Active'):'<span class="crm-pill gray">Never signed in</span>';
    const kpis=[kpi('Logins',all.filter(a=>a.active).length,tag(`${all.length} total`),'one per person'),kpi('Signed in today',all.filter(a=>a.lastLogin&&new Date(a.lastLogin).getTime()>day).length,'', 'in the last 24 hours'),kpi('Never signed in',all.filter(a=>a.active&&!a.lastLogin).length,'','have not used it yet'),kpi('Locked',all.filter(a=>a.locked).length,all.some(a=>a.locked)?tag('Reset PIN','red'):'','after 5 wrong PINs'),kpi('Disabled',all.filter(a=>!a.active).length,'','cannot sign in'),kpi('Missing logins',missing,missing?tag('Create','violet'):tag('None','lime'),'people without a login','login-bulk')].join('');
    const rows=list.map(a=>row([`<strong>${$(a.name)}</strong>`,`${$(ROLE_LABEL[a.role]||a.role)}${a.alimaRole?` <small>· ${$(a.alimaRole)}</small>`:''}`,`<code class="fx-code">${$(a.login)}</code>`,`${$(since(a.lastLogin))}<br><small>${a.logins} sign-in${a.logins===1?'':'s'}</small>`,status(a),`<span class="fx-row-acts">${mini('login-reset',`${icon('key',14)} Reset PIN`,`data-id="${$(a.id)}"`)}${mini('login-toggle',a.active?`${icon('lock',14)} Disable`:`${icon('check',14)} Enable`,`data-id="${$(a.id)}"`)}</span>`]));
    const log=arr(s.audit).slice(0,25);
    return title('Administration','Logins & activity','Every person signs in with their own login ID and PIN. Each sign-in is tracked here.',`<button class="crm-btn" data-act="login-staff">${icon('plus',16)} Add staff login</button><button class="crm-btn primary" data-act="login-bulk">${icon('key',16)} Create missing logins${missing?` (${missing})`:''}</button>`)+
      `<div class="fx-kpis">${kpis}</div>`+
      panel('Logins',`<div class="crm-toolbar" style="margin-bottom:14px"><input class="crm-search" data-input="acc-search" placeholder="Search name or login ID" value="${$(ui.accQuery||'')}"><select class="crm-select" data-input="acc-role"><option value="all">Everyone</option>${Object.entries(ROLE_LABEL).map(([k,l])=>`<option value="${k}" ${role===k?'selected':''}>${l}</option>`).join('')}</select></div>`+table(['Person','Type','Login ID','Last sign-in','Status',''],rows)+(!list.length?'<div class="crm-empty">No logins match.</div>':''),`<small>${list.length} of ${all.length}</small>`)+
      `<div class="crm-grid two crm-section">${panel('Activity log',log.length?table(['Time','Activity'],log.map(a=>row([$(a.time||'—'),$(a.text||'Activity')]))):'<div class="crm-empty">No activity recorded yet.</div>','<small>Newest first · demo clock time</small>')}${panel('Integrations',`<div class="crm-info-row"><span><strong>Microsoft Dynamics 365 Business Central</strong><br><small>Connection planned after discovery</small></span>${badges('Planned')}</div><div class="crm-info-row"><span><strong>WhatsApp, email, Zoho (Alima)</strong><br><small>Simulated in this demo</small></span>${badges('Planned')}</div>`)}</div>`;
  }

  /* ---------- revenue ---------- */
  const MANEX_C = '#6a3bf5', ALIMA_C = '#6b9a00';   // validated pair (dataviz validator: all checks pass on #f5f5f2)
  function revenueData(s){
    const months={}, mo=k=>months[k]=months[k]||{manex:0,alima:0,parcels:0,collected:0};
    const earned=/delivered|invoiced|paid/i, booked=/confirmed|transit|border/i;
    const byClient={};
    arr(s.orders).forEach(o=>{ const k=String(o.date||'').slice(0,7), v=Number(o.value||0); if(!/^\d{4}-\d{2}$/.test(k)) return;
      if(earned.test(o.status||'')){ mo(k).manex+=v; byClient[o.clientId]=(byClient[o.clientId]||0)+v; }
      if(/paid/i.test(o.status||'')) mo(k).collected+=v; });
    const ar=s.alimaRevenue;
    if(ar) Object.entries(ar.months||{}).forEach(([k,v])=>{ if(!/^\d{4}-\d{2}$/.test(k)) return; mo(k).alima+=v.orders; mo(k).parcels+=v.parcels; mo(k).collected+=v.collected; });
    const keys=Object.keys(months).sort(); let range=[];
    if(keys.length){ let [y,m]=keys[0].split('-').map(Number); const [ly,lm]=keys[keys.length-1].split('-').map(Number);
      while(y<ly||(y===ly&&m<=lm)){ range.push(`${y}-${String(m).padStart(2,'0')}`); m++; if(m>12){m=1;y++;} } range=range.slice(-12); }
    const rows=range.map(k=>({k,...(months[k]||{manex:0,alima:0,parcels:0,collected:0})})).map(r=>({...r,alimaAll:r.alima+r.parcels,total:r.manex+r.alima+r.parcels}));
    const sum=f=>rows.reduce((n,r)=>n+r[f],0);
    const manexPipe=arr(s.orders).filter(o=>booked.test(o.status||'')).reduce((n,o)=>n+Number(o.value||0),0);
    const manexOut=arr(s.clients).reduce((n,c)=>n+Number(c.balance||0),0), alimaOut=ar?arr(ar.shops).reduce((n,x)=>n+x.outstanding,0):0;
    return {rows,manex:sum('manex'),alima:sum('alimaAll'),total:sum('total'),collected:sum('collected'),outstanding:manexOut+alimaOut,manexOut,alimaOut,pipeline:manexPipe+(ar?ar.pipeline:0),
      topClients:Object.entries(byClient).map(([id,v])=>({id,name:clientName(s,id),v})).sort((a,b)=>b.v-a.v).slice(0,6),
      topShops:ar?arr(ar.shops).map(x=>({...x,v:x.orders+x.parcels})).sort((a,b)=>b.v-a.v).slice(0,6):null};
  }
  const monthLabel = (k,long) => { const d=new Date(`${k}-01T12:00:00`); return d.toLocaleDateString('en-US',long?{month:'long',year:'numeric'}:{month:'short'}); };
  function revenueChart(d){
    const top=Math.max(1,...d.rows.map(r=>r.total)), mag=Math.pow(10,Math.floor(Math.log10(top/3))), step=[1,2,2.5,5,10].map(x=>x*mag).find(x=>top/x<=4)||mag*10, max=Math.ceil(top/step)*step;
    const ticks=Array.from({length:Math.round(max/step)+1},(_,i)=>i*step);
    const best=d.rows.reduce((b,r)=>r.total>b.total?r:b,d.rows[0]), last=d.rows[d.rows.length-1];
    const cols=d.rows.map(r=>{ const h=r.total/max*100, label=r===best||r===last;
      return `<div class="fx-rev-col" tabindex="0" aria-label="${monthLabel(r.k,true)}: Manex ${money(r.manex)}, Alima ${money(r.alimaAll)}, total ${money(r.total)}">
        <div class="fx-rev-stack" style="height:${h}%">${label&&r.total?`<span class="fx-rev-val">${compact(r.total)}</span>`:''}${r.alimaAll?`<span class="fx-seg" style="flex:${r.alimaAll};background:${ALIMA_C}"></span>`:''}${r.manex?`<span class="fx-seg" style="flex:${r.manex};background:${MANEX_C}"></span>`:''}</div>
        <span class="fx-rev-x">${monthLabel(r.k)}</span>
        <div class="fx-tip" role="tooltip"><b>${monthLabel(r.k,true)}</b><span><i style="background:${MANEX_C}"></i>Manex<em>${money(r.manex)}</em></span><span><i style="background:${ALIMA_C}"></i>Alima<em>${money(r.alimaAll)}</em></span><span class="tot">Total<em>${money(r.total)}</em></span></div></div>`; }).join('');
    return `<div class="fx-legend"><span><i style="background:${MANEX_C}"></i>Manex orders <b>${money(d.manex)}</b></span><span><i style="background:${ALIMA_C}"></i>Alima orders + parcels <b>${money(d.alima)}</b></span></div>
      <div class="fx-rev" role="img" aria-label="Revenue by month, Manex and Alima. The table below lists the same figures."><div class="fx-rev-axis">${ticks.map(t=>`<span style="bottom:${t/max*100}%">${t?compact(t):'$0'}</span>`).join('')}</div><div class="fx-rev-plot">${ticks.map(t=>`<i class="fx-rev-grid" style="bottom:${t/max*100}%"></i>`).join('')}<div class="fx-rev-cols">${cols}</div></div></div>`;
  }
  function renderRevenue(s){
    const d=revenueData(s);
    if(!d.rows.length) return title('Finance','Revenue','What Manex and Alima earn, collect and are owed.')+panel('Revenue','<div class="crm-empty">No invoiced orders yet.</div>');
    const span=`${monthLabel(d.rows[0].k)} – ${monthLabel(d.rows[d.rows.length-1].k,true)}`;
    const kpis=[kpi('Revenue',compact(d.total),'',span),kpi('Manex',compact(d.manex),tag(`${pct(d.manex,d.total)}%`),'delivered, invoiced or paid'),kpi('Alima',compact(d.alima),tag(`${pct(d.alima,d.total)}%`),s.alimaRevenue?'invoiced orders + parcels':'opens with the Alima portal'),kpi('Collected',compact(d.collected),tag(`${pct(d.collected,d.total)}%`,'lime'),'paid in the period'),kpi('Outstanding',compact(d.outstanding),tag('Owed','red'),'Manex + Alima balances'),kpi('Pipeline',compact(d.pipeline),tag('Booked','violet'),'confirmed, not yet invoiced')].join('');
    const t=d.rows.map(r=>row([`<strong>${monthLabel(r.k,true)}</strong>`,money(r.manex),money(r.alima),money(r.parcels),`<strong>${money(r.total)}</strong>`,money(r.collected)]));
    t.push(row(['<strong>Total</strong>',`<strong>${money(d.manex)}</strong>`,`<strong>${money(d.rows.reduce((n,r)=>n+r.alima,0))}</strong>`,`<strong>${money(d.rows.reduce((n,r)=>n+r.parcels,0))}</strong>`,`<strong>${money(d.total)}</strong>`,`<strong>${money(d.collected)}</strong>`]));
    return title('Finance','Revenue','What Manex and Alima earn, collect and are owed.')+`<div class="fx-kpis">${kpis}</div>`+
      panel('Revenue by month',revenueChart(d),'<small>Hover a month for details</small>')+
      `<div class="crm-section">${panel('Monthly breakdown',table(['Month','Manex','Alima orders','Alima parcels','Total','Collected'],t))}</div>`+
      `<div class="crm-grid two crm-section">${panel('Top Manex customers',table(['Customer','Revenue'],d.topClients.map(x=>row([`<strong>${$(x.name)}</strong>`,money(x.v)],'client',x.id))),'<small>Delivered, invoiced or paid</small>')}${panel('Top Alima shops',d.topShops?table(['Shop','Revenue','Collected','Outstanding'],d.topShops.map(x=>row([`<strong>${$(x.name)}</strong>`,money(x.v),money(x.collected),x.outstanding?`<strong>${money(x.outstanding)}</strong>`:money(0)]))):'<div class="crm-empty">Open the Alima portal once to load its figures.</div>','<small>Orders + parcels</small>')}</div>`+
      `<p class="fx-footnote">How this is counted. <b>Manex:</b> order value in the month the order was placed, once it is delivered, invoiced or paid; collected = paid orders; outstanding = customer balances. <b>Alima:</b> orders are invoiced when the truck departs and parcels when they are weighed at the depot; collected = approved payments; outstanding = invoices on account not yet paid. Pipeline = orders confirmed but not yet invoiced. All figures are demo data in USD.</p>`;
  }
  function renderOrders(s){return title('Order management','Orders','Follow every order from confirmation to delivery.')+panel('All orders',orderTable(s,arr(s.orders)),`<small>${arr(s.orders).length} orders</small>`)}
  function renderOrder(s){
    const o=arr(s.orders).find(x=>x.id===ui.order);if(!o){ui.order=null;return renderOrders(s)}
    const truck=arr(s.trucks).find(t=>t.id===o.truckId);const special=o.id==='MNX-2291';
    const proc=steps.map((name,i)=>{const record=arr(o.procedure)[i]||{};const state=record.status||'Upcoming';const complete=/complete|done/i.test(state);const current=/progress/i.test(state);return `<div class="crm-step ${current?'current':complete?'':'pending'}"><div class="crm-step-icon">${complete?'✓':i+1}</div><div><strong>${$(record.name||name)}</strong><small>${$(record.owner||owners[i])} · ${$(state)}${current&&special?' · Kasumbalesa':''}</small></div></div>`}).join('');
    return title('Orders / '+$(o.id),$(o.id),`${$(clientName(s,o.clientId))} · ${$(o.date || 'Order details')}`,`<button class="crm-btn" data-act="back-orders">All orders</button>`)+
      `<div class="crm-grid three">${metric('Order value',money(o.value),'Total order value')}${metric('Status',$(o.status),'Latest update')}${metric('Assigned truck',$(o.truckId||'—'),truck?$(truck.transporter):'No truck assigned')}</div>`+
      `<div class="crm-grid dashboard crm-section"><div>${panel('Procedure checklist',`<div class="crm-timeline">${proc}</div>`,`<small>${special?'Step 7 of 9':'Order procedure'}</small>`)}</div><div>${panel('Shipment',`<div class="crm-info-row"><span>Current location</span><strong>${$(truck?.location||'Awaiting dispatch')}</strong></div><div class="crm-info-row"><span>Transporter</span><strong>${$(truck?.transporter||'—')}</strong></div><div class="crm-info-row"><span>Estimated arrival</span><strong>${$(truck?.eta||'—')}</strong></div><div class="crm-info-row"><span>Customer</span><strong>${$(clientName(s,o.clientId))}</strong></div><hr class="crm-divider"><button class="crm-btn" data-act="page" data-id="Deliveries">View deliveries</button>`)}<div class="crm-section">${panel('Items',`<div class="crm-muted">${arr(o.items).length?arr(o.items).map(x=>`<div class="crm-info-row"><span>${$(typeof x==='string'?x:x.name||x.product||'Product')}</span><strong>${$(typeof x==='string'?'':x.quantity||x.qty||'')}</strong></div>`).join(''):'Order contents available in the customer account.'}</div>`)}</div></div></div>`;
  }
  function renderStock(s){return title('Inventory','Stock in & out','Track inventory across warehouses and shipments.')+panel('Inventory overview',table(['Product','Warehouse','On hand','Incoming','Outgoing','Status'],arr(s.stock).map(x=>row([`<strong>${$(x.product)}</strong>`,$(x.warehouse),$(x.onHand),$(x.incoming),$(x.outgoing),badges(Number(x.onHand)<30?'Low stock':'In stock')]))))}
  function renderPipeline(s){const stages=['New lead','Contacted','Quote sent','Negotiating','Won','Lost'];return title('Sales','Pipeline','Move opportunities through the sales process.')+`<div class="crm-columns">${stages.map(stage=>{const deals=arr(s.deals).filter(d=>d.stage===stage);return `<div class="crm-column" data-stage="${$(stage)}"><div class="crm-column-head"><span>${$(stage)}</span><span>${deals.length}</span></div>${deals.map(d=>`<div class="crm-deal" draggable="true" data-deal="${$(d.id)}"><strong>${$(d.name||clientName(s,d.clientId))}</strong><p>${money(d.value)} · ${$(d.owner)}</p><p>${$(d.nextStep||'Follow up')} · <span class="nowrap">${$(d.due||'')}</span></p><select aria-label="Move deal ${$(d.name)}" data-input="deal" data-id="${$(d.id)}">${stages.map(x=>`<option ${x===stage?'selected':''}>${$(x)}</option>`).join('')}</select></div>`).join('')}</div>`}).join('')}</div>`}
  function renderReports(s){const clients=arr(s.clients),reps=arr(s.reps),trucks=arr(s.trucks);return title('Insights','Reports','A snapshot of the demo portfolio and field activity.')+`<div class="crm-grid three">${metric('Customer accounts',clients.length,'Across the network')}${metric('Deliveries completed',reps.reduce((n,r)=>n+Number(r.delivered||0),0),'Current demo day')}${metric('Trucks delayed',trucks.filter(t=>/delay/i.test(t.status||'')).length,'Require attention')}</div><div class="crm-grid two crm-section">${panel('Customer balances',table(['Client','City','Balance'],clients.slice().sort((a,b)=>Number(b.balance)-Number(a.balance)).slice(0,6).map(c=>row([`<strong>${$(c.name)}</strong>`,$(c.city),money(c.balance)],'client',c.id))))}${panel('Rep performance',table(['Representative','Zone','Delivered'],reps.slice().sort((a,b)=>Number(b.delivered)-Number(a.delivered)).slice(0,6).map(r=>row([`<strong>${$(r.name)}</strong>`,$(r.zone),`${$(r.delivered)} / ${$(r.planned)}`]))))}</div>`}
  function body(s){if(ui.client)return renderClient(s);if(ui.order)return renderOrder(s);switch(ui.page){case 'Clients':return renderClients(s);case 'Orders':return renderOrders(s);case 'Deliveries':return renderDeliveries(s);case 'Stock':return renderStock(s);case 'Pipeline':return renderPipeline(s);case 'Field sales':return renderField(s);case 'Reports':return renderReports(s);case 'Revenue':return renderRevenue(s);case 'Logins':case 'Settings':return renderLogins(s);default:return renderDashboard(s)}}
  function downloadStatement(c,orders){
    const clean = t => String(t).replace(/[^\x20-\x7e]/g,'?').replace(/[\\()]/g,'\\$&');
    const lines=['MANEX - CUSTOMER STATEMENT','Demo data - November 2026',c.name||'',`Account: ${c.id||''}`,`Outstanding balance: ${money(c.balance)}`,'','Recent orders:',...orders.slice(0,12).map(o=>`${o.id}  ${o.status}  ${money(o.value)}`)];
    const stream='BT /F1 12 Tf 50 790 Td 18 TL '+lines.map((l,i)=>(i?'T* ':'')+'('+clean(l)+') Tj').join(' ')+' ET';
    const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`];
    let pdf='%PDF-1.4\n', offsets=[0];objects.forEach((obj,i)=>{offsets.push(pdf.length);pdf+=`${i+1} 0 obj\n${obj}\nendobj\n`});const xref=pdf.length;pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'}));a.download=`${c.id||'customer'}-statement-nov-2026.pdf`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  function mapInto(id, truck){const el=document.getElementById(id);if(!el)return;const valid=truck && truck.lat!=null && truck.lng!=null && Number.isFinite(Number(truck.lat)) && Number.isFinite(Number(truck.lng));if(!valid){el.textContent='Location is not currently available.';return}if(!window.L){el.textContent='Map is unavailable. Location: '+(truck.location||'—');return}try{const coords=[Number(truck.lat),Number(truck.lng)],key=id==='shop-map'?'shop':'portal',saved=ui.mapViews[key];const map=L.map(id,{scrollWheelZoom:false,zoomControl:true}).setView(saved?.center||coords,saved?.zoom??(id==='shop-map'?13:6));ui.map=map;ui.mapKey=key;L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{className:'fx-tiles',maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);L.marker(coords,{icon:L.divIcon({className:'fx-divicon',html:'<i class="fx-pin violet"></i>',iconSize:[16,16],iconAnchor:[8,8]})}).addTo(map).bindPopup(`${$(truck.id)} · ${$(truck.location)}`);setTimeout(()=>map.invalidateSize(),100)}catch(e){el.textContent='Map is unavailable.';console.warn('Map unavailable',e)}}
  // Shell integration: the app shell owns the icon rail and asks the CRM which page is open.
  window.crmSignals=signals;
  window.crmPage=()=>ui.page;
  window.crmGo=page=>{ui.page=page;ui.client=null;ui.order=null;ui.query='';ui.filter='all';ui.notice='';};
  if(typeof document!=='undefined'&&typeof document.addEventListener==='function'&&!window.__fxSearchKey){window.__fxSearchKey=true;document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){const input=document.querySelector('[data-input="global"]');if(input){e.preventDefault();input.focus();input.select();}}});}
  window.renderCRM=function(root,s,api){
    rememberMap();
    cur=s;
    const isDashboard=ui.page==='Dashboard'&&!ui.client&&!ui.order;
    const mapId=isDashboard?'network':null;
    if(ui.expandedMap!==mapId){ui.expandedMap=null;expandedRoot=null;}
    root.innerHTML=`<div class="crm-shell"><div class="crm-content ${isDashboard?'is-dashboard':''}">${ui.notice?`<div class="crm-inline-message" role="status">${icon('check',15)}${$(ui.notice)}</div>`:''}${body(s)}</div></div>`;
    if(isDashboard) networkMap(s); else removeMap();
    if(mapId)bindMapExpansion(root,mapId);
    const refresh=()=>window.renderCRM(root,s,api);
    const go=()=>typeof window.navigate==='function'?window.navigate('crm'):refresh();
    ctx={s,api,go};
    root.onkeydown=e=>{const el=e.target;if(el?.dataset?.input!=='global'||e.key!=='Enter')return;e.preventDefault();const q=String(el.value||'').trim(),lq=q.toLowerCase();if(!q)return;ui.notice='';
      const o=arr(s.orders).find(x=>x.id.toLowerCase()===lq);if(o){ui.page='Orders';ui.order=o.id;ui.client=null;return go();}
      const c=arr(s.clients).find(x=>x.id.toLowerCase()===lq);if(c){ui.page='Clients';ui.client=c.id;ui.order=null;return go();}
      const tr=arr(s.trucks).find(x=>x.id.toLowerCase()===lq);if(tr){const to=arr(s.orders).find(x=>x.id===tr.order);if(to){ui.page='Orders';ui.order=to.id;ui.client=null;}else{ui.page='Deliveries';ui.order=null;ui.client=null;}return go();}
      ui.page='Clients';ui.client=null;ui.order=null;ui.filter='all';ui.query=q;go();};
    root.onclick=async e=>{const el=e.target.closest('[data-act]');if(!el)return;const act=el.dataset.act,id=el.dataset.id;ui.notice='';
      if(act==='page'){ui.page=id;ui.client=null;ui.order=null;ui.query='';ui.filter='all';go()}
      else if(act==='client'){ui.page='Clients';ui.client=id;ui.order=null;go()}
      else if(act==='order'){ui.page='Orders';ui.order=id;ui.client=null;go()}
      else if(act==='back-clients'){ui.client=null;ui.page='Clients';go()}
      else if(act==='back-orders'){ui.order=null;ui.page='Orders';go()}
      else if(act==='portal'){if(window.openPortal)await window.openPortal(id);else window.navigate?.('portal')}
      else if(act==='operations'){window.navigate?.('operations')}
      else if(act==='alima'){window.navigate?.('alima')}
      else if(act==='tab'){ui[el.dataset.key]=id;refresh()}
      else if(act==='truck-new')truckForm(); else if(act==='truck-edit')truckForm(arr(s.trucks).find(x=>x.id===id));
      else if(act==='client-new')clientForm(); else if(act==='client-edit')clientForm(arr(s.clients).find(x=>x.id===id));
      else if(act==='rep-new')repForm(); else if(act==='rep-edit')repForm(arr(s.reps).find(x=>x.id===id));
      else if(act==='shop-new')shopForm(); else if(act==='shop-edit')shopForm(arr(s.alimaShops).find(x=>x.id===id));
      else if(act==='hide')confirmHide(el.dataset.kind,id); else if(act==='shop-hide')confirmShopHide(id);
      else if(act==='unhide'){try{await api('record-hide',{kind:el.dataset.kind,id,hidden:false});ui.notice='Shown again.';go();}catch{}}
      else if(act==='shop-show'){try{await api('alima-shop-hide',{id,hidden:false});ui.notice='Shop shown again.';go();}catch{}}
      else if(act==='login-new'){try{await createLogin(el.dataset.role,id);}catch{}}
      else if(act==='login-staff')staffLoginForm(); else if(act==='login-bulk')bulkForm();
      else if(act==='login-reset')resetPin(id); else if(act==='login-toggle')toggleLogin(id);
      else if(act==='download'){const c=arr(s.clients).find(x=>x.id===id);if(c)downloadStatement(c,relatedOrders(s,id))}
      else if(act==='brief'){const b=typeof document!=='undefined'&&document.getElementById?document.getElementById('fx-brief'):null;if(b&&isDashboard){b.scrollIntoView({behavior:'smooth',block:'center'});b.classList.remove('fx-pulse');void b.offsetWidth;b.classList.add('fx-pulse');}else{ui.page='Dashboard';ui.client=null;ui.order=null;go();}}
      else if(act==='quiet'){ui.page='Clients';ui.client=null;ui.order=null;ui.query='';ui.filter='quiet';go()}
      else if(act==='ping-flagged'){const targets=signals(s).reps;if(!targets.length)return;el.disabled=true;let sent=0;for(const r of targets){try{await api('ping',{repId:r.id,text:`${String(r.name).split(' ')[0]}, the office flagged “${r.status}”. Is everything OK?`});sent++;}catch{break;}}ui.notice=sent?`Check-in message sent to ${sent} rep${sent===1?'':'s'}. Replies appear in the live operations feed.`:'';go();}};
    root.onchange=async e=>{const el=e.target;if(el.dataset.input==='filter'){ui.filter=el.value;refresh()}if(el.dataset.input==='acc-role'){ui.accRole=el.value;refresh()}if(el.dataset.input==='deal'){await api('pipeline',{dealId:el.dataset.id,stage:el.value})}};
    root.oninput=e=>{const k=e.target.dataset.input;if(k==='search'||k==='acc-search'){if(k==='search')ui.query=e.target.value;else ui.accQuery=e.target.value;const at=e.target.selectionStart;refresh();const input=root.querySelector(`[data-input="${k}"]`);input?.focus();input?.setSelectionRange(at,at)}};
    root.ondragstart=e=>{const el=e.target.closest('[data-deal]');if(el)e.dataTransfer.setData('text/plain',el.dataset.deal)};
    root.ondragover=e=>{if(e.target.closest('[data-stage]'))e.preventDefault()};root.ondrop=async e=>{const col=e.target.closest('[data-stage]');if(col){e.preventDefault();await api('pipeline',{dealId:e.dataTransfer.getData('text/plain'),stage:col.dataset.stage})}};
  };
  window.renderPortal=function(root,s,api){
    rememberMap(); removeMap();
    cur=null;
    const c=s.client||arr(s.clients)[0]||{};const orders=arr(s.orders);
    const trackedOrder=orders.find(o=>o.truckId && !/paid|delivered|invoiced/i.test(o.status||'')) || orders.find(o=>o.truckId);
    const truck=arr(s.trucks).find(t=>t.id===trackedOrder?.truckId);
    const lang=(ui.language||c.language||'FR').toUpperCase().startsWith('FR')?'FR':'EN';
    const tr=(fr,en)=>lang==='FR'?fr:en;
    if(ui.portal!=='Track'||!truck){ui.expandedMap=null;expandedRoot=null;}
    const tabs=[['Home',tr('Accueil','Home')],['Orders',tr('Mes commandes','My orders')],['Track',tr('Suivi','Track')],['Statements',tr('Relevés','Statements')],['Updates',tr('Actualités','Updates')]];
    const status=x=>{if(lang==='EN')return x;if(/border/i.test(x||''))return 'À la frontière';if(/transit/i.test(x||''))return 'En transit';if(/deliver/i.test(x||''))return 'Livrée';if(/confirm/i.test(x||''))return 'Confirmée';return x||'En cours'};
    let content='';
    if(ui.portal==='Home'){
      content=`<div class="portal-hero"><p>${tr('BIENVENUE','WELCOME BACK')}</p><h1>${$(c.name||'Manex')}</h1><p>${tr('Votre espace client, en un coup d’œil.','Your account, all in one place.')}</p><div class="crm-grid three"><div><div class="crm-metric-label">${tr('Solde restant','Outstanding balance')}</div><div class="crm-metric-value">${money(c.balance)}</div></div><div><div class="crm-metric-label">${tr('Crédit disponible','Available credit')}</div><div class="crm-metric-value">${money(Math.max(0,Number(c.creditLimit||0)-Number(c.balance||0)))}</div></div><div><div class="crm-metric-label">${tr('Commandes en cours','Open orders')}</div><div class="crm-metric-value">${c.openOrders??orders.length}</div></div></div></div><div class="portal-notice crm-section"><div><strong>${truck?tr('Votre livraison est en route','Your delivery is on its way'):tr('Suivi de livraison','Delivery tracking')}</strong>${truck?`${$(trackedOrder.id)} · ${$(truck.location)} · ETA ${$(truck.eta||'—')}`:tr('Aucune livraison à suivre pour le moment.','No delivery is available to track yet.')}</div><button class="crm-btn" data-pact="tab" data-id="Track">${tr('Suivre','Track')}</button></div><div class="crm-section">${panel(tr('Commandes récentes','Recent orders'),table([tr('Commande','Order'),tr('Date','Date'),tr('Statut','Status'),tr('Montant','Value')],orders.slice(0,5).map(o=>row([`<strong>${$(o.id)}</strong>`,$(o.date),badges(status(o.status)),money(o.value)]))),`<button class="crm-btn text" data-pact="tab" data-id="Orders">${tr('Tout voir','View all')}</button>`)}</div>`;
    }else if(ui.portal==='Orders'){
      content=title(tr('VOTRE COMPTE','YOUR ACCOUNT'),tr('Mes commandes','My orders'),tr('Retrouvez vos commandes et leur statut.','View your orders and their current status.'))+panel(tr('Toutes les commandes','All orders'),table([tr('Commande','Order'),tr('Date','Date'),tr('Statut','Status'),tr('Montant','Value')],orders.map(o=>row([`<strong>${$(o.id)}</strong>`,$(o.date),badges(status(o.status)),money(o.value)]))),`<small>${orders.length} ${tr('commandes','orders')}</small>`);
    }else if(ui.portal==='Track'){
      const milestones=arr(truck?.milestones); const tracking=milestones.length?milestones.map((m,i)=>{const name=typeof m==='string'?m:m.name||m.location||m.label||'Milestone';const time=typeof m==='object'?(m.time||m.date||m.status||''):'';return `<div class="crm-step ${/progress|border/i.test(time)?'current':''}"><div class="crm-step-icon">${i+1}</div><div><strong>${$(name)}</strong><small>${$(time)}</small></div></div>`}).join(''):`<div class="crm-empty">${tr('Aucune étape disponible.','No milestones available.')}</div>`;
      content=title(tr('VOTRE LIVRAISON','YOUR DELIVERY'),tr('Suivre ma livraison','Track your delivery'),tr('Les dernières informations sur votre commande.','The latest information about your order.'))+(truck?`<div class="crm-grid dashboard"><div>${panel(`${$(trackedOrder.id)} · ${$(truck.id)}`,`${mapFrame('portal','<div id="portal-map" class="crm-map" aria-label="Delivery map"></div>',tr('Agrandir la carte','Expand map'),tr('Fermer la carte agrandie','Close expanded map'))}<div class="crm-grid three" style="margin-top:18px"><div><div class="portal-label">${tr('Position actuelle','Current location')}</div><div class="portal-big">${$(truck.location)}</div></div><div><div class="portal-label">${tr('Arrivée estimée','Estimated arrival')}</div><div class="portal-big">${$(truck.eta||'—')}</div></div><div><div class="portal-label">${tr('Transporteur','Transporter')}</div><div class="portal-big">${$(truck.transporter||'—')}</div></div></div>`,badges(truck.status||'En route'))}</div><div>${panel(tr('Étapes du trajet','Journey milestones'),`<div class="crm-timeline">${tracking}</div>`)}</div></div>`:panel(tr('Suivi','Tracking'),`<div class="crm-empty">${tr('Aucune livraison à suivre pour le moment.','No delivery is available to track yet.')}</div>`));
    }else if(ui.portal==='Statements'){
      content=title(tr('VOTRE COMPTE','YOUR ACCOUNT'),tr('Relevés et factures','Statements & invoices'),tr('Consultez votre solde et téléchargez votre relevé.','Review your balance and download your statement.'))+`<div class="crm-grid two">${metric(tr('Solde restant','Outstanding balance'),money(c.balance),tr('Solde du compte','Account balance'))}${metric(tr('Crédit disponible','Available credit'),money(Math.max(0,Number(c.creditLimit||0)-Number(c.balance||0))),tr('Limite de crédit','Credit limit')+' '+money(c.creditLimit))}</div><div class="crm-section">${panel(tr('Relevés mensuels','Monthly statements'),`<div class="crm-info-row"><span><strong>${tr('Novembre','November')} 2026</strong><br><small>${tr('Relevé de compte','Account statement')}</small></span><button class="crm-btn" data-pact="download">${tr('Télécharger le PDF','Download PDF')}</button></div>`)}</div>`;
    }else{
      content=title(tr('RESTEZ INFORMÉ','STAY INFORMED'),tr('Actualités','Updates'),tr('Les dernières nouvelles de vos livraisons.','The latest news about your deliveries.'))+panel(tr('Aperçu des notifications','Notification preview'),truck?`<div class="crm-activity"><i>✉</i><div><strong>${tr('Mise à jour de livraison','Delivery update')}</strong>${tr('Votre commande','Your order')} ${$(trackedOrder.id)} ${tr('est arrivée à','has reached')} ${$(truck.location)}. ETA ${$(truck.eta||'—')}.</div></div><div class="crm-muted" style="margin-top:14px">${tr('Aperçu de démonstration WhatsApp. Aucun message réel n’a été envoyé.','WhatsApp demo preview. No real message has been sent.')}</div>`:`<div class="crm-empty">${tr('Aucune mise à jour disponible.','No updates are available yet.')}</div>`);
    }
    root.innerHTML=`<div class="portal-shell"><header class="portal-head"><div class="portal-brand">MANEX</div><div class="crm-toolbar"><button class="crm-btn" data-pact="language">${lang==='FR'?'EN':'FR'}</button><button class="crm-btn" data-pact="logout">${tr('Déconnexion','Sign out')}</button></div></header><div class="portal-wrap"><div class="crm-tabs">${tabs.map(([key,label])=>`<button class="${ui.portal===key?'active':''}" data-pact="tab" data-id="${key}">${label}</button>`).join('')}</div>${content}<div class="crm-footer" style="text-align:center">${tr('Données de démonstration','Demo data')} · Built by Monettic</div></div></div>`;
    if(ui.portal==='Track'&&truck){mapInto('portal-map',truck);bindMapExpansion(root,'portal',tr('Agrandir la carte','Expand map'),tr('Fermer la carte agrandie','Close expanded map'));}
    root.onclick=async e=>{const el=e.target.closest('[data-pact]');if(!el)return;const act=el.dataset.pact;if(act==='tab'){ui.portal=el.dataset.id;window.renderPortal(root,s,api)}else if(act==='language'){ui.language=lang==='FR'?'EN':'FR';await api('language',{clientId:c.id,language:ui.language});window.renderPortal(root,s,api)}else if(act==='download'){downloadStatement(c,orders)}else if(act==='logout'){ui.portal='Home';if(window.closePortal)window.closePortal();else window.navigate?.('crm')}};
    root.onchange=null;root.oninput=null;root.ondragstart=null;root.ondragover=null;root.ondrop=null;
  };
})();




