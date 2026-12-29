# Moments customer and staff journeys: practice page

A pretend copy of the shop's checkout, from basket to collected order, and of the staff pages that move an order along, to show how both should work.
All orders, customers and prices are fixed, made-up data in `site/staff.js`, `site/restaurant.js` and `site/app.js`. An order placed on the customer side also appears on the staff side, in the same browser tab only; reloading the page clears it.
It has no server, no database and no keys. Nothing is ordered, paid or sent, and the page itself blocks every call except fonts; the map is drawn from `site/roads.js`.
It is separate from the real shop: do not merge this branch into `main`.

- **Open it:** double click `site/index.html`.
- **Try cases:** the button at the top right jumps to any moment and switches TumaBoda, location and locker problems on and off.
- **Direct links:** `index.html?see=lockers` or `index.html#lockers` (the names are in `CASES`, `R_CASES` and `STAFF_CASES`). Add `&plain` to hide the reasons.
- **Check it:** `bash check.sh` clicks through both journeys in a hidden browser, and checks that the browser refuses any call to a server.
- **Pictures and PDF:** `python pictures.py <folder>`.

Locker names and places are real (Chui's list, December 2026; three unclear ones are left out). Prices of products and TumaBoda, areas it reaches, and messages are examples.

## Put it online (Coolify, on the present server)

Address: `https://moments-practice.158.220.99.163.sslip.io`. It already points at the server, so no DNS record is needed, and it is outside momentspackaging.com.
It opens without a password, by Mdau's choice of 29 December 2026: everything on it is made up. Until it is deployed, this address shows a browser warning, because nothing answers there yet.
Not tried in Docker yet: the first build on the server is the first try.

1. Coolify > Projects > **Add**, a new project named `Moments practice page`, so it stays apart from the live shop.
2. In it: **New resource > Private repository (with GitHub App)** > `moments-coolify` > `Moments-React-Frontend.` > branch **`sandbox/customer-journey`** (not `main`).
3. Build pack **Dockerfile**, base directory **`/sandbox/customer-journey`**, Dockerfile location `/Dockerfile`, port **80**. Name it `moments-practice-page`.
4. Domain: the address above, starting with `https://`.
5. Resource limits: memory `64m`, CPUs `0.25`. Advanced: auto deploy off.
6. **Deploy.** It should turn healthy in a minute or two.
7. Check: `bash check-online.sh`. Then open the address on a phone.

To take it offline: **Stop** in Coolify. Nothing else depends on it.
