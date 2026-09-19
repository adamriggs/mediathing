#!/usr/bin/env bash
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$ROOT"

fail=0

echo "MediaThing repository safety check"
echo "--------------------------------"

check_ignored_if_present() {
  local path="$1"

  if [[ ! -e "$path" ]]; then
    return
  fi

  if git check-ignore -q "$path"; then
    echo "PASS ignored: $path"
  else
    echo "FAIL sensitive/local path is not ignored: $path"
    fail=1
  fi
}

check_ignored_if_present "apps/gateway/.env.local"
check_ignored_if_present ".env"
check_ignored_if_present ".mediathing"

echo
echo "Checking repository-eligible filenames..."

while IFS= read -r file; do
  [[ -z "$file" ]] && continue
  [[ ! -f "$file" ]] && continue

  case "$file" in
    *.pem|*.key|*.crt|*.p12|*.pfx|*.env|*.env.local)
      echo "FAIL sensitive filename is repository-eligible: $file"
      fail=1
      ;;
  esac

  if grep -Eq -- '-----BEGIN ([A-Z ]+ )?PRIVATE KEY-----' "$file" 2>/dev/null; then
    echo "FAIL private-key material found in repository-eligible file: $file"
    fail=1
  fi

  if grep -Eq -- 'PLEX_TOKEN=[A-Za-z0-9_-]{16,}' "$file" 2>/dev/null; then
    echo "FAIL probable Plex token found in repository-eligible file: $file"
    fail=1
  fi
done < <(git ls-files --cached --others --exclude-standard)

echo
echo "Checking staged files..."

staged_sensitive="$(
  git diff --cached --name-only 2>/dev/null |
    grep -E '(^|/)(\.env($|\.)|credentials(/|$)|auth-state(/|$)|\.mediathing(/|$))|(\.(pem|key|crt|p12|pfx)$)' \
    || true
)"

if [[ -n "$staged_sensitive" ]]; then
  echo "FAIL sensitive-looking staged paths:"
  echo "$staged_sensitive"
  fail=1
else
  echo "PASS no sensitive-looking staged paths"
fi

if [[ "$fail" -ne 0 ]]; then
  echo
  echo "Repository safety check FAILED."
  exit 1
fi

echo
echo "Repository safety check PASSED."
