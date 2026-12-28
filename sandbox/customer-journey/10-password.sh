#!/bin/sh
# Makes the password file from the two settings. Without good ones the page does not start, so it is never open to everyone.
set -e
FILE=${PRACTICE_FILE:-/etc/nginx/practice-password}
stop() { echo "Practice page not started: $1" >&2; exit 1; }
[ -n "$PRACTICE_USER" ] && [ -n "$PRACTICE_PASSWORD" ] || stop "set PRACTICE_USER and PRACTICE_PASSWORD."
case "$PRACTICE_USER" in *[!A-Za-z0-9._-]*) stop "PRACTICE_USER may only have letters, numbers, dot, dash and underscore.";; esac
[ ${#PRACTICE_PASSWORD} -ge 12 ] || stop "PRACTICE_PASSWORD needs at least 12 characters."
HASH=$(printf '%s\n' "$PRACTICE_PASSWORD" | cryptpw -m sha512 -P 0)
case "$HASH" in '$6$'*) ;; *) stop "the password could not be scrambled.";; esac
printf '%s:%s\n' "$PRACTICE_USER" "$HASH" > "$FILE"
