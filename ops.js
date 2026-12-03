(() => {
  'use strict';
  const ui = { view: 'alima', rep: '01', truck: 'T-04', repScreen: 'route', repUser: '02', map: null, mapView: null, viewport: null, expanded: false };
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmtTime = m => `${String(Math.floor((Number(m)||0)/60)%24).padStart(2,'0')}:${String(Math.floor(Number(m)||0)%60).padStart(2,'0')}`;
  const idEq = (a,b) => String(a).replace(/^0+/, '') === String(b).replace(/^0+/, '');
  const findRep = (state,id) => (state.reps||[]).find(r=>idEq(r.id,id)) || (state.reps||[])[0];
  const niceId = id => String(id ?? '').replace(/^rep[- ]?/i,'').padStart(2,'0');
  const statusClass = status => /outside|alert|delay|signal/i.test(status||'')?'danger':/late|behind|stopped/i.test(status||'')?'warn':/offline|not clock/i.test(status||'')?'muted':'good';
  const statusText = r => r.status || 'On track';
  const safeAction = async (api,type,payload={}) => { try { await api(type,payload); } catch(e) { window.alert(e.message || 'Could not update the demo.'); } };
  const clockBar = s => `<div class="ops-clock"><span class="ops-live"><i></i> DEMO CLOCK</span><strong>${fmtTime(s.clock?.minutes ?? 475)}</strong><button data-action="play" title="Play or pause demo clock">${s.clock?.playing ? '❚❚ Pause' : '▶ Play'}</button><select data-action="speed" aria-label="Demo clock speed">${[1,10,60].map(n=>`<option value="${n}" ${Number(s.clock?.speed||1)===n?'selected':''}>${n}×</option>`).join('')}</select><div class="ops-jumps">${[480,510,720,780].map(n=>`<button data-jump="${n}">${fmtTime(n)}</button>`).join('')}</div><button class="ops-reset" data-action="reset">Reset demo</button></div>`;
  const icon = (content,kind) => `<span class="ops-marker ${kind}">${content}</span>`;
  function initializeMap(el,state,view,selected) {
    if (!el) return;
    if (!window.L) { el.innerHTML='<div class="map-unavailable">Map tiles are unavailable. Reconnect to load the map.</div>'; return; }
    try {
      const isRep = view === 'alima';
      const map = L.map(el,{zoomControl:false,attributionControl:true}).setView(ui.viewport?.center || (isRep?[-4.334,15.32]:[-16.1,27.7]),ui.viewport?.zoom ?? (isRep?11:5));
      ui.map = map; ui.mapView = view;
      L.control.zoom({position:'bottomright'}).addTo(map);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {className:'fx-tiles',maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);
      if(!isRep) {
        const points=[[-26.2041,28.0473],[-22.2167,30],[-17.8252,31.0335],[-16.032,28.852],[-15.3875,28.3228],[-12.8024,28.2132],[-12.227,27.806],[-11.664,27.479],[-10.7167,25.4667]];
        L.polyline(points,{color:'#111110',weight:2.5,opacity:.8}).addTo(map);
        [[-22.2167,30,'Beitbridge'],[-16.032,28.852,'Chirundu'],[-12.227,27.806,'Kasumbalesa']].forEach(([lat,lng,name]) => L.circleMarker([lat,lng],{radius:5,color:'#111110',fillColor:'#ffffff',fillOpacity:1,weight:2}).addTo(map).bindTooltip(name));
      }
      const records=isRep?(state.reps||[]):(state.trucks||[]);
      records.forEach((r,i) => {
        if(r.lat == null || r.lng == null) return; const lat=Number(r.lat),lng=Number(r.lng); if(!Number.isFinite(lat)||!Number.isFinite(lng)) return;
        const active = isRep ? idEq(r.id,selected) : String(r.id)===String(selected);
        const kind = statusClass(r.status) + (active?' selected':'');
        const marker=L.marker([lat,lng], {icon:L.divIcon({className:'ops-map-icon',html:icon(isRep?niceId(r.id):esc(r.id),kind),iconSize:isRep?[30,30]:[44,30],iconAnchor:isRep?[15,15]:[22,15]})}).addTo(map);
        marker.bindTooltip(isRep?`${esc(r.name)} · ${esc(r.zone)}`:`${esc(r.id)} · ${esc(r.location)}`);
        marker.on('click',()=>{if(isRep)ui.rep=r.id;else ui.truck=r.id; window.renderOperations(ui.root,ui.state,ui.api);});
      });
      if(isRep) {
        const rep=findRep(state,selected);
        (rep?.stops||[]).filter(s=>Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng))).slice(0,30).forEach(s=>L.circleMarker([Number(s.lat),Number(s.lng)],{radius:3,color:/visit|complete|done/i.test(s.status||'')?'#6a3bf5':'#9a9a93',weight:1,fillOpacity:.75}).addTo(map));
      }
      setTimeout(()=>map.invalidateSize(),30);
    } catch(e) { el.innerHTML='<div class="map-unavailable">The map could not be loaded.</div>'; }
  }
  function repDetail(rep) {
    if(!rep) return '<div class="ops-detail-empty">Select a rep on the map.</div>';
    const stops=rep.stops||[];
    const week=rep.week||[];
    return `<div class="ops-detail-head"><div><span class="ops-eyebrow">REP ${esc(niceId(rep.id))} · ${esc(rep.zone)}</span><h2>${esc(rep.name)}</h2></div><span class="ops-badge ${statusClass(rep.status)}">${esc(statusText(rep))}</span></div>
      <div class="ops-detail-grid"><div><span>Clock in</span><strong>${esc(rep.clockIn || '—')}</strong></div><div><span>Delivered</span><strong>${esc(rep.delivered || 0)} <small>/ ${esc(rep.planned||0)}</small></strong></div><div><span>Picked up</span><strong>${esc(rep.pickedUp||0)}</strong></div><div><span>Remaining</span><strong>${esc(rep.remaining ?? Math.max(0,(rep.planned||0)-(rep.delivered||0)))}</strong></div></div>
      <div class="ops-detail-location"><span class="ops-pin">⌖</span><div><strong>${esc(rep.location||rep.zone+', Kinshasa')}</strong><small>Last updated at demo time</small></div></div>
      <div class="ops-detail-actions"><button data-action="ping">✉ &nbsp; Ping rep</button>${rep.phone?`<a href="tel:${esc(rep.phone)}">Call</a>`:''}</div>
      <div class="ops-section-title"><h3>Today's route</h3><span>${stops.length} stops shown</span></div><div class="ops-route">${stops.slice(0,5).map((s,i)=>`<div><span class="route-dot ${/visit|done|complete/i.test(s.status||'')?'visited':''}"></span><span><strong>${esc(s.name||s.shop||`Stop ${i+1}`)}</strong><small>${esc(s.address||s.zone||rep.zone)}</small></span><em>${esc(s.status||'To do')}</em></div>`).join('')||'<p>No route stops available.</p>'}</div>
      <div class="ops-section-title"><h3>This week</h3></div><div class="ops-week">${week.slice(0,6).map((d,i)=>`<div><small>${esc(d.day||['Mon','Tue','Wed','Thu','Fri','Sat'][i])}</small><strong>${esc(d.stops ?? d.count ?? '—')}</strong></div>`).join('')||'<span>Weekly plan unavailable</span>'}</div>`;
  }
  function truckDetail(t) {
    if(!t) return '<div class="ops-detail-empty">Select a truck on the map.</div>';
    return `<div class="ops-detail-head"><div><span class="ops-eyebrow">MANEX TRANSPORT</span><h2>${esc(t.id)}</h2></div><span class="ops-badge ${statusClass(t.status)}">${esc(t.status||'On time')}</span></div><div class="ops-detail-location"><span class="ops-pin">⌖</span><div><strong>${esc(t.location)}</strong><small>Last updated at demo time</small></div></div><div class="ops-truck-facts"><div><span>Transporter</span><strong>${esc(t.transporter||'—')}</strong></div><div><span>Driver</span><strong>${esc(t.driver||'—')}</strong></div><div><span>Load</span><strong>${esc(t.load||'—')}</strong></div><div><span>Order</span><strong>${esc(t.order||'—')}</strong></div><div><span>Estimated arrival</span><strong>${esc(t.eta||'—')}</strong></div></div><div class="ops-section-title"><h3>Journey milestones</h3></div><div class="ops-route">${(t.milestones||[]).map(m=>`<div><span class="route-dot ${/complete|clear|passed/i.test(m.status||'')?'visited':''}"></span><span><strong>${esc(m.name||m.place||m)}</strong><small>${esc(m.time||m.status||'')}</small></span></div>`).join('')}</div>`;
  }
  function initCommon(root,state,api) {
    root.querySelector('[data-action="play"]')?.addEventListener('click',()=>safeAction(api,'clock',{playing:!state.clock?.playing}));
    root.querySelector('[data-action="speed"]')?.addEventListener('change',e=>safeAction(api,'clock',{speed:Number(e.target.value)}));
    root.querySelectorAll('[data-jump]').forEach(el=>el.addEventListener('click',()=>safeAction(api,'clock',{minutes:Number(el.dataset.jump)})));
    root.querySelector('[data-action="reset"]')?.addEventListener('click',()=>{if(confirm('Reset the demo clock and changes for everyone?'))safeAction(api,'reset')});
  }
  function setExpanded(expanded, returnFocus = false) {
    ui.expanded = expanded;
    document.body?.classList.toggle('ops-map-open', expanded);
    const frame = ui.root?.querySelector('.ops-map-frame');
    const button = ui.root?.querySelector('[data-action="map-expand"]');
    if (!frame || !button) return;
    frame.classList.toggle('is-expanded', expanded);
    button.setAttribute('aria-expanded', String(expanded));
    button.textContent = expanded ? 'Close large map' : 'Expand map';
    button.setAttribute('aria-label', expanded ? 'Close large map' : 'Expand map');
    // Leaflet needs to remeasure its container after the CSS layout changes.
    setTimeout(() => ui.map?.invalidateSize({pan:false}), 0);
    if (returnFocus) button.focus();
  }
  document.addEventListener?.('keydown', e => {
    if (e.key === 'Escape' && ui.expanded && ui.root?.isConnected) setExpanded(false, true);
  });
  // Navigation removes the map panel. Release the page scroll lock without
  // collapsing it during a synchronous live refresh of the same screen.
  if (typeof MutationObserver !== 'undefined' && document.body) {
    new MutationObserver(() => {
      if(ui.expanded && !document.querySelector('.ops-map-frame.is-expanded')) {
        ui.expanded=false;
        document.body.classList.remove('ops-map-open');
      }
    }).observe(document.body,{childList:true,subtree:true});
  }
  function expandedSummary(chosen, isRep) {
    if (!chosen) return '<div class="ops-expanded-summary">Select a marker to see details.</div>';
    const title=isRep?chosen.name:chosen.id;
    const detail=isRep?`${chosen.zone || 'Kinshasa'} · ${chosen.delivered || 0} / ${chosen.planned || 0} delivered`:`${chosen.location || 'Location unavailable'} · ETA ${chosen.eta || '—'}`;
    return `<div class="ops-expanded-summary"><span>SELECTED ${isRep?'REP':'TRUCK'}</span><strong>${esc(title)}</strong><small>${esc(detail)}</small><em class="${statusClass(chosen.status)}">${esc(chosen.status||'On track')}</em></div>`;
  }
  window.renderOperations = function(root,state,api) {
    if(ui.map){
      if(ui.mapView===ui.view){const center=ui.map.getCenter();ui.viewport={center:[center.lat,center.lng],zoom:ui.map.getZoom()};} else ui.viewport=null;
      ui.map.remove();ui.map=null;
    } else if(ui.mapView!==ui.view) ui.viewport=null;
    ui.root=root;ui.state=state;ui.api=api;
    const reps=state.reps||[],trucks=state.trucks||[],isRep=ui.view==='alima';
    const chosen=isRep?findRep(state,ui.rep):(trucks.find(t=>String(t.id)===String(ui.truck))||trucks[0]);
    const total=(key)=>reps.reduce((sum,r)=>sum+(Number(r[key])||0),0);
    const active=reps.filter(r=>r.active === undefined ? !/not clock|clocked out|offline|signal lost/i.test(r.status||'') : r.active).length;
    const alerts=reps.filter(r=>/alert|outside|late|behind|stopped|offline|signal|not clock/i.test(r.status||'')).length;
    const events=(state.events||[]).slice(0,8);
    root.innerHTML=`<div class="ops-shell">${clockBar(state)}<div class="ops-topline"><div><div class="ops-eyebrow">LIVE OPERATIONS <span> / </span> ${isRep?'KINSHASA':'SOUTHERN AFRICA'}</div><h1>${(m=>m<720?'Good morning':m<1080?'Good afternoon':'Good evening')(Number(state.clock?.minutes??475))}, Operations<span class="ops-period">.</span></h1><p>Here’s what’s happening across your network today.</p></div><div class="ops-toggle"><button data-view="alima" class="${isRep?'active':''}">Alima <span>Reps</span></button><button data-view="manex" class="${!isRep?'active':''}">Manex <span>Trucks</span></button></div></div>
      <div class="ops-stats"><div><span>ACTIVE REPS</span><strong>${active}<small> / ${reps.length}</small></strong><em>In the field</em></div><div><span>DELIVERIES</span><strong>${total('delivered')}</strong><em>Completed today</em></div><div><span>PARCELS PICKED UP</span><strong>${total('pickedUp')}</strong><em>Across all routes</em></div><div><span>STOPS LEFT</span><strong>${total('remaining')}</strong><em>Remaining today</em></div><div><span>NEED ATTENTION</span><strong class="ops-alert-number">${alerts}</strong><em>Reps with flags</em></div></div>
      <div class="ops-workspace"><aside class="ops-list"><div class="ops-panel-title"><div><h2>${isRep?'Field team':'Fleet overview'}</h2><p>${isRep?`${reps.length} reps · Kinshasa`:`${trucks.length} trucks · Regional route`}</p></div><span class="ops-count">${isRep?reps.length:trucks.length}</span></div><div class="ops-list-scroll">${(isRep?reps:trucks).map(item=>`<button class="ops-person ${(isRep?idEq(item.id,chosen?.id):item.id===chosen?.id)?'selected':''}" data-select="${esc(item.id)}"><span class="ops-avatar ${statusClass(item.status)}">${isRep?niceId(item.id):'▰'}</span><span class="ops-person-main"><strong>${esc(isRep?item.name:item.id)}</strong><small>${esc(isRep?item.zone:item.location)}</small></span><span class="ops-person-status ${statusClass(item.status)}">${esc(item.status||'On track')}</span></button>`).join('')}</div></aside><div class="ops-center"><div class="ops-map-frame ${ui.expanded?'is-expanded':''}"><div class="ops-map-head"><div><span class="ops-live"><i></i> DEMO MAP</span><strong>${isRep?'Kinshasa, DRC':'Johannesburg to DRC'}</strong></div><div class="ops-map-controls"><div class="ops-map-legend"><span><i class="good"></i> On track</span><span><i class="warn"></i> Attention</span><span><i class="danger"></i> Alert</span></div><button type="button" data-action="map-focus" ${chosen?.lat==null||chosen?.lng==null?'disabled':''}>Focus selected</button><button type="button" data-action="map-expand" aria-controls="operations-map" aria-expanded="${ui.expanded}" aria-label="${ui.expanded?'Close large map':'Expand map'}">${ui.expanded?'Close large map':'Expand map'}</button></div></div><div class="ops-map-area"><div class="ops-map" id="operations-map" aria-label="${isRep?'Alima rep locations':'Manex truck locations'}"></div>${expandedSummary(chosen,isRep)}</div></div><div class="ops-feed"><div class="ops-section-title"><h3>Activity feed</h3><span>DEMO TIME</span></div><div class="ops-feed-items">${events.map(e=>`<div><time>${esc(e.time)}</time><span class="feed-dot"></span><p>${esc(e.text)}</p></div>`).join('')||'<p>Updates will appear here as the day progresses.</p>'}</div></div></div><aside class="ops-details">${isRep?repDetail(chosen):truckDetail(chosen)}</aside></div><div class="ops-footer">Demo data · Positions are simulated; route lines are illustrative <span>Built by Monettic</span></div></div>`;
    initCommon(root,state,api);
    root.querySelectorAll('[data-view]').forEach(el=>el.addEventListener('click',()=>{ui.view=el.dataset.view;window.renderOperations(root,state,api)}));
    root.querySelectorAll('[data-select]').forEach(el=>el.addEventListener('click',()=>{if(isRep)ui.rep=el.dataset.select;else ui.truck=el.dataset.select;window.renderOperations(root,state,api)}));
    root.querySelector('[data-action="map-expand"]')?.addEventListener('click',()=>setExpanded(!ui.expanded));
    root.querySelector('[data-action="map-focus"]')?.addEventListener('click',()=>{
      if(!ui.map || chosen?.lat == null || chosen?.lng == null) return;
      const lat=Number(chosen.lat),lng=Number(chosen.lng);
      if(Number.isFinite(lat)&&Number.isFinite(lng)) ui.map.setView([lat,lng],Math.max(ui.map.getZoom(),isRep?13:7));
    });
    root.querySelector('[data-action="ping"]')?.addEventListener('click',()=>{const text=prompt(`Message ${chosen.name}`,`${chosen.name.split(' ')[0]}, what's going on?`);if(text?.trim())safeAction(api,'ping',{repId:chosen.id,text:text.trim()});});
    initializeMap(root.querySelector('#operations-map'),state,ui.view,chosen?.id);
  };
  function deliveryPanel(deliveries){
    const cards=deliveries.map(d=>{const shop=d.shop||{},where=[shop.commune,shop.city,shop.landmark].filter(Boolean).join(' · '),canNavigate=shop.lat!=null&&shop.lng!=null&&Number.isFinite(Number(shop.lat))&&Number.isFinite(Number(shop.lng)),status=d.status==='delivered'?'Delivered':d.status==='on_the_way'?'On the way':'Assigned';
      const items=(d.items||[]).map(item=>`<li>${esc(item)}</li>`).join('');
      return `<article class="rep-delivery"><div class="rep-delivery-head"><div><small>${esc(d.id)} · ${esc(status)}</small><h3>${esc(shop.name||'Shop')}</h3><p>${esc(where||'Address not provided')}</p></div><strong>$${Number(d.total||0).toLocaleString('en-US',{maximumFractionDigits:2})}</strong></div><ul>${items||'<li>Order contents unavailable</li>'}</ul>${d.note?`<p>Note: ${esc(d.note)}</p>`:''}<div class="rep-delivery-links">${canNavigate?`<a href="https://www.google.com/maps/dir/?api=1&amp;destination=${encodeURIComponent(`${shop.lat},${shop.lng}`)}" target="_blank" rel="noopener noreferrer">Directions</a>`:''}${shop.phone?`<a href="tel:+243${esc(String(shop.phone).replace(/\D/g,''))}">Call shop</a>`:''}</div>${!d.confirmed?'<p class="rep-delivery-hint">Waiting for the office to confirm this order.</p>':''}${d.status==='delivered'?`<p class="rep-delivery-hint">Delivered${d.distanceM!=null?` · ${esc(d.distanceM)} m from shop`:''}</p>`:d.status==='on_the_way'?`<button data-delivery-done="${esc(d.id)}">Mark delivered</button>`:`<button data-delivery-start="${esc(d.id)}" ${!d.confirmed?'disabled':''}>Start delivery</button>`}</article>`;
    }).join('');
    return `<div class="rep-section-head"><div><h2>Shop deliveries</h2><p>Orders assigned to you by the office.</p></div></div>${cards||'<p class="rep-delivery-hint">No deliveries assigned yet.</p>'}`;
  }
  window.renderRep = function(root,state,api) {
    if(ui.map){ui.map.remove();ui.map=null;}
    const rep=findRep(state,ui.repUser);if(!rep){root.innerHTML='<p>No reps available.</p>';return;}
    const messages=(state.messages||[]).filter(m=>idEq(m.repId,rep.id));
    const stops=rep.stops||[], week=rep.week||[], deliveries=state.deliveries||[];
    const tab=ui.repScreen;
    root.innerHTML=`<div class="rep-shell"><div class="rep-phone"><header class="rep-header"><div><div class="rep-brand">MANEX <span>FIELD</span></div><p>DEMO DATA · ALIMA</p></div><label>Rep <select data-rep>${(state.reps||[]).map(r=>`<option value="${esc(r.id)}" ${idEq(r.id,rep.id)?'selected':''}>${esc(r.name)}</option>`).join('')}</select></label></header><div class="rep-welcome"><span>${fmtTime(state.clock?.minutes??475)} · ${esc(rep.zone)}</span><h1>Bonjour, ${esc(rep.name.split(' ')[0])}.</h1><p>Here’s your plan for today.</p></div><div class="rep-shift"><div><span class="rep-shift-icon">◷</span><div><strong>${/not clock|offline/i.test(rep.status||'')?'Shift status':'You’re on the move'}</strong><small>Clock in: ${esc(rep.clockIn||'Not clocked in')}</small></div></div><div><button data-rep-action="clock-in">Clock in</button><button class="rep-outline" data-rep-action="clock-out">Clock out</button></div></div><div class="rep-tabs"><button data-tab="route" class="${tab==='route'?'active':''}">Today</button><button data-tab="deliveries" class="${tab==='deliveries'?'active':''} ">Deliveries ${deliveries.length?`<b>${deliveries.length}</b>`:''}</button><button data-tab="messages" class="${tab==='messages'?'active':''}">Messages ${messages.length?`<b>${messages.length}</b>`:''}</button><button data-tab="week" class="${tab==='week'?'active':''}">This week</button></div><div class="rep-content">${tab==='route'?`<div class="rep-summary"><div><strong>${esc(rep.delivered||0)}</strong><span>Delivered</span></div><div><strong>${esc(rep.pickedUp||0)}</strong><span>Picked up</span></div><div><strong>${esc(rep.remaining??0)}</strong><span>Left to do</span></div></div><div class="rep-section-head"><div><h2>Today’s route</h2><p>${esc(rep.zone)} · ${esc(rep.planned||0)} planned deliveries</p></div></div><div class="rep-stop-list">${stops.map((s,i)=>`<div class="rep-stop"><span class="rep-stop-num">${i+1}</span><div><strong>${esc(s.name||s.shop||`Stop ${i+1}`)}</strong><small>${esc(s.address||s.zone||rep.zone)} · ${esc(s.status||'To do')}</small></div><button data-check="${esc(s.id??i)}">Check in</button></div>`).join('')||'<p>No stops on this route.</p>'}</div>`:tab==='deliveries'?deliveryPanel(deliveries):tab==='messages'?`<div class="rep-section-head"><div><h2>Messages</h2><p>Stay in touch with the office.</p></div></div><div class="rep-messages">${messages.map(m=>`<div class="rep-message ${/rep/i.test(m.from||'')?'mine':''}"><span>${esc(m.from||'Office')} · ${esc(m.time||'')}</span><p>${esc(m.text)}</p></div>`).join('')||'<p>No messages yet.</p>'}</div><div class="rep-quick"><span>Quick reply</span>${['Traffic','Customer closed','Vehicle problem'].map(t=>`<button data-reply="${t}">${t}</button>`).join('')}</div><form class="rep-reply"><input name="text" aria-label="Reply to office" placeholder="Write a message" required><button>Send</button></form>`:`<div class="rep-section-head"><div><h2>Your week</h2><p>Planned routes and stops.</p></div></div><div class="rep-week">${week.map((d,i)=>`<div><strong>${esc(d.day||['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][i])}</strong><span>${esc(d.zone||rep.zone)}</span><b>${esc(d.stops??d.count??'—')} stops</b></div>`).join('')||'<p>No weekly plan available.</p>'}</div>`}</div><div class="rep-footer">Demo data · Built by Monettic</div></div></div>`;
    root.querySelector('[data-rep]').addEventListener('change',e=>{ui.repUser=e.target.value;window.renderRep(root,state,api)});
    root.querySelectorAll('[data-tab]').forEach(el=>el.addEventListener('click',()=>{ui.repScreen=el.dataset.tab;window.renderRep(root,state,api)}));
    root.querySelectorAll('[data-delivery-start]').forEach(el=>el.addEventListener('click',()=>safeAction(api,'delivery-start',{orderId:el.dataset.deliveryStart})));
    root.querySelectorAll('[data-delivery-done]').forEach(el=>el.addEventListener('click',()=>{
      const receivedBy=prompt('Who received this order?');if(receivedBy===null)return;if(!receivedBy.trim()){alert('Enter the name of the person who received the order.');return;}
      const finish=location=>safeAction(api,'delivery-done',{orderId:el.dataset.deliveryDone,receivedBy:receivedBy.trim(),...location});
      const withoutLocation=()=>{if(confirm('Location is unavailable. Mark this delivery without a GPS position?'))finish({});};
      if(!rep.active){if(confirm('You are not clocked in, so your location will not be collected. Mark this delivery without GPS?'))finish({});return;}
      if(!navigator.geolocation){withoutLocation();return;}
      navigator.geolocation.getCurrentPosition(p=>finish({lat:p.coords.latitude,lng:p.coords.longitude}),withoutLocation,{enableHighAccuracy:true,timeout:10000});
    }));
    root.querySelectorAll('[data-rep-action]').forEach(el=>el.addEventListener('click',()=>{ if(el.dataset.repAction==='clock-out'){safeAction(api,'clock-out',{repId:rep.id});return;} if(!navigator.geolocation){alert('Location is required to clock in.');return;} navigator.geolocation.getCurrentPosition(pos=>safeAction(api,'clock-in',{repId:rep.id,lat:pos.coords.latitude,lng:pos.coords.longitude}),()=>alert('Location permission is required to clock in.'),{enableHighAccuracy:true,timeout:10000}); }));
    root.querySelectorAll('[data-reply]').forEach(el=>el.addEventListener('click',()=>safeAction(api,'reply',{repId:rep.id,text:el.dataset.reply})));
    root.querySelector('.rep-reply')?.addEventListener('submit',e=>{e.preventDefault();const text=new FormData(e.target).get('text').trim();if(text)safeAction(api,'reply',{repId:rep.id,text})});
    root.querySelectorAll('[data-check]').forEach(el=>el.addEventListener('click',()=>{
      const stop=stops.find((s,i)=>String(s.id??i)===el.dataset.check);if(!stop)return;
      if(!rep.active){alert('Clock in before sharing your location for a check-in.');return;}
      if(!Number.isFinite(Number(stop.lat))||!Number.isFinite(Number(stop.lng))){alert('This demo stop has no coordinates for a location check.');return;}
      if(!navigator.geolocation){alert('Location is not available on this device.');return;}
      navigator.geolocation.getCurrentPosition(pos=>{const rad=x=>x*Math.PI/180;const dLat=rad(Number(stop.lat)-pos.coords.latitude),dLng=rad(Number(stop.lng)-pos.coords.longitude);const a=Math.sin(dLat/2)**2+Math.cos(rad(pos.coords.latitude))*Math.cos(rad(Number(stop.lat)))*Math.sin(dLng/2)**2;const metres=6371000*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));if(metres>75){alert(`You are ${Math.round(metres)} m from this stop. Check in is available within 75 m.`);return;}const deliveredInput=prompt('Parcels delivered','0');if(deliveredInput===null)return;const pickedUpInput=prompt('Parcels picked up','0');if(pickedUpInput===null)return;const delivered=Number(deliveredInput),pickedUp=Number(pickedUpInput);if(Number.isInteger(delivered)&&delivered>=0&&Number.isInteger(pickedUp)&&pickedUp>=0)safeAction(api,'check-in',{repId:rep.id,stopId:stop.id,delivered,pickedUp,lat:pos.coords.latitude,lng:pos.coords.longitude});else alert('Enter whole, non-negative parcel counts.');},()=>alert('Location permission is required to check in.'),{enableHighAccuracy:true,timeout:10000});
    }));
  };
})();


