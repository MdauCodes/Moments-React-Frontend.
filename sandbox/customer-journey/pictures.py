"""Pictures of every step and a PDF of the whole journey. Use: python pictures.py <folder> [pdf only]"""
import base64, glob, html, io, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__)).replace('\\', '/')
out = os.path.abspath(sys.argv[1]); pics = os.path.join(out, 'pictures'); os.makedirs(pics, exist_ok=True)
exe = sorted(glob.glob(os.environ['LOCALAPPDATA'] + '/ms-playwright/chromium_headless_shell-*/*/*headless*shell*.exe'))[-1]
P = [  # customer side: case, title, what to say about it
 ('basket', 'Basket', 'The customer starts from the basket, as today.'),
 ('details', 'Details', 'Name, phone and email, asked once. The page says that a locker needs an email.'),
 ('items', 'Check items', 'A last look at the items before choosing delivery.'),
 ('four', 'Four ways to receive the order', 'All four choices are seen at once, each with its price: shop pickup, TumaBoda to the door, a Chui locker, or manual delivery outside Nairobi. The button or the whole card can be tapped.'),
 ('infotuma', 'More info: TumaBoda', 'A window over the page: how it works, the price, and what is good to know. It closes with one tap.'),
 ('infolocker', 'More info: Chui locker', 'The same for a locker: the price, the largest parcel, the time to collect, and what happens if it is not collected.'),
 ('pickup', 'Choice 1: pick up at our shop', 'The address and directions. No delivery fee.'),
 ('door', 'Choice 2: TumaBoda to the doorstep', 'The customer types an address and sees the exact price before paying. The price here is an example.'),
 ('cbd', 'Choice 2, when the address is in the CBD', 'Hand delivery by our own team appears here: KES 150, free on orders of KES 5,000 or more.'),
 ('out', 'When TumaBoda cannot reach the address', 'The page says so clearly and offers a locker or manual delivery.'),
 ('down', 'When TumaBoda is not available', 'The address is kept. The customer can try again or choose another way.'),
 ('lockers', 'Choice 3: find a Chui locker', 'Type an area or use my location. The nearest lockers come first, with distance, address, hours and directions.'),
 ('areas', 'Or look by area', 'Every locker can be found without giving a location.'),
 ('nakuru', 'When no locker is near', 'The page says so and offers manual delivery first.'),
 ('chosen', 'Locker chosen', 'The customer sees the locker, the KES 249 fee in the total, and what happens next.'),
 ('closed', 'If the locker closes before payment', 'Nothing is charged. The nearest other lockers are shown.'),
 ('manual', 'Choice 4: manual delivery', 'For someone outside Nairobi. The customer pays the courier, and we agree the cost by phone.'),
 ('pay', 'Payment', 'One M-Pesa payment covers the products and the delivery fee.'),
 ('waiting', 'On the phone', 'The customer enters the M-Pesa PIN. On the practice page, buttons stand in for this.'),
 ('cancelled', 'If the payment is cancelled', 'The order is saved and the customer can try again.'),
 ('paid', 'Order received', 'The customer sees the order and where it is.'),
 ('inlocker', 'In the locker', 'The customer is told where to go. Chui sends the code that opens the locker.'),
 ('notcollected', 'If it is not collected in 3 days', 'The parcel comes back to us and we call the customer.'),
 ('collected', 'Collected', 'The journey is finished.'),
]
STAFF = [
 ('board', 'Staff: all orders', 'Every order on one board, with a label for how it goes out. Orders that need a person are marked.'),
 ('attention', 'Staff: what needs attention', 'Only the orders where a person must do something, and what it is.'),
 ('chuiboard', 'Staff: the Chui Delivery board', 'Chui orders have their own board beside TumaBoda, because their steps are different.'),
 ('neworder', 'Staff: a new locker order', 'Check the payment, then prepare the order, as for any other order.'),
 ('packed', 'Staff: packed, choose the size', 'The page suggests a size. Staff decide once it is packed.'),
 ('confirm', 'Staff: book with Chui', 'A second question before booking, because Chui charges for each parcel and it cannot be cancelled here.'),
 ('booked', 'Staff: print the label', 'After booking, print the label and hand the parcel to Chui.'),
 ('toobig', 'Staff: when it may be too big', 'A warning, not a block. Staff call the customer and send it another way.'),
 ('noanswer', 'Staff: when Chui does not answer', 'Staff check with Chui first, so the parcel is never paid for twice.'),
 ('lockershut', 'Staff: when the locker has closed', 'Nothing is booked. Staff call the customer and choose another locker.'),
 ('waiting2', 'Staff: not collected after 2 days', 'Staff are told in time to remind the customer.'),
 ('cameback', 'Staff: when a parcel comes back', 'Call the customer, then book again or send it another way.'),
 ('tumapack', 'Staff: a TumaBoda order', 'Marking it ready books the rider at once, so it is packed first.'),
 ('tumafail', 'Staff: when no rider is booked', 'The order says so. Staff try again or send it another way.'),
 ('handout', 'Staff: hand delivery in the CBD', 'Our own team carries it, so staff mark each step.'),
 ('courier', 'Staff: manual delivery', 'Staff agree the courier and the cost with the customer, then mark each step.'),
 ('shopready', 'Staff: pickup at the shop', 'Call the customer, then hand the order over.'),
]
REST = [
 ('rchoose', 'Restaurant: order on credit', 'The goods go on the credit. Delivery does not: it is shown apart and paid first.'),
 ('rwait', 'Restaurant: delivery paid by M-Pesa first', 'The request is for delivery only. The order goes to Moments after this payment.'),
 ('rcancel', 'Restaurant: when delivery is not paid', 'The order is saved but not sent to Moments. Moments still keeps a record of the try.'),
 ('rlow', 'Restaurant: when the TumaBoda balance is too low', 'TumaBoda can still be chosen. The page says that Moments staff may change the delivery and will tell the restaurant.'),
 ('rsigned', 'Restaurant: signed and ready', 'The email at signing says “signed and ready”. “On its way” is said only once the parcel has left.'),
 ('rswitched', 'Restaurant: when delivery is changed', 'The restaurant gets an email about the new way, and pays nothing more for the change.'),
]
STAFF += [
 ('rsign', 'Staff: a restaurant order to sign', 'The delivery is already paid. Signing books TumaBoda at once.'),
 ('rbooked', 'Staff: signed, TumaBoda booked', 'The order shows what TumaBoda took for it, once.'),
 ('rpoor', 'Staff: when the TumaBoda balance is too low', 'Nothing is charged. Staff top up and try again, or send it another way.'),
 ('rchanged', 'Staff: sent another way', 'Staff and the restaurant both get an email that the order goes another way because of technical issues.'),
 ('unclear', 'Staff: when TumaBoda does not answer', 'Staff compare the balance before booking again, so no delivery is charged twice.'),
 ('money', 'Staff: balance and charges', 'The TumaBoda balance, one line for each delivery charge, and every delivery payment from restaurants, completed or not.'),
]
STAFF_CASES = [p[0] for p in STAFF]; P += REST + STAFF; STAFF_CASES += [p[0] for p in REST]
TALL = ('pickup', 'door', 'cbd', 'out', 'down', 'lockers', 'areas', 'nakuru', 'chosen', 'closed', 'manual', 'inlocker', 'notcollected', 'collected', 'four')
url = f'file:///{here}/site/index.html?plain&focus&see='
def shoot(job):
    n, case, size, w, h, scale = job
    to = f'{pics}/{n:02d}-{case}-{size}.png'
    if os.path.exists(to): return  # to take one again, delete it first
    for _ in range(3):  # the hidden browser sometimes hangs: stop it and try again
        try: subprocess.run([exe, '--hide-scrollbars', f'--force-device-scale-factor={scale}', f'--window-size={w},{h}', '--virtual-time-budget=5000', '--screenshot=' + to.replace('/', '\\'), url + case], capture_output=True, timeout=45)
        except subprocess.TimeoutExpired: continue
        if os.path.exists(to): return
    raise SystemExit('no picture: ' + to)
