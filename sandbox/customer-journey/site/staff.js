// The staff side of the practice page. Fixed, made-up orders only: nothing is read from or sent to any server.
'use strict';
const SIZE = { S: 'Small', M: 'Medium', L: 'Large' };
const KIND = { pickup: 'Pickup', manual: 'Manual', hand: 'CBD by hand', tuma: 'TumaBoda', locker: 'Chui Delivery', resto: 'Restaurant, TumaBoda', restoPickup: 'Restaurant, collects', restoManual: 'Restaurant, courier' };
// Each step: label, what to do, staff button [words, next step], practice buttons (what others do), customer's step, board column.
const paid = { l: 'Paid', h: 'Payment received. Mark payment verified once confirmed.', b: ['Mark payment verified', 'verified'], c: 0, col: 'New' };
const verified = { l: 'Payment verified', h: 'Start production when ready.', b: ['Start production', 'making'], c: 0, col: 'New' };
const making = (h, words, next = 'ready') => ({ l: 'In production', h, b: [words, next], c: 1, col: 'In production' });
const done = (l, c) => ({ l, h: 'Nothing more to do.', c, col: 'Completed' });
const STEP = {
  pickup: { paid, verified, making: making('Being prepared. Mark ready for pickup once packed.', 'Mark ready for pickup'), ready: { l: 'Ready for pickup', h: 'Call the customer. Mark picked up once they arrive.', b: ['Mark picked up', 'done'], c: 2, col: 'Ready' }, done: done('Picked up', 3) },
  manual: { paid, verified, making: making('Being prepared. Agree the courier and the cost with the customer.', 'Mark ready for courier handoff'), ready: { l: 'Ready for courier handoff', h: 'Mark out for delivery once the courier has it.', b: ['Mark out for delivery', 'out'], c: 1, col: 'Ready' }, out: { l: 'Out for delivery', h: 'Mark completed once the customer confirms receipt.', b: ['Mark completed', 'done'], c: 2, col: 'Out for delivery' }, done: done('Completed', 3) },
  hand: { paid, verified, making: making('Being prepared for our own team to carry.', 'Mark ready for our team'), ready: { l: 'Ready for our team', h: 'Give it to the person who will carry it.', b: ['Mark out for delivery', 'out'], c: 1, col: 'Ready' }, out: { l: 'Out for delivery', h: 'Mark completed once it is handed over.', b: ['Mark completed', 'done'], c: 2, col: 'Out for delivery' }, done: done('Completed', 3) },
  tuma: { paid: { ...paid, h: 'Payment confirmed. Start production when ready.', b: ['Start production', 'making'] }, making: making('Being prepared. A rider is booked when you mark it ready, and that costs money, so pack it first.', 'Mark ready for rider pickup', 'rider'),
    norider: { l: 'Booking failed', h: 'No rider is coming. Try again, or send it another way.', c: 1, col: 'Ready' }, rider: { l: 'Rider assigned', h: 'A rider is heading to the shop. No action needed.', p: [['The rider collects it', 'out']], c: 2, col: 'Ready' },
    out: { l: 'In transit', h: 'TumaBoda has the parcel. No action needed.', p: [['The rider delivers it', 'done']], c: 3, col: 'Out for delivery' }, done: done('Completed', 4) },
  locker: { paid, verified, making: { ...making('Being prepared. Mark packed once it is ready.', 'Mark packed', 'tobook'), chui: 'Preparing' }, tobook: { l: 'Ready to book', h: 'Packed. Book the parcel with Chui below.', c: 1, col: 'Ready', chui: 'Ready to book' },
    booked: { l: 'Parcel booked', h: 'Print the label and hand the parcel over to Chui.', p: [['Chui takes the parcel', 'out']], c: 1, col: 'Ready', chui: 'Booked' }, out: { l: 'On the way to the locker', h: 'Chui has the parcel. No action needed.', p: [['It reaches the locker', 'inlocker']], c: 2, col: 'Out for delivery', chui: 'On the way' },
    inlocker: { l: 'In the locker', h: 'Waiting for the customer to collect it. Chui has sent them the code.', p: [['The customer collects it', 'done'], ['Not collected in 3 days', 'back']], c: 3, col: 'Out for delivery', chui: 'In the locker' },
    back: { l: 'Not collected, coming back', h: 'Call the customer to agree the next step.', p: [['It arrives back at the shop', 'returned']], c: 3, col: 'Out for delivery', chui: 'Needs attention' }, returned: { l: 'Back with us', h: 'Call the customer, then book again or send another way.', c: 3, col: 'Ready', chui: 'Needs attention' }, done: { ...done('Collected', 4), chui: 'Collected' } },
};
const toSign = (h) => ({ l: 'Waiting for signature', h, b: ['Sign the order', 'signed'], c: 0, col: 'New' });
STEP.tuma.unclear = { l: 'Booking not confirmed', h: 'TumaBoda did not answer. Check before doing anything else.', c: 1, col: 'Ready' };
Object.assign(STEP, {
  resto: { tosign: toSign('The delivery fee is paid. TumaBoda is booked as soon as you sign.'), norider: { ...STEP.tuma.norider, h: 'TumaBoda did not take this order. Try again, or send it another way.' }, rider: { ...STEP.tuma.rider, c: 1 }, out: { ...STEP.tuma.out, c: 2 }, done: done('Completed', 3) },
  restoPickup: { tosign: toSign('The restaurant collects this order. TumaBoda is never booked for it.'), ready: { l: 'Ready to collect', h: 'Mark collected once the restaurant has it. TumaBoda is not booked.', b: ['Mark collected', 'done'], c: 1, col: 'Ready' }, done: done('Collected', 2) },
  restoManual: { tosign: toSign('Agree the courier with the restaurant, then sign.'), ready: { l: 'Ready for courier handoff', h: 'Mark out for delivery once the courier has it.', b: ['Mark out for delivery', 'out'], c: 1, col: 'Ready' }, out: { l: 'Out for delivery', h: 'Mark completed once the restaurant confirms receipt.', b: ['Mark completed', 'done'], c: 2, col: 'Out for delivery' }, done: done('Completed', 3) },
});
const COLS = ['New', 'In production', 'Ready', 'Out for delivery', 'Completed'], CHUI_COLS = ['New', 'Preparing', 'Ready to book', 'Booked', 'On the way', 'In the locker', 'Needs attention', 'Collected'];
const TABS = { all: 'All Orders', attention: 'Needs Attention', pickup: 'Pickup', manual: 'Manual Delivery', hand: 'CBD / Hand Delivery', tuma: 'TumaBoda', locker: 'Chui Delivery', restaurant: 'Restaurants', money: 'Money' };

