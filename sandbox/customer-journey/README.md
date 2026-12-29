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

## Online

https://moments-practice.158.220.99.163.sslip.io, open to anyone with the link, no password (Mdau's choice, 29 December 2026), hidden from Google.
It runs on the present server as its own small container, `moments-practice-page`, from `/opt/moments-practice` (`compose.yml` here), limited to 64 MB and a quarter of one processor. Coolify does not manage it.

- **Update it:** copy `site/` to `/opt/moments-practice/site/` on the server. No restart is needed. If `nginx.conf` changes, copy it to `conf/default.conf` and run `docker compose restart` in that folder.
- **Check it:** `bash check-online.sh`.
- **Take it offline:** `cd /opt/moments-practice && docker compose down`. Nothing else depends on it. Then delete the folder.
