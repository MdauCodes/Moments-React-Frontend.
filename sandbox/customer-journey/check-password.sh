# Checks 10-password.sh on a computer without Docker. openssl stands in for the server's cryptpw.
cd "$(dirname "$0")" || exit 1
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; bad=0
printf '#!/bin/sh\nexec openssl passwd -6 -stdin\n' > "$T/cryptpw"; chmod +x "$T/cryptpw"
run() { rm -f "$T/out"; PATH="$T:$PATH" PRACTICE_FILE="$T/out" PRACTICE_USER="$1" PRACTICE_PASSWORD="$2" sh 10-password.sh 2>/dev/null; }
refuse() { if run "$2" "$3" || [ -e "$T/out" ]; then echo "FAIL $1"; bad=1; else echo "ok refuses $1"; fi; }
refuse "nothing set" "" ""
refuse "no password" moments ""
refuse "no user" "" "example only pass"
refuse "short password" moments short
refuse "colon in user" "a:b" "example only pass"
P='example $only "pass" %s'
if run moments "$P"; then
  H=$(cut -d: -f2 "$T/out"); S=$(echo "$H" | cut -d'$' -f3)
  [ "$(printf '%s\n' "$P" | openssl passwd -6 -salt "$S" -stdin)" = "$H" ] && [ "$(wc -l < "$T/out")" = 1 ] && echo "ok good password works" || { echo "FAIL password does not match"; bad=1; }
  grep -qF "$P" "$T/out" && { echo "FAIL plain password in file"; bad=1; }
else echo "FAIL good settings refused"; bad=1; fi
printf '#!/bin/sh\nexit 1\n' > "$T/cryptpw"; refuse "broken scrambler" moments "$P"
exit $bad