/** The made-up orders every visit starts with. */
function staffOrders() {
  const cups = (n) => [n, 'Paper cups with lids', 600], boxes = (n) => [n, 'Kraft food boxes', 950], bags = (n) => [n, 'Paper carrier bags', 850];
  const o = (n, who, kind, at, place, items, fee, more) => ({ ref: 'TEST-' + n, who, phone: '0700 000 0' + String(n).slice(2), kind, at, place, items, fee, log: [], ...more });
  const at = (name) => ({ locker: LK.find((l) => l.name === name) }), sent = (n, size) => ({ parcel: { size, n: 1 } });
  return [
    o(1002, 'Brian Test', 'locker', 'paid', '', [cups(1), bags(1)], 249, { ...at('Prestige Plaza'), hint: 'S' }),
    o(1003, 'Carol Test', 'locker', 'tobook', '', [cups(3), boxes(2)], 249, { ...at('Prestige Plaza'), hint: 'M' }),
    o(1004, 'David Test', 'locker', 'tobook', '', [boxes(40)], 249, { ...at('Prestige Plaza'), hint: 'L', big: true }),
    o(1005, 'Esther Test', 'locker', 'inlocker', '', [bags(3)], 249, { ...at('Prestige Plaza'), hint: 'M', ...sent(1005, 'M'), days: 2 }),
    o(1006, 'Felix Test', 'locker', 'returned', '', [boxes(2)], 249, { ...at('Prestige Plaza'), hint: 'M', ...sent(1006, 'M') }),
    o(1007, 'Grace Test', 'tuma', 'making', 'Yaya Centre, Kilimani', [cups(4)], 290),
    o(1008, 'Hassan Test', 'tuma', 'norider', 'Mpaka Road, Westlands', [boxes(1)], 320),
    o(1009, 'Irene Test', 'hand', 'ready', 'Kimathi Street, Nairobi CBD', [bags(2)], 150),
    o(1010, 'James Test', 'manual', 'making', 'Nakuru, by courier', [boxes(6)], 0),
    o(1011, 'Khadija Test', 'pickup', 'ready', 'Our shop, Ukwala Road', [cups(2)], 0),
    o(1013, 'Mary Test', 'tuma', 'unclear', 'Mpaka Road, Westlands', [cups(2)], 320, { group: ['TEST-1013', 'TEST-1014'] }),
    o(1014, 'Noah Test', 'tuma', 'unclear', 'Yaya Centre, Kilimani', [bags(2)], 290, { group: ['TEST-1013', 'TEST-1014'] }),
    o('R02', 'Sample Cafe Test', 'resto', 'tosign', 'Kimathi Street, Nairobi CBD', [cups(10)], 180, { phone: '0700 000 102', restaurant: true, mails: [] }),
    o(1012, 'Liam Test', 'locker', 'done', '', [cups(1)], 249, { ...at('Prestige Plaza'), hint: 'S', ...sent(1012, 'S') }),
  ];
}
const firstStep = (k, c) => Object.keys(STEP[k]).find((s) => STEP[k][s].c === c);
/** The order placed on the customer side, as staff see it. */
function mine() {
  if (S.step !== 'track') return null;
  if (!S.mine) {
    const packs = Object.values(S.qty).reduce((a, b) => a + b, 0), k = kind();
    S.mine = { ref: 'TEST-1001', mine: true, who: S.name || 'Example customer', phone: S.phone, kind: k, at: S.problem ? 'back' : firstStep(k, S.at), place: { pickup: 'Our shop, Ukwala Road', manual: S.town + ', by courier' }[k] || S.address?.name || '',
      items: PRODUCTS.filter((p) => S.qty[p.id]).map((p) => [S.qty[p.id], p.name, p.price]), fee: fee() || 0, locker: S.locker, hint: packs <= 2 ? 'S' : packs <= 8 ? 'M' : 'L', big: packs >= 40, log: [], paidFor: `${kes(goods() + (fee() || 0))} for order TEST-1001. ${wayWords()}` };
    if (k === 'locker' && S.at > 1) S.mine.parcel = { size: S.mine.hint, n: 1 };
  }
  return S.mine;
}
const allOrders = () => [mine(), S.r.order, ...(S.orders ||= staffOrders())].filter(Boolean);
const openOrder = () => allOrders().find((o) => o.ref === S.open);
const stepOf = (o) => STEP[o.kind][o.at];
/** Why an order needs a person, or an empty string. */
const usesTuma = (o) => o.kind === 'tuma' || o.kind === 'resto', charged = (o) => usesTuma(o) && ['rider', 'out', 'done'].includes(o.at);
/** The pretend TumaBoda balance: what we put in, less one charge for each booked delivery. */
const PAST = [['TEST-0998', 290], ['TEST-0999', 320]], TOP_UP = 5000, MIN = 1000;
const balance = () => (S.low ? 150 : TOP_UP - PAST.reduce((t, x) => t + x[1], 0) - allOrders().filter(charged).reduce((t, o) => t + o.fee, 0)), low = () => balance() < MIN;
function bookRider(o) {
  if (charged(o)) return; // never a second charge for the same delivery
  o.poor = S.tuma && balance() < o.fee; move(o, S.tuma && !o.poor ? 'rider' : 'norider');
}
const attention = (o) => (o.at === 'norider' && o.poor ? 'TumaBoda balance is too low. Nothing was charged.' : o.at === 'unclear' ? 'TumaBoda did not answer. Check before booking again.' : o.missing ? 'Chui did not answer. Check if the parcel was booked.' : o.closed ? 'The chosen locker has closed. Call the customer.' : o.big && o.at === 'tobook' ? 'May be too big for a locker. Call the customer.'
  : { norider: 'TumaBoda did not book a rider.', back: 'Not collected in 3 days, coming back.', returned: 'Parcel is back with us. Call the customer.' }[o.at] || (o.at === 'inlocker' && o.days >= 2 ? `In the locker for ${o.days} days. Remind the customer.` : ''));
