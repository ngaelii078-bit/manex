(() => {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const categories = [
    ['alimentation','Groceries'],['boissons','Drinks'],['hygiene','Personal care'],['menage','Household goods'],
    ['pharmacie','Pharmacy'],['resto','Restaurant'],['quincaillerie','Hardware'],['autre','Other']
  ];
  let mode = 'signin';
  async function post(body) {
    const response = await fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    let result; try { result = await response.json(); } catch { throw new Error('The server did not respond. Please try again.'); }
    if(!response.ok || result.error) throw new Error(result.error || 'Something went wrong. Please try again.');
    return result;
  }
  function enter(result) {
    if (!result.token || result.role !== 'shop') throw new Error('Unable to start your shop session.');
    sessionStorage.setItem('manex-session', JSON.stringify({token:result.token,role:result.role,id:result.id,name:result.name}));
    location.href='alima.html?view=client';
  }
  function field(name,label,opts={}) {
    return `<label class="ca-field"><span>${esc(label)}</span><input name="${esc(name)}" type="${esc(opts.type||'text')}" ${opts.placeholder?`placeholder="${esc(opts.placeholder)}"`:''} ${opts.autocomplete?`autocomplete="${esc(opts.autocomplete)}"`:''} ${opts.minlength?`minlength="${opts.minlength}"`:''} ${opts.maxlength?`maxlength="${opts.maxlength}"`:''} ${opts.step?`step="${opts.step}"`:''} ${opts.min!==undefined?`min="${opts.min}"`:''} ${opts.max!==undefined?`max="${opts.max}"`:''} ${opts.required===false?'':'required'}></label>`;
  }
  window.renderCustomerAuth = function(root, onBack) {
    function render(error='') {
      const signUp=mode==='signup';
      root.innerHTML=`<div class="ca-page"><aside class="ca-intro"><div class="ca-brand">ALIMA<span>.</span></div><div class="ca-intro-copy"><div class="ca-kicker">YOUR SHOP, CONNECTED</div><h1>Everything your shop needs, in one place.</h1><p>Browse products, place orders and follow your delivery from Alima.</p><div class="ca-intro-list"><div><span>01</span> Choose products at clear prices</div><div><span>02</span> Share your shop location</div><div><span>03</span> Follow your delivery</div></div></div><small>Demo data · Built by Monettic</small></aside><main class="ca-main"><div class="ca-top"><button class="ca-back" type="button" data-ca="back">‹ &nbsp; Back to Manex</button><span class="ca-badge">Demo</span></div><div class="ca-card"><div class="ca-card-head"><p class="ca-eyebrow">ALIMA CUSTOMER</p><h2>${signUp?'Create your shop account':'Welcome back'}</h2><p>${signUp?'Tell us about your shop so the Alima team can find and deliver to you.':'Sign in to see your catalogue, orders and deliveries.'}</p></div><div class="ca-tabs" aria-label="Account access"><button type="button" data-ca="signin" class="${!signUp?'active':''}">Sign in</button><button type="button" data-ca="signup" class="${signUp?'active':''}">Create account</button></div><form id="ca-form">${signUp ? `
        <div class="ca-section-title"><span>01</span><div><strong>Your account</strong><small>Your contact details for your shop account</small></div></div>
        <div class="ca-grid">${field('email','Email address',{type:'email',autocomplete:'email',placeholder:'you@example.com',maxlength:120})}${field('phone','WhatsApp number',{type:'tel',autocomplete:'tel',placeholder:'+243 812 345 678',maxlength:20})}${field('password','Password',{type:'password',autocomplete:'new-password',minlength:8,maxlength:128,placeholder:'At least 8 characters'})}${field('confirm','Confirm password',{type:'password',autocomplete:'new-password',minlength:8,maxlength:128,placeholder:'Repeat your password'})}</div>
        <div class="ca-section-title"><span>02</span><div><strong>Your shop</strong><small>This helps us route orders to you</small></div></div>
        <div class="ca-grid">${field('shop','Shop name',{autocomplete:'organization',placeholder:'Your shop name',maxlength:60})}${field('owner','Your name',{autocomplete:'name',placeholder:'Shop owner or contact',maxlength:60})}<label class="ca-field"><span>City</span><select name="city" required><option value="">Choose a city</option><option>Kinshasa</option><option>Lubumbashi</option></select></label>${field('commune','Commune and street',{placeholder:'For example, Gombe, avenue du Commerce',maxlength:80})}${field('landmark','Nearby landmark',{placeholder:'For example, near the market',maxlength:120,required:false})}</div>
        <fieldset class="ca-categories"><legend>What does your shop sell?</legend><div>${categories.map(([value,label])=>`<label><input type="checkbox" name="sells" value="${value}"><span>${label}</span></label>`).join('')}</div></fieldset>
        <div class="ca-location"><div><strong>Shop location</strong><p>Use your location while at the shop, or enter the coordinates manually.</p></div><button type="button" class="ca-secondary" data-ca="location">Use my location</button></div><div class="ca-grid">${field('lat','Latitude',{type:'number',step:'any',min:-90,max:90,placeholder:'e.g. -4.315'})}${field('lng','Longitude',{type:'number',step:'any',min:-180,max:180,placeholder:'e.g. 15.305'})}</div><div class="ca-location-note" aria-live="polite"></div>
        <div class="ca-demo-note"><strong>Demo verification</strong><span>WhatsApp verification is simulated. No message is sent; use code <b>123456</b>.</span></div>${field('code','Verification code',{type:'text',placeholder:'123456',maxlength:6})}
      ` : `${field('email','Email or shop login ID',{autocomplete:'username',placeholder:'Email or shop ID'})}${field('password','Password or PIN',{type:'password',autocomplete:'current-password',placeholder:'Enter your password or PIN'})}<p class="ca-help">Demo shop: AL-001 with PIN 1234.</p>`}<div class="ca-error" role="alert">${esc(error)}</div><button class="ca-submit" type="submit">${signUp?'Create account':'Sign in to Alima'}</button></form><div class="ca-foot">${signUp?'Already have an account? <button type="button" data-ca="signin">Sign in</button>':'New to Alima? <button type="button" data-ca="signup">Create a shop account</button>'}</div></div><p class="ca-disclaimer">Demo environment · Orders and messages are simulated.</p></main></div>`;
      root.querySelectorAll('[data-ca="signin"]').forEach(el=>el.onclick=()=>{mode='signin';render();window.scrollTo(0,0)});
      root.querySelectorAll('[data-ca="signup"]').forEach(el=>el.onclick=()=>{mode='signup';render();window.scrollTo(0,0)});
      root.querySelector('[data-ca="back"]').onclick=()=>{mode='signin';if(typeof onBack==='function')onBack();else location.href='/'};
      const locationButton=root.querySelector('[data-ca="location"]');
      if(locationButton) locationButton.onclick=()=>{
        const note=root.querySelector('.ca-location-note');
        if(!navigator.geolocation){note.textContent='Location is unavailable on this device. Enter the coordinates manually.';return;}
        note.textContent='Finding your location…';locationButton.disabled=true;
        navigator.geolocation.getCurrentPosition(position=>{const form=root.querySelector('#ca-form');if(!form)return;form.elements.lat.value=position.coords.latitude.toFixed(6);form.elements.lng.value=position.coords.longitude.toFixed(6);note.textContent=`Location captured (accuracy about ${Math.round(position.coords.accuracy)} m).`;locationButton.disabled=false;},()=>{note.textContent='Location permission was not granted. Enter the coordinates manually.';locationButton.disabled=false;},{enableHighAccuracy:true,timeout:12000,maximumAge:0});
      };
      const form=root.querySelector('#ca-form');
      form.onsubmit=async event=>{
        event.preventDefault();const errorBox=form.querySelector('.ca-error'),button=form.querySelector('.ca-submit');errorBox.textContent='';button.disabled=true;button.textContent=signUp?'Creating account…':'Signing in…';
        try {
          const values=new FormData(form);
          if(signUp){
            if(values.get('password')!==values.get('confirm'))throw new Error('Passwords do not match.');
            const sells=values.getAll('sells');if(!sells.length)throw new Error('Choose at least one category for your shop.');
            const lat=String(values.get('lat')||'').trim(),lng=String(values.get('lng')||'').trim();
            if(!lat||!lng)throw new Error('Provide your shop location so deliveries can be assigned.');
            const account={email:String(values.get('email')).trim(),phone:String(values.get('phone')).trim()};
            await post({type:'signup-check',...account});
            const result=await post({type:'shop-signup',...account,password:values.get('password'),code:values.get('code'),shop:values.get('shop'),owner:values.get('owner'),city:values.get('city'),commune:values.get('commune'),landmark:values.get('landmark'),lat,lng,sells,lang:'en'});
            enter(result);
          }else enter(await post({type:'login',role:'shop',id:String(values.get('email')).trim(),pin:values.get('password')}));
        }catch(error){errorBox.textContent=error.message;button.disabled=false;button.textContent=signUp?'Create account':'Sign in to Alima';}
      };
    }
    render();
  };
})();
