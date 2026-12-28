# Moments customer journey: practice page

A pretend copy of the shop's checkout, from basket to collected order, to show how the journey should work.
It has no server, no database and no keys. Nothing is ordered, paid or sent, and the page itself blocks every call except map pictures and fonts.
It is separate from the real shop: do not merge this branch into `main`.

- **Open it:** double click `site/index.html`.
- **Try cases:** the button at the top right jumps to any moment and switches TumaBoda, location and locker problems on and off.
- **Direct links:** `index.html?see=lockers` (the names are in `CASES` in `site/app.js`). Add `&plain` to hide the reasons.
- **Check it:** `bash check.sh` clicks through the journeys in a hidden browser.
- **Pictures and PDF:** `python pictures.py <folder>`.
- **Put it online:** build the `Dockerfile` with the settings `PRACTICE_USER` and `PRACTICE_PASSWORD`. It will not start without them.
  Health check: `/health`. About 20 MB of memory. Not tried in Docker yet.

Locker names and places are real (Chui's list, December 2026; three unclear ones are left out). Prices of products and TumaBoda, areas it reaches, and messages are examples.
