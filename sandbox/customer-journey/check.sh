# Clicks through the journeys in a hidden browser, at phone and computer width.
cd "$(dirname "$0")" || exit 1
B=${BROWSER_EXE:-$(ls -d "$LOCALAPPDATA"/ms-playwright/chromium_headless_shell-*/*/*headless*shell*.exe | tail -1)}
trap 'rm -f site/check-run.html site/check-run.js' EXIT
cp check.js site/check-run.js; sed 's#</body>#<script src="check-run.js"></script></body>#' site/index.html > site/check-run.html
bad=0
for w in 390 1280; do echo "== width $w"
  r=$("$B" --window-size=$w,900 --virtual-time-budget=8000 --dump-dom "file:///$(cygpath -m "$PWD")/site/check-run.html" 2>/dev/null | sed -n '/id="result"/,/END/p' | sed 's/.*id="result">//')
  echo "$r"; case "$r" in *FAIL*) bad=1;; *END*) ;; *) bad=1; echo "did not finish";; esac
done; exit $bad
