# Checks the page once it is online. Needs no password: it checks that people without one stay out.
U=${1:-https://moments-practice.158.220.99.163.sslip.io}; bad=0
c() { curl -s -o /dev/null -m 10 -w '%{http_code}' "$@"; }
t() { if [ "$2" = "$3" ]; then echo "ok $1"; else echo "FAIL $1 (got $2, wanted $3)"; bad=1; fi; }
t "it is running" "$(c "$U/health")" 200
for p in / /index.html /app.js /lockers.js /img/logo.png; do t "locked without a password: $p" "$(c "$U$p")" 401; done
t "wrong password refused" "$(c -u nobody:wrong "$U/")" 401
t "hidden from Google" "$(curl -sI -m 10 "$U/" | grep -ci '^x-robots-tag: noindex')" 1
case "$U" in https:*) case "$(c "http:${U#https:}/")" in 30[1278]) echo "ok plain http moves to https";; *) echo "FAIL plain http does not move to https"; bad=1;; esac;; esac
exit $bad
