// Assignment controls for Alima back-office orders. The shared server remains authoritative.
(() => {
  'use strict';
  const ds = { token: null, reps: [], status: 'loading' };
  const text = (fr, en) => typeof bl === 'function' && bl() === 'en' ? en : fr;
  function sessionToken() {
    try { return (JSON.parse(sessionStorage.getItem('manex-session') || 'null') || {}).token || null; }
    catch (_) { return null; }
  }
  async function action(body) {
    const res = await fetch('/api/action', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({...body, token: ds.token}) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || text('Action impossible. Réessayez.', 'Action failed. Please try again.'));
    return json;
  }
  async function loadReps() {
    ds.token = sessionToken();
    if (!ds.token) { ds.status='signin'; return; }
    try { const data = await action({type:'alima-reps'}); ds.reps = Array.isArray(data.reps) ? data.reps : []; ds.status='ready'; }
    catch (_) { ds.status='signin'; }
    if (typeof UI !== 'undefined' && UI.view === 'bo' && UI.boUser && typeof render === 'function') render();
  }
  const originalCard = boOrderCard;
  boOrderCard = function (order, compact) {
    const html = originalCard(order, compact);
    if (order.status !== 'pending' && !(order.status === 'active' && order.step < DELIVERED)) return html;
    const locked = order.delivery?.status === 'on_the_way';
    let controls;
    if (ds.status === 'signin') controls = `<p class="small muted">${esc(text('Pour affecter un livreur, connectez-vous au bureau Alima depuis Manex.', 'To assign a rep, sign in to Alima back office from Manex.'))}</p>`;
    else if (ds.status !== 'ready') controls = `<p class="small muted">${esc(text('Chargement des livreurs…', 'Loading reps…'))}</p>`;
    else {
      const assigned = order.delivery?.repId || '';
      const options = ds.reps.map(r => `<option value="${esc(r.id)}" ${r.id === assigned ? 'selected' : ''}>${esc(r.name)} · ${esc(r.zone)}</option>`).join('');
      controls = `<div class="mx-assign-row"><label><span>${esc(text('Livreur Alima', 'Alima rep'))}</span><select data-mx-rep aria-label="${esc(text('Livreur Alima pour','Alima rep for'))} ${esc(order.id)}" ${locked?'disabled':''}><option value="">${esc(text('Non affecté','Unassigned'))}</option>${options}</select></label><button type="button" class="btn sm" data-mx-assign="${esc(order.id)}" ${locked?'disabled':''}>${esc(text('Enregistrer','Save assignment'))}</button></div><p class="small muted">${esc(locked ? text('Le livreur est déjà en route.', 'The rep is already on the way.') : order.status === 'pending' ? text('Confirmez la commande avant le départ du livreur.', 'Confirm the order before the rep can start delivery.') : text('Le client verra le statut dans son application.', 'The customer will see the delivery status in their app.'))}</p><p class="small mx-assign-result" role="status" aria-live="polite"></p>`;
    }
    const location = typeof cust === 'function' ? cust(order.cust) : null;
    const address = location ? [location.commune, location.city, location.landmark].filter(Boolean).map(esc).join(' · ') : '';
    const lat=location?.lat, lng=location?.lng;
    const hasGps=lat != null && lng != null && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
    const map=hasGps?`<a class="small" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(`${Number(lat)},${Number(lng)}`)}" target="_blank" rel="noopener noreferrer">${esc(text('Voir la position du magasin','View shop location'))}</a>`:`<span class="small muted">${esc(text('Position GPS non fournie','No GPS location provided'))}</span>`;
    return html.replace('</article>', `<section class="mx-assign" aria-label="${esc(text('Affectation de livraison','Delivery assignment'))}"><strong>${esc(text('Affectation de livraison','Delivery assignment'))}</strong>${address?`<div class="small muted">${address}</div>`:''}${map}${controls}</section></article>`);
  };
  document.addEventListener('click', async event => {
    const button = event.target.closest('[data-mx-assign]');
    if (!button) return;
    const panel = button.closest('.mx-assign'), select = panel?.querySelector('[data-mx-rep]'), result = panel?.querySelector('.mx-assign-result');
    if (!select || !result || button.disabled) return;
    button.disabled = true; result.textContent = text('Enregistrement…', 'Saving…');
    try {
      await action({type:'alima-assign', orderId:button.dataset.mxAssign, repId:select.value});
      result.textContent = text('Affectation enregistrée. Mise à jour…', 'Assignment saved. Updating…');
      // The existing bridge polls the shared state and redraws this card. Do not write a stale local copy.
      select.blur(); button.blur();
    } catch (error) { result.textContent=error.message; button.disabled=false; }
  });
  const css=document.createElement('style');
  css.textContent='.mx-assign{border-top:1px solid var(--line,#e7e7e4);margin-top:15px;padding-top:14px}.mx-assign>strong{font-size:.9rem}.mx-assign-row{display:flex;align-items:end;gap:10px;flex-wrap:wrap;margin-top:10px}.mx-assign-row label{display:flex;flex-direction:column;gap:5px;flex:1;min-width:200px;font-size:.8rem;color:var(--muted,#6f6e73)}.mx-assign-row select{width:100%;min-height:40px;border:1px solid var(--line,#ddd);border-radius:10px;padding:8px;background:#fff;color:var(--ink,#202020);font:inherit}.mx-assign p{margin:8px 0 0}.mx-assign-result{color:var(--accent,#6333d9)}';
  document.head.append(css);
  loadReps();
})();
