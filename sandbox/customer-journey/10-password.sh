#!/bin/sh
# Makes the password file from the two settings. Without them the page does not start, so it is never open to everyone.
set -e
if [ -z "$PRACTICE_USER" ] || [ -z "$PRACTICE_PASSWORD" ]; then
  echo "Set PRACTICE_USER and PRACTICE_PASSWORD first." >&2
  exit 1
fi
printf '%s:%s\n' "$PRACTICE_USER" "$(printf '%s' "$PRACTICE_PASSWORD" | cryptpw -m sha512 -P 0)" > /etc/nginx/practice-password
