#!/usr/bin/env bash
# Snapshot the published UnoPago developer documentation and print an index of it.
# See --help.
set -euo pipefail

SITE="https://documentacion.unopago.com"
API="https://api.unopago.com"

usage() {
  cat <<'USAGE'
Usage: fetch-docs.sh [DIR]

Downloads the published UnoPago developer documentation into DIR (default:
${TMPDIR:-/tmp}/unopago-docs) and prints an index of it. Keep DIR outside the repository.
Running it again overwrites the snapshot.

Files written to DIR:
  llms.txt               every page of the site, with a one-line summary
  desarrolladores.md     every developer guide in full; reference pages only as stubs
  openapi.json           every endpoint: parameters, fields, enums, responses
  webhooks-openapi.json  every webhook event and its payload

Stdout, tab-separated:
  snapshot         <DIR>
  fetched_at       <UTC time>
  file             <path>  <what it holds>
  page             <first line>  <last line>  <site path>  <title>
                   one row per guide page: its line range inside desarrolladores.md
  reference_stubs  <count>  reference pages left out of the index

Exit codes:
  0  snapshot written
  1  usage error, or curl/jq is not installed
  2  a download failed or was not what was expected. Stop and report it: do not fall
     back to another source.

Example:
  fetch-docs.sh /tmp/unopago-docs
USAGE
}

case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  -*) echo "Error: unknown option \"$1\". Run --help for usage." >&2; exit 1 ;;
esac
[ $# -le 1 ] || { echo "Error: expected at most one DIR, received $#. Run --help for usage." >&2; exit 1; }

for tool in curl jq; do
  command -v "$tool" >/dev/null 2>&1 || { echo "Error: $tool is not installed." >&2; exit 1; }
done

dir="${1:-${TMPDIR:-/tmp}/unopago-docs}"
mkdir -p "$dir"

fail() { # message
  echo "Error: $1" >&2
  echo "Stop and report it: do not fall back to another source." >&2
  exit 2
}

download() { # url, destination
  local url="$1" dest="$2" code
  code=$(curl -sS -L --max-time 120 -o "$dest.part" -w '%{http_code}' "$url") \
    || { rm -f "$dest.part"; fail "could not download $url (curl failed)."; }
  if [ "$code" != "200" ]; then
    rm -f "$dest.part"
    fail "$url answered HTTP $code, expected 200."
  fi
  mv "$dest.part" "$dest"
}

download "$SITE/llms.txt" "$dir/llms.txt"
download "$SITE/desarrolladores/llms-full.txt" "$dir/desarrolladores.md"
download "$API/v1/openapi.json" "$dir/openapi.json"
download "$API/v1/webhooks-openapi.json" "$dir/webhooks-openapi.json"

grep -q '(/desarrolladores' "$dir/llms.txt" \
  || fail "$dir/llms.txt lists no /desarrolladores page: the site's index changed."
grep -qE '^# .* \(/desarrolladores[^)]*\)$' "$dir/desarrolladores.md" \
  || fail "$dir/desarrolladores.md has no '# Title (/desarrolladores/...)' page marker: its format changed."
jq -e '.paths | length > 0' "$dir/openapi.json" >/dev/null 2>&1 \
  || fail "$dir/openapi.json is not an OpenAPI document with paths."
jq -e '.webhooks | length > 0' "$dir/webhooks-openapi.json" >/dev/null 2>&1 \
  || fail "$dir/webhooks-openapi.json is not an OpenAPI document with webhooks."

printf 'snapshot\t%s\n' "$dir"
printf 'fetched_at\t%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
printf 'file\t%s\t%s\n' \
  "$dir/llms.txt" "every page of the site, with a one-line summary" \
  "$dir/desarrolladores.md" "every developer guide in full; reference pages only as stubs" \
  "$dir/openapi.json" "every endpoint: parameters, fields, enums, responses" \
  "$dir/webhooks-openapi.json" "every webhook event and its payload"

# A page starts at a line like "# Sesiones de checkout (/desarrolladores/checkout/sesiones)".
awk '
  function flush(last) {
    if (!start) return
    if (path ~ /^\/desarrolladores\/referencia\//) stubs++
    else printf "page\t%d\t%d\t%s\t%s\n", start, last, path, title
  }
  /^# .* \(\/desarrolladores[^)]*\)$/ {
    flush(NR - 1)
    start = NR
    path = $0; sub(/^.*\(/, "", path); sub(/\)$/, "", path)
    title = $0; sub(/^# /, "", title); sub(/ \(\/desarrolladores[^)]*\)$/, "", title)
  }
  END { flush(NR); printf "reference_stubs\t%d\n", stubs }
' "$dir/desarrolladores.md"