function move(o, to) {
  if (o.restaurant) tellRestaurant(o, to);
  o.at = to; o.days = 0; o.log.push(stepOf(o).l);
  if (o.mine) { S.at = stepOf(o).c; S.problem = to === 'back' || to === 'returned'; }
}
function anotherWay(o, to) {
  const how = to === 'pickup' ? 'collection from our shop' : 'a courier', failed = o.at === 'norider';
  o.mails ||= [];
  if (failed) {
    o.mails.push(['Staff', `${o.ref} will go another way`, `TumaBoda could not take this order because of technical issues. It now goes by ${how}.`], [o.restaurant ? 'Restaurant' : 'Customer', 'A change to your delivery', `Because of technical issues, order ${o.ref} now goes by ${how}. You pay nothing more for this change.`]);
  }
  o.log.push(to === 'pickup' ? 'Changed to pickup' : 'Changed to courier'); Object.assign(o, { poor: false, kind: o.restaurant ? (to === 'pickup' ? 'restoPickup' : 'restoManual') : to, big: false, closed: false, missing: false, place: to === 'pickup' ? 'Our shop, Ukwala Road' : 'Address agreed by phone, by courier' });
  if (o.mine) Object.assign(S, { way: to, hand: false, town: 'the address agreed by phone' });
  move(o, 'ready');
}

