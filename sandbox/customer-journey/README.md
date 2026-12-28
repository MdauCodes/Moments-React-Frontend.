# Moments customer and staff journeys: practice page

A pretend copy of the shop's checkout, from basket to collected order, and of the staff pages that move an order along, to show how both should work.
All orders, customers and prices are fixed, made-up data in `site/staff.js` and `site/app.js`. An order placed on the customer side also appears on the staff side, in the same browser tab only; reloading the page clears it.
It has no server, no database and no keys. Nothing is ordered, paid or sent, and the page itself blocks every call except map pictures and fonts.
It is separate from the real shop: do not merge this branch into `main`.

- **Open it:** double click `site/index.html`.
- **Try cases:** the button at the top right jumps to any moment and switches TumaBoda, location and locker problems on and off.
- **Direct links:** `index.html?see=lockers` (the names are in `CASES` in `site/app.js` and `STAFF_CASES` in `site/staff.js`). Add `&plain` to hide the reasons.
- **Check it:** `bash check.sh` clicks through both journeys in a hidden browser, and checks that the browser refuses any call to a server.
- **Pictures and PDF:** `python pictures.py <folder>`.
- **Check the password step:** `bash check-password.sh`.

Locker names and places are real (Chui's list, December 2026; three unclear ones are left out). Prices of products and TumaBoda, areas it reaches, and messages are examples.

## Put it online (Coolify, on the present server)

Address: `https://moments-practice.158.220.99.163.sslip.io`. It already points at the server, so no DNS record is needed, and it is outside momentspackaging.com.
Not tried in Docker yet: the first build on the server is the first try. If something is wrong the page stays closed; it cannot open without a password.

1. Coolify > Projects > **Add**, a new project named `Moments practice page`, so it stays apart from the live shop.
2. In it: **New resource > Private repository (with GitHub App)** > `moments-coolify` > `Moments-React-Frontend.` > branch **`sandbox/customer-journey`** (not `main`).
3. Build pack **Dockerfile**, base directory **`/sandbox/customer-journey`**, Dockerfile location `/Dockerfile`, port **80**. Name it `moments-practice-page`.
4. Domain: the address above, starting with `https://`.
5. Environment variables: `PRACTICE_USER` (letters and numbers) and `PRACTICE_PASSWORD` (12 characters or more, a new one used nowhere else).
   For both, switch **"Available at Buildtime" off** (keep Runtime on), so the password is not stored in the built image. If the password has a `$`, also switch on "Is Literal".
6. Resource limits: memory `64m`, CPUs `0.25`. Advanced: auto deploy off.
7. **Deploy.** It should turn healthy in a minute or two.
8. Check: `bash check-online.sh`. Then open the address on a phone and sign in.

To take it offline: **Stop** in Coolify. Nothing else depends on it. To change the password: change the setting, then Restart (Redeploy if it stays the same).
