(() => {
  // The main workspace can be reached from the embedded Alima portal. Keep it
  // at the top level so it does not render a second workspace inside the frame.
  if (window !== window.top) {
    try {
      if (window.top.location.origin === window.location.origin) {
        window.top.location.replace(window.location.href);
        return;
      }
    } catch (_) { /* A cross-origin parent cannot be controlled. */ }
  }
  const root = document.getElementById('app');
  let session = JSON.parse(sessionStorage.getItem('manex-session') || 'null');
  let staffSession = null;
  let state = null;
  let view = session?.role === 'rep' ? 'rep' : ['client','shop'].includes(session?.role) ? 'portal' : 'crm';
  let lastState = '';
  let busy = false;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function toast(message) { const old=document.querySelector('.toast'); if(old) old.remove(); const n=document.createElement('div'); n.className='toast'; n.textContent=message; document.body.append(n); setTimeout(()=>n.remove(),3000); }
  async function request(path, options) { const res=await fetch(path,options); let data; try { data=await res.json(); } catch { throw new Error('The demo server did not respond.'); } if(!res.ok || data.error) throw new Error(data.error || 'Something went wrong.'); return data; }
  async function action(type, payload={}) {
    try {
      const result=await request('/api/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,...payload,token:session?.token})});
      await refresh(true);
      return result;
    } catch(e) { toast(e.message); throw e; }
  }
  function loginPage(error='') {
    root.innerHTML=`<div class="login-screen"><section class="login-intro"><div class="brand">MANEX<span>.</span></div><div class="login-copy"><div class="eyebrow">One connected workspace</div><h1>Every order.<br>Every journey.<br>One clear view.</h1><p>Follow your team, your deliveries and your customers from one place.</p></div><small>Built by Monettic · Fictional demo data</small></section><section class="login-panel"><form class="login-card" id="login-form"><span class="demo-label">Demo data</span><h2>Welcome to Manex</h2><p>Sign in to explore the demo workspace.</p><label for="role">I am signing in as</label><select id="role"><option value="operations">Operations manager</option><option value="rep">Alima field rep</option><option value="client">Manex customer</option><option value="shop">Alima shop (customer portal)</option><option value="alima">Alima back office</option></select><label for="identity">Login ID</label><input id="identity" autocomplete="username" value="manager" required><label for="pin">PIN</label><input id="pin" type="password" autocomplete="current-password" value="1234" required><div class="error" role="alert">${esc(error)}</div><button type="submit">Sign in</button><p class="hint">Everyone signs in with their own login ID and PIN. Demo logins: manager, rep 02, customer MNX-1042, shop AL-001 or Alima staff grace, each with PIN 1234.</p></form></section></div>`;
    const customerLink=document.createElement('button');
    customerLink.type='button'; customerLink.className='customer-entry'; customerLink.textContent='Alima shop: sign in or create an account';
    customerLink.onclick=()=>window.renderCustomerAuth(root,()=>loginPage());
    document.getElementById('login-form').querySelector('.hint').before(customerLink);
    const role=document.getElementById('role'); role.onchange=()=>{document.getElementById('identity').value=({operations:'manager',rep:'02',client:'MNX-1042',shop:'AL-001',alima:'grace'})[role.value]};
    document.getElementById('login-form').onsubmit=async e=>{e.preventDefault(); const button=e.currentTarget.querySelector('button'); button.disabled=true; try { const result=await request('/api/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'login',role:role.value,id:document.getElementById('identity').value.trim(),pin:document.getElementById('pin').value})}); session={token:result.token,role:result.role,id:result.id,name:result.name}; sessionStorage.setItem('manex-session',JSON.stringify(session)); if(session.role==='shop'){location.href='alima.html?view=client';return;} if(session.role==='alima'){location.href='alima.html?view=bo';return;} view=session.role==='rep'?'rep':['client','shop'].includes(session.role)?'portal':'crm'; lastState=''; await refresh(true); } catch(err) {loginPage(err.message);} };
  }
  function staffRail() {
    const icon=(name)=>window.fxIcon?window.fxIcon(name,20):'';
    const sig=window.crmSignals?window.crmSignals(state):{reps:[],delayed:[]};
    const page=window.crmPage?window.crmPage():'Dashboard';
    const items=[['crm:Dashboard','Dashboard','grid'],['operations','Live operations','map',sig.reps.length],['crm:Deliveries','Deliveries','truck',sig.delayed.length],['crm:Orders','Orders','package'],['crm:Clients','Clients','users'],null,['alima','Alima portal','store',state?.alima?.todo||0],['crm:Field sales','Field sales','send'],['crm:Pipeline','Pipeline','kanban'],['crm:Stock','Stock','warehouse'],['crm:Revenue','Revenue','coins'],['crm:Reports','Reports','chart']];
    const on=id=>['operations','alima'].includes(id)?view===id:view==='crm'&&(id==='crm:'+page||(id==='crm:Logins'&&page==='Settings'));
    const btn=([id,label,name,badge])=>`<button class="fx-nav ${on(id)?'active':''}" data-go="${esc(id)}" data-tip="${esc(label)}" aria-label="${esc(label)}${badge?`, ${badge} to review`:''}" ${on(id)?'aria-current="page"':''}>${icon(name)}${badge?`<em>${badge}</em>`:''}</button>`;
    return `<nav class="fx-rail" aria-label="Main navigation"><button class="fx-logo" data-go="crm:Dashboard" aria-label="Manex dashboard">M<i></i></button>${items.map(x=>x?btn(x):'<span class="fx-sep" aria-hidden="true"></span>').join('')}<div class="fx-rail-bottom">${btn(['crm:Logins','Logins & activity','key',(state?.accounts||[]).filter(a=>a.locked).length])}<button class="fx-nav" id="signout" data-tip="Sign out" aria-label="Sign out">${icon('logout')}</button><span class="fx-me" title="Signed in as ${esc(session.name||session.id)}">${esc(String(session.name||'OP').split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase())}</span></div></nav>`;
  }
  function bindSignout(){ const signout=document.getElementById('signout'); if(signout) signout.onclick=()=>{ window.cleanupCrmMap?.(); session=null; staffSession=null; sessionStorage.removeItem('manex-session'); state=null; loginPage(); }; }
  function bindRail(){ root.querySelectorAll('.fx-rail [data-go]').forEach(b=>b.onclick=()=>{const id=b.dataset.go;if(id.startsWith('crm:')){window.crmGo?.(id.slice(4));navigate('crm');}else navigate(id);}); bindSignout(); }
  // Repaints only the rail, so an embedded page (the Alima portal) is not reloaded by live updates.
  function paintRail(){ const old=root.querySelector('.fx-rail'); if(!old) return shell(); const box=document.createElement('div'); box.innerHTML=staffRail(); old.replaceWith(box.firstElementChild); bindRail(); }
  function shell() {
    const staff=session.role==='operations';
    if(staff){
      const embed=view==='alima';
      root.innerHTML=`<div class="fx-app">${staffRail()}<main class="fx-stage ${embed?'is-embed':''}"><div id="view"></div>${embed?'':'<footer class="fx-foot"><span>Demo data · All records are fictional</span><span>Built by Monettic</span></footer>'}</main></div>`;
      bindRail();
    } else {
      const links=session.role==='rep' ? [['rep','My route']] : [['portal','My account']];
      root.innerHTML=`<div class="shell"><header class="shell-header"><div class="brand">MANEX<span>.</span></div><nav class="shell-nav" aria-label="Main navigation">${links.map(([id,label])=>`<button data-nav="${id}" class="${view===id?'active':''}">${label}</button>`).join('')}</nav><span class="demo-label">Demo data</span><span class="shell-user">${esc(session.id)}</span>${staffSession?'<button class="shell-logout" id="return-staff">Back to CRM</button>':'<button class="shell-logout" id="signout">Sign out</button>'}</header><main id="view"></main><footer class="shell-footer">Built by Monettic · Fictional demo data</footer></div>`;
      root.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>navigate(b.dataset.nav));
    }
    bindSignout();
    const back=document.getElementById('return-staff'); if(back) back.onclick=()=>{window.cleanupCrmMap?.();session=staffSession;staffSession=null;sessionStorage.setItem('manex-session',JSON.stringify(session));view='crm';lastState='';refresh(true)};
    const target=document.getElementById('view');
    try { if(view==='alima') target.innerHTML='<iframe class="fx-embed" src="alima.html?view=bo" title="Alima portal"></iframe>'; else if(view==='operations') window.renderOperations(target,state,action); else if(view==='rep') window.renderRep(target,state,action); else if(view==='crm') window.renderCRM(target,state,action); else window.renderPortal(target,state,action); }
    catch(e) { console.error(e); target.innerHTML=`<div class="fatal">Unable to display this screen: ${esc(e.message)}</div>`; }
  }
  async function refresh(force=false) {
    if(!session || busy) return;
    busy=true;
    try { const endpoint=['client','shop'].includes(session.role)?'/api/portal':'/api/state'; const next=await request(`${endpoint}?token=${encodeURIComponent(session.token)}`); const serialized=JSON.stringify(next); state=next; ensureAlima(); if(force || (serialized!==lastState && !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName))) {lastState=serialized; if(view==='alima'&&session.role==='operations'&&root.querySelector('iframe.fx-embed')) paintRail(); else {const scrollY=window.scrollY;shell();window.scrollTo(0,scrollY);}} }
    catch(e) { if(/session|unauthor|token|sign in/i.test(e.message)) {session=null;sessionStorage.removeItem('manex-session');loginPage('Your session has ended. Please sign in again.');} else if(!state) root.innerHTML=`<div class="fatal">${esc(e.message)} Make sure the demo server is running.</div>`; }
    finally {busy=false;}
  }
  // The Alima portal seeds its own data the first time it opens. If the manager has not opened it yet,
  // load it once out of sight so Alima shops and revenue are available on the Manex pages.
  function ensureAlima(){
    if(session?.role!=='operations'||!state||state.alimaShops!==null||document.querySelector('iframe.fx-seed'))return;
    const f=document.createElement('iframe'); f.className='fx-seed'; f.src='alima.html?seed=1'; f.title='Alima data'; f.setAttribute('aria-hidden','true'); f.tabIndex=-1;
    f.style.cssText='position:absolute;width:0;height:0;border:0;visibility:hidden'; document.body.append(f);
    setTimeout(()=>{f.remove();refresh(true);},8000);
  }
  function navigate(next){if(next!==view)window.cleanupCrmMap?.();view=next; shell();}
  window.navigate=navigate;
  window.closePortal=()=>{window.cleanupCrmMap?.();if(staffSession){session=staffSession;staffSession=null;sessionStorage.setItem('manex-session',JSON.stringify(session));view='crm';lastState='';refresh(true);}else{session=null;state=null;sessionStorage.removeItem('manex-session');loginPage();}};
  window.openPortal=async clientId=>{try {const result=await request('/api/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'view-as-client',token:session.token,id:clientId})});window.cleanupCrmMap?.();staffSession=session;session={token:result.token,role:result.role,id:result.id,name:result.name};sessionStorage.setItem('manex-session',JSON.stringify(session));view='portal';lastState='';await refresh(true)}catch(e){toast(e.message)}};
  if(new URLSearchParams(location.search).get('customer')==='1') {
    session=null; sessionStorage.removeItem('manex-session');
    window.renderCustomerAuth(root,()=>{history.replaceState(null,'',location.pathname);loginPage();});
  }
  else if(session?.role==='shop') location.replace('alima.html?view=client');
  else if(session?.role==='alima') location.replace('alima.html?view=bo');
  else { if(session) refresh(true); else loginPage(); setInterval(()=>refresh(),3000); }
})();