/* ---------- staff pages ---------- */
const money = (o) => o.items.reduce((t, [n, , p]) => t + n * p, 0);
const facts = (rows) => `<dl class="facts">${rows.filter(Boolean).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
const card = (o) => { const why = attention(o); return `<button class="job ${why ? 'warnjob' : ''}" data-do="open" data-v="${o.ref}"><span class="jobtop"><b>${o.ref}</b><span class="kind">${KIND[o.kind]}</span></span><span>${esc(o.who)}${o.mine ? ' (your order)' : o.own ? ' (your restaurant order)' : ''}</span><span class="d">${stepOf(o).l}</span>${why ? `<span class="why">${why}</span>` : ''}</button>`; };
function board() {
  const all = allOrders(), chui = S.tab === 'locker', cols = chui ? CHUI_COLS : COLS, list = all.filter((o) => S.tab === 'all' || o.kind === S.tab || (S.tab === 'restaurant' && o.restaurant)), hot = all.filter(attention);
  const tabs = `<div class="chips tabs">${Object.entries(TABS).map(([k, t]) => `<button data-do="tab" data-v="${k}" class="${S.tab === k ? 'on' : ''}" aria-pressed="${S.tab === k}">${t}${k === 'attention' ? ` (${hot.length})` : ''}</button>`).join('')}</div>`;
  if (S.tab === 'money') return moneyPage(tabs);
  if (S.tab === 'attention') return `<h1>Needs Attention</h1><p class="sub">Only orders where a person must do something.</p>${tabs}<div class="jobs">${hot.map(card).join('') || '<p>Nothing needs you now.</p>'}</div>${note('Staff should not have to search for problems. Each line says what happened, and the order says what to do next.')}`;
  return `<h1>${TABS[S.tab]}</h1><p class="sub">Made-up orders. Open one to work on it.</p>${tabs}<div class="board">${cols.map((c) => { const in_ = list.filter((o) => { const s = stepOf(o); return (chui ? s.chui || 'New' : s.col) === c; }); return `<section class="col ${in_.length ? '' : 'none'}"><h2>${c} <span>${in_.length}</span></h2>${in_.map(card).join('')}</section>`; }).join('')}</div>