if len(sys.argv) < 3:
    jobs = [(n, p[0], *s) for n, p in enumerate(P, 1) for s in (('phone', 390, 1130 if p[0] in TALL or p[0] in STAFF_CASES else 844, 2), ('computer', 1280, 1500 if p[0] in ('lockers', 'closed') else 1180 if p[0] in ('pickup', 'door', 'cbd', 'out', 'down', 'areas', 'nakuru', 'chosen', 'manual', 'toobig', 'board', 'cameback', 'lockershut', 'money', 'rchanged') else 860, 1.5))]
    with ThreadPoolExecutor(3) as ex: list(ex.map(shoot, jobs))
def src(n, case, size):
    i = Image.open(f'{pics}/{n:02d}-{case}-{size}.png').convert('RGB'); b = io.BytesIO(); i.save(b, 'JPEG', quality=88); return 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()
logo = 'data:image/png;base64,' + base64.b64encode(open(here + '/site/img/logo.png', 'rb').read()).decode()
e = html.escape
flow = lambda t: '<span>' + '</span><i>&rarr;</i><span>'.join(t) + '</span>'
doc = f'''<meta charset="utf-8"><title>Moments Packaging: checkout and delivery journey</title><style>
@page{{size:A4 landscape;margin:0}}*{{box-sizing:border-box}}body{{margin:0;font:12pt/1.45 Inter,"Segoe UI",sans-serif;color:#26302a}}
section{{width:297mm;height:209.5mm;padding:12mm 14mm;page-break-after:always;position:relative;overflow:hidden;background:#fdfaf3}}section:last-child{{page-break-after:auto}}
h1{{font:600 24pt/1.2 Georgia,serif;color:#1a472a;margin:4mm 0 2mm}}h2{{font:600 20pt/1.2 Georgia,serif;color:#1a472a;margin:0}}p{{margin:1.5mm 0 5mm;max-width:260mm}}
.s{{display:flex;gap:10mm;align-items:flex-start}}.s img{{border:.4mm solid #cfc3b3;display:block}}.ph{{height:153mm;border-radius:5mm}}.co{{max-width:186mm;max-height:153mm;border-radius:2mm}}
.f{{display:flex;flex-wrap:wrap;align-items:center;gap:2mm;margin:0 0 3mm;font-size:11pt}}.f b{{width:52mm}}.f span{{background:#fff;border:.4mm solid #1a472a;border-radius:3mm;padding:1.6mm 2.6mm}}.f i{{font-style:normal;color:#b4532a}}
footer{{position:absolute;bottom:5mm;left:14mm;right:14mm;font-size:8.5pt;color:#6b6459;display:flex;justify-content:space-between}}</style>
<section><img src="{logo}" style="height:15mm"><h1>Checkout and delivery: customer, restaurant and staff</h1><p>How a customer goes from the basket to receiving the order, with Chui lockers as a new choice, then how a restaurant orders on credit, and what staff do. This is a recommendation. Nothing here is live.</p>
<div class="f"><b>Every order</b>{flow(['Basket', 'Details', 'Check items', 'Choose delivery', 'Pay', 'Follow the order'])}</div>
<div class="f"><b>1. Pick up at our shop</b>{flow(['No delivery fee', 'We call when ready', 'Collected'])}</div>
<div class="f"><b>2. TumaBoda to the door</b>{flow(['Price by location', 'Rider booked', 'On the way', 'Delivered'])}</div>
<div class="f"><b>&nbsp;&nbsp;&nbsp;&nbsp;In the CBD, by hand</b>{flow(['KES 150, free from KES 5,000', 'On the way', 'Delivered'])}</div>
<div class="f"><b>3. Chui smart locker</b>{flow(['KES 249 flat', 'Choose a locker', 'On the way', 'Code from Chui', 'Collected within 3 days'])}</div>
<div class="f"><b>4. Manual delivery</b>{flow(['Outside Nairobi', 'Courier agreed by phone', 'Customer pays the courier', 'Received'])}</div>
<div class="f"><b>Restaurant on credit</b>{flow(['Goods on credit', 'Delivery paid by M-Pesa', 'Moments signs', 'TumaBoda booked', 'Delivered'])}</div>
<div class="f"><b>Staff, for a locker</b>{flow(['Check payment', 'Pack', 'Choose size', 'Book with Chui', 'Label, hand over', 'Follow it'])}</div>
<p style="font-size:10pt;color:#6b6459">Locker names and places come from Chui's list. Product prices, TumaBoda prices and the customer are examples.</p><footer><span>Moments Packaging, customer, restaurant and staff journeys</span><span>29 December 2026</span></footer></section>'''
for n, (c, t, d) in enumerate(P, 1):
    doc += f'<section><h2>{e(t)}</h2><p>{e(d)}</p><div class="s"><img class="ph" src="{src(n, c, "phone")}"><img class="co" src="{src(n, c, "computer")}"></div><footer><span>Practice page, not live</span><span>{n} of {len(P)}</span></footer></section>'
tmp = os.path.join(here, 'flow-tmp.html'); open(tmp, 'w', encoding='utf-8').write(doc)
subprocess.run([exe, '--no-pdf-header-footer', f'--print-to-pdf={out}\\Moments checkout flow.pdf', 'file:///' + tmp.replace('\\', '/')], capture_output=True, timeout=240); os.remove(tmp)
print(len(glob.glob(pics + '/*.png')), 'pictures;', os.path.getsize(out + '/Moments checkout flow.pdf') // 1024, 'KB PDF')
