// The restaurant side of the practice page: goods on credit, delivery paid by M-Pesa first. Everything is made up.
'use strict';
const R_NAME = 'Example Grill Test', R_GOODS = [[6, 'Paper cups with lids', 600], [4, 'Kraft food boxes', 950]], R_FEE = 320, R_LIMIT = 30000, R_USED = 8500;
const rGoods = () => R_GOODS.reduce((t, [n, , p]) => t + n * p, 0);
const freshRestaurant = () => ({ step: 'choose', way: null, pay: 'ready', tries: [], order: null });
const R_WAYS = { resto: 'TumaBoda to the restaurant', restoPickup: 'Collect from the shop', restoManual: 'Courier' };
const R_TRACK = { resto: ['Waiting for Moments to sign', 'Signed and ready', 'On its way', 'Delivered'], restoPickup: ['Waiting for Moments to sign', 'Signed and ready to collect', 'Collected'], restoManual: ['Waiting for Moments to sign', 'Signed and ready', 'On its way', 'Delivered'] };
const lowNotice = () => '<div class="box warn"><b>Delivery may be changed for this order</b>You can still choose TumaBoda. Moments staff may send it another way, so that it reaches you more easily. We will tell you if that happens.</div>';

function sendToMoments() {
  const r = S.r; r.step = 'track';
  r.order = { ref: 'TEST-R01', restaurant: true, own: true, who: R_NAME, phone: '0700 000 101', kind: r.way, at: 'tosign', place: r.way === 'restoPickup' ? 'Our shop, Ukwala Road' : 'Mpaka Road, Westlands', items: R_GOODS, fee: r.way === 'resto' ? R_FEE : 0, log: ['Order received'], mails: [] };
}
const R = {
  choose() {
    const r = S.r, w = (k, t, d, price) => `<div class="c rcard ${r.way === k ? 'on' : ''}" data-card="${k}"><div class="rway"><span><b>${t}</b><span class="d">${d}</span></span><b>${price}</b></div><div class="acts"><button class="btn ${r.way === k ? 'chosen' : 'pickme'}" data-do="rWay" data-v="${k}" aria-pressed="${r.way === k}" aria-label="Choose: ${t}">${r.way === k ? '✓ Chosen' : 'Choose'}</button><button class="btn more" data-info="${k}" aria-label="More info: ${t}">More info</button></div></div>`;
    return `<h1>Order on credit</h1><p class="sub">${R_NAME} orders goods now and pays for them later. Delivery is paid now.</p><div class="two"><div>
${w('resto', 'TumaBoda to the restaurant', 'Mpaka Road, Westlands', kes(R_FEE))}${low() ? lowNotice() : ''}${w('restoPickup', 'Collect from the shop', 'Ukwala Road, Nairobi CBD', 'No fee')}${w('restoManual', 'Courier', 'We agree the courier by phone. You pay the courier.', 'Paid to the courier')}</div>
<div><div class="plain sum">${R_GOODS.map(([n, t, p]) => `<div><span>${n} × ${t}</span><span>${kes(n * p)}</span></div>`).join('')}<div class="tot"><span>Goods, on credit</span><span>${kes(rGoods())}</span></div><div><span>Delivery, by M-Pesa now</span><span>${r.way ? (r.way === 'resto' ? kes(R_FEE) : 'Nothing now') : 'Choose first'}</span></div></div>
<div class="box"><b>Credit left after this order: ${kes(R_LIMIT - R_USED - rGoods())}</b>Delivery is never added to the credit.</div>
<div class="row"><button class="btn f w" data-do="rGo" ${r.way ? '' : 'disabled'}>${!r.way ? 'Choose delivery first' : r.way === 'resto' ? `Pay ${kes(R_FEE)} for delivery` : 'Send the order to Moments'}</button></div></div></div>
${note('Goods can wait for payment, but TumaBoda takes its money at once. So the restaurant pays for delivery first, and the order reaches Moments only after that.')}`;
  },
  pay() {
    const r = S.r, msg = { cancelled: ['The delivery payment was not completed', 'The order has not been sent to Moments yet. It is saved, so you can try again.'], silent: ['We have not heard from M-Pesa yet', 'The order has not been sent to Moments yet. If you entered your PIN, wait a moment before trying again, so that you do not pay twice.'] }[r.pay];
    if (r.pay === 'wait') return `<div class="narrow"><div class="phone"><h1>Check your phone</h1><p>We sent an M-Pesa request for <b>${kes(R_FEE)}</b>, for delivery only.<br>Enter your M-Pesa PIN there.</p><div class="box warn"><b>Pretend payment. No money moves.</b>Choose what the restaurant does:<div class="row" style="justify-content:center"><button class="btn f" data-do="rPaid">Pays</button><button class="btn" data-do="rNot" data-v="cancelled">Cancels</button><button class="btn" data-do="rNot" data-v="silent">No answer</button></div></div></div></div>`;
    return `<div class="narrow"><h1>Pay for delivery</h1><div class="box warn"><b>${msg[0]}</b>${msg[1]}</div><div class="row"><button class="btn f w" data-do="rGo">Try again: pay ${kes(R_FEE)} with M-Pesa</button><button class="btn w" data-do="rBack">Change delivery</button></div>
<div class="box"><b>Moments can see this too</b>Each try is kept in the staff payment records, completed or not.<div class="row"><button class="btn" data-do="money">See the staff records</button></div></div></div>`;
  },
  track() {
    const o = S.r.order, T = R_TRACK[o.kind], c = stepOf(o).c, mails = o.mails.filter((m) => m[0] === 'Restaurant');
    return `<div class="two"><div><h1>${c ? 'Your order' : 'Your order is with Moments'}</h1><p class="sub">Order ${o.ref} · ${R_WAYS[o.kind]}</p><div class="plain"><ol class="track">${T.map((t, i) => `<li class="${i < c ? 'done' : i === c ? 'now' : ''}">${t}</li>`).join('')}</ol>
${facts([['Goods, on credit', kes(rGoods())], ['Delivery', o.fee ? kes(o.fee) + ', paid by M-Pesa' : o.kind === 'restoPickup' ? 'No fee' : 'Paid to the courier']])}</div><div class="row"><button class="btn f" data-do="rStaff">See this order as staff</button><button class="btn" data-do="rAgain">Start again</button></div></div>
<div><h2 style="margin-top:6px">Emails the restaurant gets</h2><p class="d">Examples only. Nothing is sent.</p>${[...mails].reverse().map(([, t, x]) => `<div class="msg"><small>${t}</small>${x}</div>`).join('') || '<p class="d">None yet. The first comes when Moments signs.</p>'}${note('“Signed and ready” is said at signing. “On its way” is said only once the parcel has really left.')}</div></div>`;
  },
};
const restaurantPage = () => R[S.r.step]();
/** Emails a restaurant gets as its order moves. */
function tellRestaurant(o, to) {
  const say = (t, x) => o.mails.push(['Restaurant', t, x]);
  if (o.at === 'tosign' && to !== 'tosign') say('Signed and ready', `Moments has signed order ${o.ref}. It is ready.`);
  if (to === 'out') say('On its way', `Order ${o.ref} has left our shop.`);
  if (to === 'done') say(o.kind === 'restoPickup' ? 'Collected' : 'Delivered', `Order ${o.ref} is complete. Thank you.`);
}
const R_DO = {
  rWay: (v) => { S.r.way = v; }, rBack: () => Object.assign(S.r, { step: 'choose', pay: 'ready' }), rAgain: () => { S.r = freshRestaurant(); },
  rGo: () => { const r = S.r; if (!r.way) return; if (r.way === 'resto') Object.assign(r, { step: 'pay', pay: 'wait' }); else sendToMoments(); },
  rPaid: () => { S.r.tries.push('Paid'); sendToMoments(); }, rNot: (v) => { S.r.tries.push(v === 'cancelled' ? 'Cancelled' : 'No answer'); S.r.pay = v; },
  rStaff: () => { S.side = 'staff'; S.tab = 'restaurant'; S.open = S.r.order.ref; }, money: () => { S.side = 'staff'; S.tab = 'money'; S.open = ''; },
};
const R_CASES = {
  rchoose: ['Order on credit', { side: 'restaurant' }, () => { S.r.way = 'resto'; }], rlow: ['TumaBoda balance too low', { side: 'restaurant', low: true }, () => { S.r.way = 'resto'; }],
  rwait: ['Delivery paid first', { side: 'restaurant' }, () => Object.assign(S.r, { way: 'resto', step: 'pay', pay: 'wait' })], rcancel: ['Delivery not paid', { side: 'restaurant' }, () => { Object.assign(S.r, { way: 'resto', step: 'pay', pay: 'cancelled', tries: ['Cancelled'] }); }],
  rsent: ['Waiting to be signed', { side: 'restaurant' }, () => { S.r.way = 'resto'; S.r.tries = ['Paid']; sendToMoments(); }],
  rsigned: ['Signed and ready', { side: 'restaurant' }, () => { S.r.way = 'resto'; S.r.tries = ['Paid']; sendToMoments(); move(S.r.order, 'rider'); }],
  rswitched: ['Sent another way', { side: 'restaurant', low: true }, () => { S.r.way = 'resto'; S.r.tries = ['Paid']; sendToMoments(); bookRider(S.r.order); anotherWay(S.r.order, 'manual'); }],
};