${note(chui ? 'Chui orders have their own board, beside TumaBoda, because their steps are different: book, hand over, in the locker, collected.' : 'All orders in one place, whichever way they are delivered. The label on each card says how it goes out.')}`;
}
const table = (heads, rows) => `<div class="scroll"><table><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((x) => `<tr>${x.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
function moneyPage(tabs) {
  const now = allOrders().filter((o) => usesTuma(o) && ['rider', 'out', 'done', 'norider', 'unclear'].includes(o.at));
  const state = (o) => (charged(o) ? 'Charged once' : o.at === 'unclear' ? '<b class="ask">Not confirmed</b>' : 'Not charged');
  const tries = S.r.tries.map((t) => ['TEST-R01', R_NAME, kes(R_FEE), t, t === 'Paid' ? 'Yes' : 'No']);
  return `<h1>Money</h1><p class="sub">What TumaBoda has taken, and what restaurants have paid for delivery.</p>${tabs}
<div class="two"><div class="plain"><span class="d">TumaBoda balance now</span><p class="big">${kes(balance())}</p>${low() ? '<div class="box warn"><b>The balance is low</b>Top it up. Until then, restaurants see that their delivery may be changed.</div>' : '<p class="d">Enough for new deliveries.</p>'}</div>
<div class="plain"><span class="d">Waiting for an answer from TumaBoda</span><p class="big">${kes(now.filter((o) => o.at === 'unclear').reduce((t, o) => t + o.fee, 0))}</p><p class="d">Check these before booking again.</p></div></div>
<div class="plain"><h2>TumaBoda charges, order by order</h2>${table(['Order', 'Amount', 'Taken from the balance'], [...now.map((o) => [`<button class="link" data-do="open" data-v="${o.ref}">${o.ref}</button>`, kes(o.fee), state(o)]), ...PAST.map(([r, n]) => [r, kes(n), 'Charged once'])])}</div>
<div class="plain"><h2>Delivery payments from restaurants</h2>${table(['Order', 'Restaurant', 'Amount', 'M-Pesa', 'Order sent to Moments'], [...tries, ['TEST-R02', 'Sample Cafe Test', kes(180), 'Paid', 'Yes'], ['TEST-R03', 'Demo Kitchen Test', kes(290), 'Cancelled', 'No'], ['TEST-R04', 'Trial Bistro Test', kes(320), 'No answer', 'No']])}</div>
${note('Each delivery has one line, so a second charge for the same order would be seen at once. Every restaurant payment is kept, completed or not.')}`;
}
/** Two orders were booked together and TumaBoda did not answer: compare the balance before trying again. */
function unclearPanel(o) {
  const sum = allOrders().filter((x) => o.group.includes(x.ref)).reduce((t, x) => t + x.fee, 0), was = balance();
  return `<div class="plain"><h2>Is this delivery booked?</h2><p>${o.group.join(' and ')} were sent to TumaBoda together. No answer came back.</p>${facts([['Balance before', kes(was)], ['Cost of both', kes(sum)], ['Balance if booked', kes(was - sum)]])}
${S.ask === 'tumacheck' ? practice('What does the TumaBoda balance show?', [['tumaTook', `${kes(was - sum)}, money was taken`], ['tumaNot', `${kes(was)}, nothing was taken`]]) : '<div class="box warn"><b>Do not book again yet</b>It could be charged twice. Check the balance first.<div class="row"><button class="btn f" data-do="tumaCheck">Check with TumaBoda</button></div></div>'}</div>`;
}
const label = (o) => `<div class="label"><b>TEST LABEL, NOT REAL</b><span>To locker: ${esc(o.locker.name)}</span><span>${esc(o.who)}, ${esc(o.phone)}</span><span>Our number: ${o.ref}-${o.parcel.n}</span><span>Size: ${SIZE[o.parcel.size]}</span></div>`;
function chuiPanel(o) {
  const l = o.locker, p = o.parcel, before = ['paid', 'verified', 'making', 'tobook'].includes(o.at), canBook = (o.at === 'tobook' || o.at === 'returned') && !o.missing;
  let h = `<div class="plain"><h2>Chui Delivery</h2>${facts([['Locker', esc(l.name)], ['Address', esc(l.address)], p && ['Our number', `${o.ref}-${p.n}`], p && ['Chui number', o.missing ? 'None yet' : `TEST-CHUI-${o.ref.slice(5)}-${p.n}`], p && ['Size', SIZE[p.size]]])}`;
  if (o.closed) h += '<div class="box warn"><b>This locker has closed</b>Nothing was booked. Call the customer and choose another locker below.</div>';
  if (o.big && before) h += '<div class="box warn"><b>This order may be too big for a locker</b>Call the customer, explain, and agree another way. Then use “Send another way” below. You can still book it if it fits.</div>';
  if (before || o.at === 'returned') h += `<div class="box"><b>Likely size: ${SIZE[o.hint]}</b>An estimate from the products and the number of packs. You decide when it is packed.</div>`;
  if (o.missing) h += `<div class="box warn"><b>Chui did not answer</b>We do not know yet if the parcel was booked. Do not book it again before checking, or it may be paid for twice.${S.ask === 'check' ? practice('What does Chui say?', [['chuiHas', 'It has the parcel'], ['chuiHasNot', 'It has no parcel']]) : '<div class="row"><button class="btn f" data-do="check">Check with Chui</button></div>'}</div>`;
  if (canBook && !o.closed) {
    h += `<p style="margin-top:16px"><b>Parcel size</b></p><div class="chips">${Object.entries(SIZE).map(([k, t]) => `<button data-do="size" data-v="${k}" class="${S.size === k ? 'on' : ''}" aria-pressed="${S.size === k}">${t}</button>`).join('')}</div>`;
    h += S.ask === 'chui' ? practice('What does Chui answer?', [['chuiYes', 'Parcel booked'], ['chuiSilent', 'No answer'], ['chuiClosed', 'Locker has closed']])
      : S.ask === 'confirm' ? '<div class="box warn"><b>Book this parcel?</b>Chui charges for every parcel booked, and a booking cannot be cancelled here.<div class="row"><button class="btn f" data-do="yesBook">Yes, book it</button><button class="btn" data-do="notNow">Not now</button></div></div>'
        : `<div class="row"><button class="btn f" data-do="book" ${S.size ? '' : 'disabled'}>${S.size ? 'Book parcel with Chui' : 'Choose a size first'}</button></div>`;
  }
  if (p && !o.missing && !['tobook', 'returned', 'done'].includes(o.at)) h += `<div class="row"><button class="btn ${o.at === 'booked' ? 'f' : ''}" data-do="label">${S.ask === 'label' ? 'Hide label' : 'Print label'}</button></div>${S.ask === 'label' ? label(o) : ''}`;
  if ((before || o.at === 'returned') && !o.missing) {
    const others = LK.map((x, i) => [x, i]).filter(([x]) => x !== l && x.area === l.area).slice(0, 4);
    h += `<details ${o.closed ? 'open' : ''}><summary>Change locker</summary><p class="d">Call the customer first. Others in ${l.area}:</p><div class="row">${others.map(([x, i]) => `<button class="btn" data-do="newLocker" data-v="${i}">${esc(x.name)}</button>`).join('')}</div></details>
<details ${(o.big && o.at === 'tobook') || o.at === 'returned' ? 'open' : ''}><summary>Send another way</summary><p class="d">The customer has paid KES ${o.fee} for the locker. Settle any difference with them.</p><div class="row"><button class="btn" data-do="sendAs" data-v="pickup">Customer picks it up</button><button class="btn" data-do="sendAs" data-v="manual">Send by courier</button></div></details>`;
  }
  return h + '</div>';
}
const practice = (q, list) => `<div class="box warn"><b>Practice: ${q}</b>In real life this happens by itself.<div class="row">${list.map(([d, t, v]) => `<button class="btn" data-do="${d}" ${v ? `data-v="${v}"` : ''}>${t}</button>`).join('')}</div></div>`;
const WHY_STAFF = {
  resto: 'The delivery is already paid, so signing books TumaBoda at once. The goods stay on credit.', restoPickup: 'The restaurant collects, so TumaBoda is never booked or charged.', restoManual: 'The courier is outside our systems, so staff mark each step.',
  locker: 'Staff book the parcel after packing, not at payment, because Chui charges when it is booked and it cannot be cancelled. The size is only suggested. If Chui does not answer, the page makes staff check first, so nobody pays twice.',
  tuma: 'Marking the order ready books the rider at once. If TumaBoda fails, the order says so and offers a second try or another way.', hand: 'Our own team carries it, so staff mark each step.', manual: 'The courier is outside our systems, so staff mark each step.', pickup: 'The shortest journey: pack, call, hand over.',
};
function orderPage(o) {
  const s = stepOf(o);
  return `<button class="link" data-do="open" data-v="">Back to the board</button><h1>${o.ref} <span class="kind">${KIND[o.kind]}</span></h1><div class="box ${attention(o) ? 'warn' : ''}"><b>${s.l}</b>${o.missing || o.closed ? attention(o) : s.h}</div>
<div class="two"><div>${s.b ? `<div class="row"><button class="btn f w" data-do="step" data-v="${s.b[1]}">${s.b[0]}</button></div>` : ''}
${o.at === 'unclear' ? unclearPanel(o) : ''}${o.kind === 'resto' && o.at === 'tosign' ? '<div class="row"><button class="btn w" data-do="sendAs" data-v="pickup">The restaurant will collect it</button></div>' : ''}${o.at === 'norider' ? `${o.poor ? `<div class="box warn"><b>TumaBoda balance: ${kes(balance())}</b>This delivery costs ${kes(o.fee)}. Top up, or send it another way.</div>` : ''}<div class="row"><button class="btn f" data-do="rider">Create TumaBoda delivery now</button><button class="btn" data-do="sendAs" data-v="manual">Switch to Manual Delivery</button></div>${S.tuma ? '' : practice('TumaBoda is still not available.', [['tumaBack', 'TumaBoda works again']])}` : ''}
${o.kind === 'locker' ? chuiPanel(o) : ''}${s.p ? practice('what happens next?', s.p.map(([t, v]) => ['step', t, v])) : ''}</div>
<div><div class="plain"><h2>Order</h2>${facts([['Customer', esc(o.who)], ['Phone', esc(o.phone)], o.kind !== 'locker' && ['Going to', esc(o.place)], ...o.items.map(([n, t, p]) => [`${n} × ${t}`, kes(n * p)]), ...(o.restaurant ? [['<b>Goods, on credit</b>', `<b>${kes(money(o))}</b>`], ['Delivery', o.fee ? kes(o.fee) + ', paid by M-Pesa' : o.kind === 'restoPickup' ? 'No fee' : 'Restaurant pays the courier']] : [['Delivery', o.fee ? kes(o.fee) : o.kind === 'manual' ? 'Customer pays the courier' : 'No fee'], ['<b>Paid</b>', `<b>${kes(money(o) + o.fee)}</b>`]]), usesTuma(o) && ['TumaBoda charge', charged(o) ? kes(o.fee) + ', taken once' : o.at === 'unclear' ? 'Not confirmed' : 'Nothing taken']])}</div>
<div class="plain"><h2>The ${o.restaurant ? 'restaurant' : 'customer'} sees</h2><p>${o.at === 'back' || o.at === 'returned' ? 'Your parcel is on its way back to our shop. We will call you.' : (TRACK[o.kind] || R_TRACK[o.kind])[s.c]}</p>${o.mine ? '<button class="btn" data-do="side" data-v="customer">Open the customer’s page</button>' : o.own ? '<button class="btn" data-do="side" data-v="restaurant">Open the restaurant’s page</button>' : ''}</div>
${o.mails?.length ? `<div class="plain"><h2>Emails</h2><p class="d">Examples only. Nothing is sent.</p>${[...o.mails].reverse().map(([to, t, x]) => `<div class="msg"><small>To: ${to}</small><b>${t}</b><br>${x}</div>`).join('')}</div>` : ''}
${o.log.length ? `<div class="plain"><h2>History</h2><ul>${o.log.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}</div></div>${note(WHY_STAFF[o.kind])}`;
}
const staffPage = () => { const o = openOrder(); return o ? orderPage(o) : board(); };

const clear = () => Object.assign(S, { ask: '', size: '' });
const booked = (o) => { o.missing = false; move(o, 'booked'); clear(); };
const STAFF_DO = {
  side: (v) => { const was = S.side; S.side = v; if (v === 'staff' && mine() && was === 'customer') S.open = mine().ref; if (v === 'staff' && was === 'restaurant' && S.r.order) S.open = S.r.order.ref; }, tab: (v) => { S.tab = v; S.open = ''; clear(); }, open: (v) => { S.open = v; clear(); },
  step: (v) => { const o = openOrder(); clear(); if (v === 'rider' || (v === 'signed' && o.kind === 'resto')) bookRider(o); else move(o, v === 'signed' ? 'ready' : v); }, rider: () => bookRider(openOrder()),
  tumaCheck: () => { S.ask = 'tumacheck'; }, tumaTook: () => { const g = openOrder().group; allOrders().filter((o) => g.includes(o.ref)).forEach((o) => { o.log.push('Checked: TumaBoda has it, charged once'); move(o, 'rider'); }); clear(); }, tumaNot: () => { const g = openOrder().group; allOrders().filter((o) => g.includes(o.ref)).forEach((o) => { o.log.push('Checked: nothing was taken, safe to book'); move(o, 'norider'); }); clear(); },
  size: (v) => { S.size = v; S.ask = ''; }, book: () => { if (S.size) S.ask = 'confirm'; }, notNow: () => { S.ask = ''; }, yesBook: () => { S.ask = 'chui'; },
  chuiYes: () => { const o = openOrder(); o.parcel = { size: S.size, n: (o.parcel?.n || 0) + 1 }; booked(o); },
  chuiSilent: () => { const o = openOrder(); o.parcel = { size: S.size, n: (o.parcel?.n || 0) + 1 }; o.missing = true; o.log.push('Chui did not answer'); clear(); },
  chuiClosed: () => { const o = openOrder(); o.closed = true; o.log.push('Chui refused: locker closed'); clear(); },
  check: () => { S.ask = 'check'; }, chuiHas: () => booked(openOrder()), chuiHasNot: () => { const o = openOrder(); o.missing = false; o.parcel = o.parcel.n > 1 ? { ...o.parcel, n: o.parcel.n - 1 } : null; o.log.push('Checked: Chui has no parcel, safe to book'); clear(); },
  label: () => { S.ask = S.ask === 'label' ? '' : 'label'; }, newLocker: (v) => { const o = openOrder(); o.locker = LK[v]; o.closed = false; o.log.push('Locker changed to ' + o.locker.name); if (o.mine) S.locker = o.locker; }, sendAs: (v) => { clear(); anotherWay(openOrder(), v); },
};
const atOrder = (n, more, f) => [{ side: 'staff', open: 'TEST-' + n, ...more }, f];
const STAFF_CASES = {
  board: ['All orders', { side: 'staff' }], attention: ['Needs attention', { side: 'staff', tab: 'attention' }], chuiboard: ['Chui board', { side: 'staff', tab: 'locker' }],
  neworder: ['New locker order', ...atOrder(1002)], packed: ['Packed, choose size', ...atOrder(1003)], confirm: ['Book with Chui', ...atOrder(1003, { size: 'M', ask: 'confirm' })], booked: ['Booked, print label', ...atOrder(1003, { ask: 'label' }, (o) => { o.parcel = { size: 'M', n: 1 }; o.at = 'booked'; })],
  noanswer: ['Chui does not answer', ...atOrder(1003, {}, (o) => { o.parcel = { size: 'M', n: 1 }; o.missing = true; })], lockershut: ['Locker has closed', ...atOrder(1003, {}, (o) => { o.closed = true; })], toobig: ['Too big for a locker', ...atOrder(1004)],
  waiting2: ['In the locker 2 days', ...atOrder(1005)], cameback: ['Came back', ...atOrder(1006)], tumapack: ['TumaBoda, being packed', ...atOrder(1007)], tumafail: ['TumaBoda, no rider', ...atOrder(1008, { tuma: false })], handout: ['CBD by hand', ...atOrder(1009)], courier: ['Manual delivery', ...atOrder(1010)], shopready: ['Pickup, ready', ...atOrder(1011)],
  unclear: ['TumaBoda did not answer', ...atOrder(1013, { ask: 'tumacheck' })], money: ['Balance and charges', { side: 'staff', tab: 'money' }], rsign: ['Restaurant order to sign', ...atOrder('R02')], rbooked: ['Signed, TumaBoda booked', ...atOrder('R02', {}, (o) => bookRider(o))],
  rpoor: ['TumaBoda balance too low', ...atOrder('R02', { low: true }, (o) => bookRider(o))], rchanged: ['Sent another way, emails', ...atOrder('R02', { low: true }, (o) => { bookRider(o); anotherWay(o, 'manual'); })],
};
