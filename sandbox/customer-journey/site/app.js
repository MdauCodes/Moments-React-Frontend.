// Practice copy of the Moments Packaging customer journey (the staff side is in staff.js). Everything here is pretend:
// no server, no database, no payment, no message. Only the fonts come from the internet. The restaurant side is in restaurant.js.
'use strict';
const PRODUCTS = [
  { id: 'cups', name: 'Paper cups with lids', pack: 'Pack of 50', price: 600 },
  { id: 'boxes', name: 'Kraft food boxes', pack: 'Pack of 50', price: 950 },
  { id: 'bags', name: 'Paper carrier bags', pack: 'Pack of 100', price: 850 },
];
const LOCKER_FEE = 249, CBD_FEE = 150, CBD_FREE_FROM = 5000, FAR_KM = 15;
const LK = window.LOCKERS.map(([name, address, area, lat, lon, hours]) => ({ name, address, area, lat, lon, hours }));
const PLACES = {
  Kilimani: [-1.2921, 36.787], Westlands: [-1.2676, 36.8108], Karen: [-1.3197, 36.7073], 'Nairobi CBD': [-1.2864, 36.823], Embakasi: [-1.319, 36.9],
  Ruiru: [-1.1487, 36.963], Rongai: [-1.396, 36.751], Kitengela: [-1.4757, 36.9606], Kikuyu: [-1.2463, 36.6629], Nakuru: [-0.3031, 36.08], Thika: [-1.0388, 37.0834], Mombasa: [-4.0435, 39.6682],
};
const ADDRESSES = [
  { name: 'Mpaka Road, Westlands', fee: 320 }, { name: 'Yaya Centre, Kilimani', fee: 290 }, { name: 'Kimathi Street, Nairobi CBD', fee: 180, cbd: true },
  { name: 'Karen Shopping Centre', fee: 540 }, { name: 'Kiserian town', fee: null }, { name: 'Nakuru town', fee: null },
];
const fresh = () => ({
  step: 'shop', qty: { cups: 1, boxes: 1, bags: 1 }, name: '', phone: '', email: '', tried: false, bad: false,
  way: null, address: null, typed: '', hand: false, near: null, nearName: '', mine: false, refused: false, unknown: '', area: null, anyway: false, view: 'list', locker: null, closed: null, town: '', courier: '',
  pay: 'ready', at: 0, problem: false, tools: false, notes: true, tuma: true, loc: 'Kilimani', closing: false,
  side: 'customer', orders: null, mine: null, open: '', tab: 'all', ask: '', size: '', low: false, r: freshRestaurant(),
});
let S = fresh();
const $ = (id) => document.getElementById(id), app = $('app');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const kes = (n) => 'KES ' + Number(n).toLocaleString('en-US');
const wide = () => innerWidth >= 900;
const goods = () => PRODUCTS.reduce((t, p) => t + p.price * S.qty[p.id], 0);
const phoneOk = () => /^(?:\+?254|0)[17]\d{8}$/.test(S.phone.replace(/\s/g, ''));
const emailOk = () => /^\S+@\S+\.\S+$/.test(S.email);
const km = (a, l) => { const r = Math.PI / 180, x = Math.sin((l.lat - a[0]) * r / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(l.lat * r) * Math.sin((l.lon - a[1]) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
const far = (k) => (k < 0.95 ? Math.max(1, Math.round(k * 10)) * 100 + ' m' : k < 10 ? k.toFixed(1) + ' km' : Math.round(k) + ' km');
const near = () => LK.filter((l) => l !== S.closed).map((l) => ({ l, k: km(S.near, l) })).sort((a, b) => a.k - b.k);
const directions = (l) => `https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lon}`;
const hours = (l) => (l.hours ? 'Listed as open 24 hours' : 'Opening hours not given');
const handFee = () => (goods() >= CBD_FREE_FROM ? 0 : CBD_FEE);
const note = (t) => (S.notes ? `<div class="note"><b>Why it works this way:</b> ${t}</div>` : '');
const ICONS = {
  shop: '<path d="M3 9l1-5h16l1 5M4 9v11h16V9M9 20v-6h6v6"/>', bike: '<circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M15 6h2l2 8M5.5 17.5L9 10h7l-4 7.5H9"/>',
  lock: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M12 3v18"/>', bus: '<rect x="4" y="4" width="16" height="13" rx="2"/><path d="M4 11h16M8 17v3M16 17v3"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;

/** The delivery fee, or null while the customer still has something to choose. */
function fee() {
  if (S.way === 'pickup') return 0;
  if (S.way === 'locker') return S.locker && emailOk() ? LOCKER_FEE : null;
  if (S.way === 'manual') return S.town.trim() ? 0 : null;
  if (S.way === 'tuma' && S.address) return S.address.cbd && S.hand ? handFee() : S.tuma ? S.address.fee : null;
  return null;
}
const feeWords = () => (fee() === null ? 'Choose above' : S.way === 'manual' ? 'You pay the courier' : S.way === 'pickup' ? 'No delivery fee' : fee() === 0 ? 'Free' : kes(fee()));
const wayWords = () => ({ pickup: 'Pick up at our shop, Weithaga Building, Ukwala Road', tuma: (S.hand ? 'By hand, our own team, to ' : 'TumaBoda to ') + (S.address?.name ?? ''), locker: 'Chui locker: ' + (S.locker?.name ?? ''), manual: 'Courier or sacco to ' + S.town })[S.way];
const summary = () => `<div class="plain sum"><div><span>Products</span><span>${kes(goods())}</span></div><div><span>Delivery</span><span>${feeWords()}</span></div><div class="tot"><span>Total to pay now</span><span>${kes(goods() + (fee() || 0))}</span></div></div>`;

/* ---------- pages ---------- */
const P = {};
P.shop = () => `<h1>Your basket</h1><p class="sub">Three example products. Change the numbers to try a small or a large order.</p>
<div class="prods">${PRODUCTS.map((p) => `<div class="prod"><img src="img/${p.id}.jpg" alt=""><div><span class="t">${p.name}</span><span class="d">${p.pack} · ${kes(p.price)}</span><div class="qty"><button data-do="less" data-v="${p.id}" aria-label="One less, ${p.name}">−</button><b>${S.qty[p.id]}</b><button data-do="more" data-v="${p.id}" aria-label="One more, ${p.name}">+</button></div></div></div>`).join('')}</div>
<div class="end"><div class="plain sum"><div class="tot" style="border:0;margin:0;padding:0"><span>Products</span><span>${kes(goods())}</span></div></div><div class="row"><button class="btn f w" data-do="go" data-v="contact">${goods() ? 'Checkout' : 'Add a product first'}</button></div></div>`;

P.contact = () => { const bad = (ok) => (S.tried && !ok ? 'true' : 'false'), err = (ok, t) => (S.tried && !ok ? `<p class="err">${t}</p>` : '');
  return `<div class="narrow"><h1>Your details</h1><p class="sub">So we can confirm your order and reach you about delivery.</p><div class="plain">
<label for="name">Your name</label><input id="name" type="text" data-in="name" autocomplete="off" aria-invalid="${bad(S.name.trim())}" value="${esc(S.name)}">${err(S.name.trim(), 'Enter your name.')}
<label for="phone">Phone</label><input id="phone" type="tel" data-in="phone" autocomplete="off" placeholder="07XX XXX XXX" aria-invalid="${bad(phoneOk())}" value="${esc(S.phone)}">${err(phoneOk(), 'Enter a Kenyan mobile number, for example 0712 345 678.')}
<label for="email">Email (needed for a locker, optional for the others)</label><input id="email" type="email" data-in="email" autocomplete="off" aria-invalid="${bad(!S.email || emailOk())}" value="${esc(S.email)}">${err(!S.email || emailOk(), 'Check the email address.')}</div>
<div class="row"><button class="btn f w" data-do="contactNext">Continue</button></div><p style="text-align:center"><button class="link" data-do="example">Fill in example details</button></p>
${note('Asked first, once. Chui needs a phone number and an email for a locker, so we say so here and not as a surprise later.')}</div>`; };

P.items = () => `<div class="narrow"><h1>Check your items</h1><div class="plain sum">${PRODUCTS.filter((p) => S.qty[p.id]).map((p) => `<div><span>${S.qty[p.id]} × ${p.name}</span><span>${kes(p.price * S.qty[p.id])}</span></div>`).join('')}<div class="tot"><span>Products</span><span>${kes(goods())}</span></div></div>
<div class="row"><button class="btn f w" data-do="go" data-v="delivery">Items are right, continue</button><button class="btn w" data-do="go" data-v="shop">Change items</button></div></div>`;

const WAYS = [
  ['pickup', 'way-pickup.svg', 'Pick up at our shop', 'Weithaga Building, Ukwala Road, OTC, Nairobi CBD', 'No delivery fee', '', 'Choose pickup'],
  ['tuma', 'way-tuma.jpg', 'TumaBoda delivery to my doorstep', 'A rider brings it to your door. The price depends on your location.', 'Most convenient', 'By location', 'Choose TumaBoda'],
  ['locker', 'way-locker.svg', 'Chui delivery to a smart locker near you', 'Collect from a locker near you with a code Chui sends you.', 'Affordable', 'KES 249<small>flat fee</small>', 'Choose a locker'],
  ['manual', 'way-manual.svg', 'Manual delivery', 'For someone outside Nairobi. We send it by courier or sacco.', 'Outside Nairobi', 'Paid to courier', 'Choose manual delivery'],
];
// The "More info" window. Chui: only what Chui itself publishes. Nothing is promised that Chui has not confirmed.
const INFO = {
  pickup: { steps: ['You pay, and we pack your order.', 'We call you when it is ready.', 'You collect it at our shop.'], facts: [['Price', 'No delivery fee'], ['Where', 'Weithaga Building, along Ukwala Road, OTC, Nairobi CBD'], ['Good for', 'Anyone near town, and large orders']], know: ['Please wait for our call before you come.'] },
  tuma: { steps: ['You enter your address and see the exact price.', 'You pay, and we pack your order.', 'A TumaBoda rider brings it to your door.'], facts: [['Price', 'Depends on your location. You see it before you pay.'], ['Where', 'Nairobi and nearby. The page tells you at once if your address is too far.'], ['Good for', 'Getting it at your home, shop or office']], know: ['In the Nairobi CBD our own team can bring it for KES 150, or free on orders of KES 5,000 or more.', 'Keep your phone on, so the rider can reach you.'] },
  locker: { steps: ['You choose a locker near you.', 'We pack your order and hand it to Chui.', 'Chui sends you a code when it is in the locker.', 'You open the locker with the code and take your parcel.'], facts: [['Price', 'KES 249, the same for every locker'], ['Where', `${LK.length} lockers in and around Nairobi`], ['Open', 'Most lockers are listed as open 24 hours'], ['Collect within', '3 days'], ['Largest parcel', '61 × 36.5 × 38 cm, up to 25 kg'], ['Good for', 'When you are not at home, or want to pay less for delivery']], know: ['We need your email for a locker.', 'If a large order does not fit, we call you to agree another way.', 'If your locker is full, Chui may use the nearest other one.', 'If it is not collected in 3 days, it may come back to our shop.'] },
  manual: { steps: ['You tell us your town and the courier you like.', 'We call you to agree the courier and the cost.', 'We hand your order to the courier.', 'You pay the courier and receive your order.'], facts: [['Price', 'Paid to the courier. It is not in the total here.'], ['Where', 'Outside Nairobi, anywhere a courier or sacco goes'], ['Good for', 'Other towns, and places TumaBoda does not reach']], know: ['We agree the cost with you by phone before we send it.'] },
};
const waysPicture = (k, img) => `<span class="pic"><img src="img/${img}" alt="">${k === 'tuma' ? '<img class="lg" src="img/tumaboda-logo.svg" alt="TumaBoda">' : ''}</span>`;
// The restaurant side: the same windows, with what is different for a restaurant.
const R_INFO = { resto: ['tuma', 'TumaBoda to the restaurant'], restoPickup: ['pickup', 'Collect from the shop'], restoManual: ['manual', 'Courier'] };
const forRestaurant = () => ({
  resto: { steps: ['You pay for delivery by M-Pesa. The goods stay on your credit.', 'Moments checks and signs the order.', 'A TumaBoda rider brings it to your restaurant.'], facts: [['Price', `${kes(R_FEE)}, paid now by M-Pesa`], ['Good for', 'Getting stock without leaving the restaurant']], know: ['Delivery is never added to your credit.', 'Moments staff may change the delivery when that is quicker for you. We always tell you.'] },
  restoPickup: { ...INFO.pickup, steps: ['You send the order on credit.', 'Moments signs it, and we call you when it is ready.', 'You collect it at our shop.'], facts: INFO.pickup.facts.slice(0, 2) },
  restoManual: { ...INFO.manual, steps: ['You send the order on credit.', 'We call you to agree the courier and the cost.', 'You pay the courier and receive your order.'], facts: [['Price', 'Paid to the courier. It is not on your credit.'], ['Good for', 'Restaurants outside Nairobi']] },
});
function showInfo(key) {
  const rest = R_INFO[key], k = rest ? rest[0] : key, action = [rest ? 'rWay' : 'way', key], way = WAYS.find((x) => x[0] === k), img = way[1], title = rest ? rest[1] : way[2], choose = rest ? 'Choose this' : way[6];
  const i = rest ? forRestaurant()[key] : INFO[k], d = document.createElement('dialog');
  d.className = 'info'; d.setAttribute('aria-labelledby', 'info-title');
  d.innerHTML = `<div class="infotop">${waysPicture(k, img)}<button class="x" data-close aria-label="Close">×</button></div><div class="infobody"><h2 id="info-title">${title}</h2>
<h3>How it works</h3><ol>${i.steps.map((s) => `<li>${s}</li>`).join('')}</ol><dl>${i.facts.map(([t, v]) => `<div><dt>${t}</dt><dd>${v}</dd></div>`).join('')}</dl>
<h3>Good to know</h3><ul>${i.know.map((s) => `<li>${s}</li>`).join('')}</ul></div><div class="infoend"><button class="btn f" data-close data-do="${action[0]}" data-v="${action[1]}">${choose}</button><button class="btn" data-close>Close</button></div>`;
  // The window is outside the page part that is redrawn, so it takes itself away. A tap beside it closes it.
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.addEventListener('close', () => { d.remove(); if (document.activeElement === document.body) document.querySelector(`[data-info="${key}"]`)?.focus({ preventScroll: true }); });
  document.body.append(d); d.showModal(); d.querySelector('.x').focus();
}
P.delivery = () => { const f = fee(), ready = f !== null;
  const wait = S.way === 'locker' ? (S.locker ? 'Enter your email to continue' : 'Choose a locker to continue') : S.way === 'manual' ? 'Enter your town to continue' : 'Choose your address to continue';
  return `<h1>How would you like to receive your order?</h1><p class="sub">Tap a choice, or tap More info to read about it first.</p>
<div class="cards">${WAYS.map(([k, img, t, d, tag, price, choose]) => { const on = S.way === k; return `<div class="c ${on ? 'on' : ''}"><div class="h" data-card="${k}">${waysPicture(k, img)}<div class="ct"><h2 class="t">${t}</h2><span class="d">${d}</span><span class="tagline"><span class="tag">${tag}</span><span class="p">${price}</span></span></div><div class="acts"><button class="btn ${on ? 'chosen' : 'pickme'}" aria-pressed="${on}" data-do="way" data-v="${k}">${on ? '✓ Chosen' : choose}</button><button class="btn more" data-info="${k}" aria-label="More info: ${t}">More info</button></div></div>${!wide() && on ? `<div class="body">${W[k]()}</div>` : ''}</div>`; }).join('')}</div>
${wide() && S.way ? `<div class="panel">${W[S.way]()}</div>` : ''}
${S.way ? `<div class="end">${summary()}<div class="row"><button class="btn f w" data-do="toPay">${ready ? 'Continue to payment' : wait}</button></div></div>` : ''}
${note(S.way ? WHY[S.way] : 'All four choices are seen at once, each with its price, so nobody has to open one to learn what it costs.')}`; };
const WHY = {
  pickup: 'The address and directions are here, so nobody has to look for the shop on another page.',
  tuma: 'The exact price shows before payment. Hand delivery by our own team appears here only when the address is in the CBD. If TumaBoda cannot help, the page says so and offers another way.',
  locker: 'Nearest first, with the distance, because that is what people choose by. We never say a locker has free space, because Chui does not tell us that reliably.',
  manual: 'The transport cost is agreed by phone and paid to the courier, so it is not in this total. We say that before payment.',
};
const elsewhere = (first) => `<div class="row"><button class="btn ${first}" data-do="way" data-v="locker">See lockers near you</button><button class="btn" data-do="way" data-v="manual">Manual delivery</button></div>`;
const W = {
  pickup: () => `<b>Moments Packaging shop</b><p>Weithaga Building, along Ukwala Road, OTC, Nairobi CBD</p><p>We call you when your order is ready to collect.</p><div class="row"><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=Moments%20Packaging%20(K)%20Ltd%2C%20Ukwala%20Road%2C%20Nairobi">Get directions</a></div>`,
  tuma() {
    const a = S.address; let h = `<label for="addr">Where should we deliver?</label><input id="addr" type="text" autocomplete="off" data-in="typed" placeholder="e.g. Yaya Centre or Westlands" value="${esc(a ? a.name : S.typed)}"><div id="sug"></div><div class="row"><button class="btn" data-do="addrHere">Use my location</button></div>`;
    if (S.refused) h += '<div class="box"><b>We could not get your location</b>That is fine. Type your address above.</div>';
    if (!a) return h;
    const down = !S.tuma, none = a.fee === null;
    if (a.cbd) h += `<div class="box"><b>You are in Nairobi CBD. Who should bring it?</b><label class="radio"><input type="radio" name="who" data-do="hand" data-v="1" ${S.hand ? 'checked' : ''}>Our own team, by hand: ${goods() >= CBD_FREE_FROM ? 'free, because your order is KES 5,000 or more' : 'KES 150 (free on orders of KES 5,000 or more)'}</label>${down ? '<span class="d">TumaBoda is not available right now.</span>' : `<label class="radio"><input type="radio" name="who" data-do="hand" data-v="" ${S.hand ? '' : 'checked'}>TumaBoda rider: ${kes(a.fee)}</label>`}</div>`;
    else if (none) h += `<div class="box warn"><b>TumaBoda does not reach this address yet</b>You can still get your order another way:${elsewhere('f')}</div>`;
    else if (down) h += `<div class="box warn"><b>TumaBoda is not available right now</b>Your address is saved. Try again, or choose another way:<div class="row"><button class="btn" data-do="tumaBack">Try again</button></div>${elsewhere('')}</div>`;
    else h += `<div class="box"><b>Delivery to your door: ${kes(a.fee)}</b>Added to your total and paid now with your order.</div>`;
    return h;
  },
  locker() {
    if (S.locker) { const l = S.locker; return `<div class="two"><div><b>Your locker</b><h2>${esc(l.name)}</h2><div>${esc(l.address)}</div><div class="d">${l.area} · ${hours(l)}${S.near ? ` · about ${far(km(S.near, l))} from ${S.mine ? 'you' : esc(S.nearName)}` : ''}</div><div class="row"><a class="btn" target="_blank" rel="noopener" href="${directions(l)}">Directions</a><button class="btn" data-do="unpick">Change locker</button></div>${emailOk() ? '' : `<label for="email2">Your email, needed for a locker</label><input id="email2" type="email" data-in="email" data-redraw="1" autocomplete="off" value="${esc(S.email)}">`}</div><div class="box"><b>What happens next</b>1. We pack your order and hand it to Chui.<br>2. You get a message when it is in the locker, with a code from Chui to open it.<br>3. Please collect it within 3 days.</div></div>`; }
    let h = S.closed ? `<div class="box warn" style="margin:0 0 14px"><b>${esc(S.closed.name)} has just closed</b>Nothing was charged. Please choose another locker. These are the nearest to it.</div>` : '';
    h += `<label for="where">Find a locker near</label><input id="where" type="text" autocomplete="off" data-in="where" placeholder="Type your area, e.g. Kilimani" value="${S.near && !S.mine && !S.closed ? esc(S.nearName) : ''}"><div id="sug"></div><div class="row"><button class="btn" data-do="here">Use my location</button></div>`;
    if (S.refused) h += '<div class="box"><b>We could not get your location</b>That is fine. Type your area above, or pick it from the list below.</div>';
    if (S.unknown) h += `<div class="box"><b>This practice page does not know “${esc(S.unknown)}”</b>It knows ${Object.keys(PLACES).join(', ')}. The real page would find any place.</div>`;
    if (S.near) {
      const all = near();
      if (all[0].k > FAR_KM && !S.anyway) return h + `<div class="box warn"><b>No locker near ${S.mine ? 'you' : esc(S.nearName)} yet</b>Lockers are in and around Nairobi only. The nearest is ${esc(all[0].l.name)}, about ${far(all[0].k)} away.<div class="row"><button class="btn f" data-do="way" data-v="manual">Manual delivery</button><button class="btn" data-do="anyway">Show lockers anyway</button></div></div>`;
      const top = all.slice(0, 4), list = top.map((x, i) => row(x.l, i, x.k)).join(''), more = '<button class="link" data-do="areas">See all lockers by area</button>';
      if (!wide()) h += `<div class="seg"><button data-do="view" data-v="list" aria-pressed="${S.view === 'list'}" class="${S.view === 'list' ? 'on' : ''}">List</button><button data-do="view" data-v="map" aria-pressed="${S.view === 'map'}" class="${S.view === 'map' ? 'on' : ''}">Map</button></div>`;
      h += `<p class="d">Nearest to ${S.closed ? esc(S.closed.name) : S.mine ? 'you' : esc(S.nearName)} first. Distances are in a straight line.</p>`;
      if (wide()) return h + `<div class="two"><div>${list}${more}</div><div id="map"></div></div>`;
      return h + (S.view === 'map' ? `<div id="map"></div>${list}` : list) + more;
    }
    const by = {}; LK.forEach((l) => l !== S.closed && (by[l.area] ||= []).push(l));
    if (S.area) return h + `<div><button class="link" data-do="areas">Back to all areas</button></div><b>${S.area}</b>${by[S.area].sort((a, b) => a.name.localeCompare(b.name)).map((l, i) => row(l, i)).join('')}`;
    return h + `<p style="margin-top:16px"><b>Or choose by area</b></p><div class="areas">${Object.keys(by).sort().map((a) => `<button class="area" data-do="area" data-v="${esc(a)}">${a}<span>${by[a].length} lockers</span></button>`).join('')}</div>`;
  },
  manual: () => `<label for="town">Town or area</label><input id="town" type="text" autocomplete="off" data-in="town" data-redraw="1" placeholder="e.g. Nakuru" value="${esc(S.town)}"><label for="courier">Courier or sacco you prefer (optional)</label><input id="courier" type="text" autocomplete="off" data-in="courier" placeholder="Leave blank and we will agree it by phone" value="${esc(S.courier)}"><div class="box"><b>You pay the courier</b>The transport cost is separate from this order. We call you to agree it before we send your parcel.</div>`,
};
const row = (l, i, k) => `<div class="l"><div class="n">${i + 1}</div><div><b>${esc(l.name)}</b><span class="d">${esc(l.address)}</span><span class="d">${l.area} · ${hours(l)}</span><div class="row"><button class="btn f" data-do="pick" data-v="${LK.indexOf(l)}">Choose this locker</button><a class="btn" target="_blank" rel="noopener" href="${directions(l)}">Directions</a></div></div><div class="km">${k === undefined ? '' : far(k)}</div></div>`;

P.pay = () => { const total = goods() + fee();
  if (S.pay === 'wait') return `<div class="narrow"><div class="phone"><h1>Check your phone</h1><p>We sent an M-Pesa request for <b>${kes(total)}</b> to ${esc(S.phone)}.<br>Enter your M-Pesa PIN there.</p><div class="box warn"><b>Pretend payment. No money moves.</b>Choose what the customer does:<div class="row" style="justify-content:center"><button class="btn f" data-do="paid">Pays</button><button class="btn" data-do="payAs" data-v="cancelled">Cancels</button><button class="btn" data-do="payAs" data-v="silent">No answer</button></div></div></div></div>`;
  const msg = S.pay === 'cancelled' ? ['The payment was not completed', 'You were not charged. Your order is saved, so you can try again.'] : S.pay === 'silent' ? ['We have not heard from M-Pesa yet', 'If you entered your PIN, please wait a moment before trying again, so that you do not pay twice.'] : null;
  return `<div class="narrow"><h1>Check and pay</h1>${msg ? `<div class="box warn"><b>${msg[0]}</b>${msg[1]}</div>` : ''}<div class="plain"><span class="d">Delivery</span><b>${esc(wayWords())}</b><p><button class="link" data-do="go" data-v="delivery">Change delivery</button></p></div>${summary()}
<div class="plain"><span class="d">M-Pesa request goes to</span><b>${esc(S.phone)}</b></div><div class="row"><button class="btn f w" data-do="request">${msg ? 'Try again: pay ' : 'Pay '}${kes(total)} with M-Pesa</button></div>
${note('One payment covers the products and the delivery fee. The locker is checked again before the request is sent, so nobody pays for a closed one.')}</div>`; };

const TRACK = {
  pickup: ['Paid', 'Being prepared', 'Ready to collect', 'Collected'], tuma: ['Paid', 'Being prepared', 'Rider booked', 'On the way to you', 'Delivered'], hand: ['Paid', 'Being prepared', 'On the way to you', 'Delivered'],
  locker: ['Paid', 'Being prepared', 'On the way to the locker', 'In the locker', 'Collected'], manual: ['Paid', 'Being prepared', 'Sent with the courier', 'Received'],
};
const kind = () => (S.way === 'tuma' && S.hand ? 'hand' : S.way);
const MSG = {
  'Paid': () => ['Moments Packaging', `Thank you${S.name ? ', ' + esc(S.name.split(' ')[0]) : ''}. We received ${esc(mine().paidFor)}.`],
  'Ready to collect': () => ['Moments Packaging', 'Your order is ready to collect at Weithaga Building, Ukwala Road.'],
  'Rider booked': () => ['Moments Packaging', 'A TumaBoda rider is booked for your order. You can follow it on this page.'],
  'On the way to you': () => ['Moments Packaging', 'Your order is on the way to ' + esc(S.address?.name) + '.'],
  'On the way to the locker': () => ['Moments Packaging', `Your order is on the way to the locker at ${esc(S.locker?.name)}.`],
  'In the locker': () => ['Chui (example)', `Your parcel is in the locker at ${esc(S.locker?.name)}. The code to open it comes in this message. Please collect it within 3 days.`],
  'Sent with the courier': () => ['Moments Packaging', `Your parcel to ${esc(S.town)} is with the courier.`],
  'Collected': () => ['Moments Packaging', 'You have collected your order. Thank you.'], 'Delivered': () => ['Moments Packaging', 'Your order was delivered. Thank you.'], 'Received': () => ['Moments Packaging', 'Your order was received. Thank you.'],
};
P.track = () => { mine(); const T = TRACK[kind()], now = T[S.at], last = S.at === T.length - 1;
  const got = T.slice(0, S.at + 1).filter((t) => MSG[t]).reverse();
  return `<div class="two"><div><h1>${S.at === 0 ? 'Thank you, your order is in' : 'Your order'}</h1><p class="sub">Order TEST-1001 · ${esc(wayWords())}</p><div class="plain"><ol class="track">${T.map((t, i) => `<li class="${i < S.at ? 'done' : i === S.at && !S.problem ? 'now' : i === S.at ? 'done' : ''}">${t}</li>`).join('')}${S.problem ? '<li class="now">Not collected in 3 days, coming back to us</li>' : ''}</ol>
${S.problem ? '<div class="box warn"><b>Your parcel is on its way back to our shop</b>We will call you to agree the next step.</div>' : now === 'In the locker' ? `<div class="box"><b>Collect from ${esc(S.locker.name)}</b>${esc(S.locker.address)}. Use the code Chui sent you. Please collect it within 3 days.<div class="row"><a class="btn" target="_blank" rel="noopener" href="${directions(S.locker)}">Directions</a></div></div>` : ''}</div>
<div class="box warn"><b>Practice: move the order on</b>In real life our team, TumaBoda or Chui does this.<div class="row">${last || S.problem ? '<button class="btn f" data-do="restart">Start again</button>' : `<button class="btn f" data-do="next">Next: ${T[S.at + 1]}</button>`}${now === 'In the locker' && !S.problem ? '<button class="btn" data-do="problem">Not collected in 3 days</button>' : ''}<button class="btn" data-do="side" data-v="staff">See this order as staff</button></div></div></div>
<div><h2 style="margin-top:6px">Messages the customer gets</h2><p class="d">Examples only. Nothing is sent.</p>${got.map((t) => { const [who, text] = MSG[t](); return `<div class="msg"><small>${who}</small>${text}</div>`; }).join('')}${note('The customer can always see where the order is, and hears from us at each change that matters to them.')}</div></div>`; };

/* ---------- ready-made cases, for showing the journey ---------- */
const WHO = { name: 'Amina Test', phone: '0712 345 678', email: 'amina@example.com' };
const lockerNamed = (n) => LK.find((l) => l.name === n);
const kil = { near: PLACES.Kilimani, nearName: 'Kilimani' }, chosen = { way: 'locker', ...kil, locker: lockerNamed('Prestige Plaza') };
const CASES = {
  basket: ['Basket', {}], details: ['Details', { step: 'contact', ...WHO }], items: ['Check items', { step: 'items' }], four: ['Four choices', { step: 'delivery' }], infotuma: ['More info: TumaBoda', { step: 'delivery', info: 'tuma' }], infolocker: ['More info: Chui locker', { step: 'delivery', info: 'locker' }], pickup: ['Pickup', { step: 'delivery', way: 'pickup' }],
  door: ['TumaBoda price', { step: 'delivery', way: 'tuma', address: ADDRESSES[0] }], cbd: ['CBD by hand', { step: 'delivery', way: 'tuma', address: ADDRESSES[2], hand: true }], cbdfree: ['CBD, free from 5,000', { step: 'delivery', way: 'tuma', address: ADDRESSES[2], hand: true, qty: { cups: 3, boxes: 2, bags: 2 } }],
  out: ['TumaBoda cannot reach', { step: 'delivery', way: 'tuma', address: ADDRESSES[4] }], down: ['TumaBoda not available', { step: 'delivery', way: 'tuma', address: ADDRESSES[0], tuma: false }],
  lockers: ['Lockers near Kilimani', { step: 'delivery', way: 'locker', ...kil }], lockermap: ['Locker map', { step: 'delivery', way: 'locker', ...kil, view: 'map' }], areas: ['Lockers by area', { step: 'delivery', way: 'locker' }], refused: ['Location refused', { step: 'delivery', way: 'locker', refused: true, loc: 'refused' }],
  nakuru: ['No locker near', { step: 'delivery', way: 'locker', near: PLACES.Nakuru, nearName: 'Nakuru' }], chosen: ['Locker chosen', { step: 'delivery', ...chosen }], closed: ['Locker just closed', { step: 'delivery', way: 'locker', closed: chosen.locker, near: [chosen.locker.lat, chosen.locker.lon], nearName: 'Prestige Plaza' }],
  manual: ['Manual delivery', { step: 'delivery', way: 'manual', town: 'Nakuru' }], pay: ['Payment', { step: 'pay', ...chosen }], waiting: ['M-Pesa request', { step: 'pay', ...chosen, pay: 'wait' }], cancelled: ['Payment cancelled', { step: 'pay', ...chosen, pay: 'cancelled' }],
  paid: ['Order received', { step: 'track', ...chosen }], inlocker: ['In the locker', { step: 'track', ...chosen, at: 3 }], notcollected: ['Not collected', { step: 'track', ...chosen, at: 3, problem: true }], collected: ['Collected', { step: 'track', ...chosen, at: 4 }],
};
const openCase = (k) => { const c = CASES[k] || R_CASES[k] || STAFF_CASES[k]; S = { ...fresh(), notes: S.notes, ...WHO, ...c[1] }; if (c[2]) c[2](openOrder()); };

/* ---------- what each button does ---------- */
const locate = () => (S.loc === 'refused' ? null : S.loc);
const DO = {
  ...STAFF_DO, ...R_DO,
  go: (v) => { if (v !== 'contact' || goods()) S.step = v; }, more: (v) => { S.qty[v]++; }, less: (v) => { S.qty[v] = Math.max(0, S.qty[v] - 1); },
  example: () => Object.assign(S, WHO, { tried: false }), contactNext: () => { S.tried = true; if (S.name.trim() && phoneOk() && (!S.email || emailOk())) Object.assign(S, { step: 'items', tried: false }); },
  way: (v) => Object.assign(S, { way: v, refused: false, unknown: '' }), hand: (v) => { S.hand = !!v; }, tumaBack: () => { S.tuma = true; },
  addr: (v) => { const a = ADDRESSES[v]; Object.assign(S, { address: a, typed: '', refused: false, hand: !!a.cbd }); },
  addrHere: () => { const p = locate(); if (!p) Object.assign(S, { refused: true, address: null }); else DO.addr(p === 'Nakuru' ? 5 : 1); },
  place: (v) => Object.assign(S, { near: PLACES[v], nearName: v, mine: false, refused: false, unknown: '', area: null, anyway: false, closed: null }),
  here: () => { const p = locate(); if (!p) Object.assign(S, { refused: true, near: null, area: null }); else { DO.place(p); S.mine = true; } },
  areas: () => Object.assign(S, { near: null, mine: false, area: null, unknown: '' }), area: (v) => { S.area = v; }, anyway: () => { S.anyway = true; }, view: (v) => { S.view = v; },
  pick: (v) => Object.assign(S, { locker: LK[v], closed: null }), unpick: () => { S.locker = null; },
  toPay: () => { if (fee() !== null) Object.assign(S, { step: 'pay', pay: 'ready' }); },
  request: () => { if (S.closing && S.way === 'locker') Object.assign(S, { step: 'delivery', closed: S.locker, near: [S.locker.lat, S.locker.lon], nearName: S.locker.name, mine: false, anyway: false, locker: null, closing: false }); else S.pay = 'wait'; },
  paid: () => Object.assign(S, { step: 'track', at: 0, problem: false, mine: null }), payAs: (v) => { S.pay = v; }, next: () => { S.at++; S.mine = null; }, problem: () => { S.problem = true; S.mine = null; }, restart: () => { S = { ...fresh(), notes: S.notes, side: S.side }; },
  tools: () => { S.tools = !S.tools; }, notes: () => { S.notes = !S.notes; }, lowSet: (v) => { S.low = !!v; }, tumaSet: (v) => { S.tuma = !!v; if (!v && S.address?.cbd) S.hand = true; }, locSet: (v) => { S.loc = v; }, closing: () => { S.closing = !S.closing; }, case: (v) => { openCase(v); },
};
const STAY = ['lowSet', 'more', 'less', 'tools', 'notes', 'tumaSet', 'locSet', 'closing', 'hand', 'view', 'next', 'problem', 'example', 'contactNext'];

function draw() {
  document.querySelectorAll('dialog.info').forEach((d) => d.remove()); if (S.info) { const k = S.info; S.info = null; setTimeout(() => showInfo(k)); }
  const on = (b) => (b ? 'on' : ''), chip = (d, v, t, b) => `<button data-do="${d}" data-v="${v}" class="${on(b)}" aria-pressed="${!!b}">${t}</button>`;
  const staff = S.side === 'staff', side = (v, t) => `<button data-do="side" data-v="${v}" class="${on(S.side === v)}" aria-pressed="${S.side === v}">${t}</button>`;
  $('bar').innerHTML = `<div class="barrow"><span><b>TEST.</b> Practice page. No order, payment or message is real.</span><span class="sides">${side('customer', 'Customer')}${side('restaurant', 'Restaurant')}${side('staff', 'Staff')}</span><button data-do="tools" aria-expanded="${S.tools}">${S.tools ? 'Close' : 'Try cases'}</button></div>${S.tools ? `<div class="tools"><div>${[['Customer: jump to', CASES], ['Restaurant: jump to', R_CASES], ['Staff: jump to', STAFF_CASES]].map(([t, list]) => `<div><b>${t}</b><div class="chips">${Object.entries(list).map(([k, c]) => chip('case', k, c[0])).join('')}</div></div>`).join('')}
<div><b>TumaBoda</b><div class="chips">${chip('tumaSet', '1', 'Available', S.tuma)}${chip('tumaSet', '', 'Not available', !S.tuma)}${chip('lowSet', '', 'Balance is enough', !S.low)}${chip('lowSet', '1', 'Balance is too low', S.low)}</div></div><div><b>When “Use my location” is tapped</b><div class="chips">${chip('locSet', 'Kilimani', 'Customer is in Kilimani', S.loc === 'Kilimani')}${chip('locSet', 'Nakuru', 'Customer is in Nakuru', S.loc === 'Nakuru')}${chip('locSet', 'refused', 'Customer refuses', S.loc === 'refused')}</div></div>
<div><b>Other</b><div class="chips">${chip('closing', '', 'The locker closes just before payment', S.closing)}${chip('notes', '', 'Show the reasons', S.notes)}${chip('restart', '', 'Start again')}</div></div></div></div>` : ''}`;
  $('steps').hidden = S.side !== 'customer'; document.body.classList.toggle('staff', staff); if (staff) { $('basket').textContent = 'Staff pages (example)'; app.innerHTML = staffPage(); return; }
  if (S.side === 'restaurant') { $('basket').textContent = 'Restaurant pages (example)'; app.innerHTML = restaurantPage(); return; }
  const order = ['shop', 'contact', 'items', 'delivery', 'pay', 'track'], i = order.indexOf(S.step);
  $('steps').innerHTML = ['Basket', 'Details', 'Items', 'Delivery', 'Pay', 'Track'].map((t, n) => `<span class="${n < i ? 'done' : n === i ? 'now' : ''}">${t}</span>`).join('');
  const count = Object.values(S.qty).reduce((a, b) => a + b, 0); $('basket').textContent = `Basket: ${count} ${count === 1 ? 'pack' : 'packs'}`;
  app.innerHTML = P[S.step](); drawMap();
}
function drawMap() {
  const m = $('map'); if (!m) return;
  if (!window.L) { m.textContent = 'The map did not load. The list works without it.'; return; }
  const top = near().slice(0, 4), M = L.map(m, { scrollWheelZoom: false, maxZoom: 16 }), pin = (at, html, cls) => L.marker(at, { icon: L.divIcon({ className: cls, html }) }).addTo(M);
  const lines = (list) => list.map((q) => q.flatMap((v, i) => (i % 2 ? [] : [[-v / 1e4, 36 + q[i + 1] / 1e4]]))), ink = L.canvas();
  M.attributionControl.setPrefix(false).addAttribution('Main roads © OpenStreetMap contributors');
  for (const [k, color, weight] of [['s', '#d9cdbb', 2], ['b', '#c9b18c', 4]]) L.polyline(lines(ROADS[k]), { color, weight, renderer: ink, interactive: false }).addTo(M);
  Object.entries(PLACES).filter(([n]) => n !== S.nearName).forEach(([n, at]) => L.marker(at, { interactive: false, keyboard: false, icon: L.divIcon({ className: 'place', html: n, iconSize: [90, 16] }) }).addTo(M));
  pin(S.near, '', 'pin me'); top.forEach((x, i) => pin([x.l.lat, x.l.lon], String(i + 1), 'pin').bindPopup(esc(x.l.name)));
  M.fitBounds([S.near, ...top.map((x) => [x.l.lat, x.l.lon])], { padding: [34, 34], animate: false });
}
document.addEventListener('click', (e) => {
  const info = e.target.closest('[data-info]'); if (info) return showInfo(info.dataset.info);
  // The whole card can be tapped as well as its button.
  const b = e.target.closest('[data-do]') || e.target.closest('[data-card]')?.querySelector('[data-do]'); if (!b) return;
  const what = b.dataset.do, before = S.step, v = b.dataset.v ?? '';
  DO[what](v); if (what === 'case') S.tools = false; draw();
  const again = document.querySelector(`[data-do="${what}"][data-v="${CSS.escape(v)}"]`) || document.querySelector(`[data-do="${what}"]`);
  if (S.side !== 'customer' || what === 'side') { if (['money', 'rGo', 'rPaid', 'rNot', 'rBack', 'rAgain', 'rStaff', 'side', 'tab', 'open', 'case', 'restart', 'step', 'sendAs'].includes(what)) scrollTo(0, 0); }
  else if (S.step !== before || what === 'case' || what === 'restart') scrollTo(0, 0);
  else if (!STAY.includes(what)) { const open = document.querySelector('.panel, .c.on'); if (open) scrollTo(0, scrollY + open.getBoundingClientRect().top - 70); }
  if (again) again.focus({ preventScroll: true });
});
const suggest = (names, d) => { const s = $('sug'); if (s) s.innerHTML = names.length ? `<div class="sug">${names.map(([v, t]) => `<button data-do="${d}" data-v="${v}">${t}</button>`).join('')}</div>` : ''; };
document.addEventListener('input', (e) => {
  const k = e.target.dataset.in, v = e.target.value; if (!k) return;
  if (k === 'where') return suggest(v ? Object.keys(PLACES).filter((p) => p.toLowerCase().includes(v.toLowerCase())).slice(0, 5).map((p) => [p, p]) : [], 'place');
  S[k] = v;
  if (k === 'typed') { S.address = null; const hit = ADDRESSES.map((a, i) => [i, a.name]).filter((a) => a[1].toLowerCase().includes(v.toLowerCase())); suggest(hit.length ? hit : ADDRESSES.map((a, i) => [i, a.name + ' (example)']), 'addr'); }
});
document.addEventListener('change', (e) => { if (e.target.dataset.redraw) setTimeout(() => { const f = document.activeElement?.id; draw(); if (f) $(f)?.focus(); }, 150); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !e.target.dataset?.in) return;
  const k = e.target.dataset.in, v = e.target.value.trim(); if (!v) return;
  if (k === 'where') { const hit = Object.keys(PLACES).find((p) => p.toLowerCase() === v.toLowerCase()) || Object.keys(PLACES).find((p) => p.toLowerCase().includes(v.toLowerCase())); if (hit) DO.place(hit); else Object.assign(S, { unknown: v, near: null, area: null }); draw(); }
  if (k === 'typed') document.querySelector('#sug button')?.click();
  if (['name', 'phone', 'email'].includes(k) && S.step === 'contact') { DO.contactNext(); draw(); }
});
let w = wide(); addEventListener('resize', () => { if (wide() !== w) { w = wide(); draw(); } });
const see = new URLSearchParams(location.search); if (see.has('plain')) S.notes = false; const want = () => see.get('see') || location.hash.slice(1), known = (k) => Object.hasOwn(CASES, k) || Object.hasOwn(R_CASES, k) || Object.hasOwn(STAFF_CASES, k);
if (known(want())) openCase(want());
addEventListener('hashchange', () => { const k = location.hash.slice(1); if (known(k)) { openCase(k); draw(); scrollTo(0, 0); } });
draw();
// Only for taking pictures: start the page at the opened choice.
if (see.has('focus') && S.side === 'customer' && S.way && S.step === 'delivery') { document.querySelector('header').hidden = true; $('steps').hidden = true; const o = document.querySelector(wide() ? 'h1' : '.c.on'); app.style.marginTop = -(o.offsetTop - $('bar').offsetHeight - 14) + 'px'; }
