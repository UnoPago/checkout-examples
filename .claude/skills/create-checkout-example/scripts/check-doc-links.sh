#!/usr/bin/env bash
# Check that every documentacion.unopago.com link in the given files points at a page, and
# a section, that exists on the published site. See --help.
set -euo pipefail

HOST="documentacion.unopago.com"
SITE="https://$HOST"

usage() {
  cat <<'USAGE'
Usage: check-doc-links.sh [--all] PATH [PATH...]

Finds every documentacion.unopago.com link in the given files and directories, with or
without "https://", and checks it against the published site: the page must exist and,
when the link carries a #fragment, the page must have that section.

Directories are searched recursively, skipping dependencies, build output and lockfiles.

Options:
  --all       Also print the links that passed. By default only failures are printed.
  -h, --help  Show this help.

Stdout, tab-separated, one row per occurrence:
  <status>  <link>  <file>:<line>
    ok          the page exists, and so does the section when one is named
    dead:<N>    the page answered HTTP <N>: wrong path, or the page moved
    no-anchor   the page exists but has no section with that fragment
  summary  <links checked>  <failures>

Exit codes:
  0  every link passed (also when no link was found)
  1  at least one link failed
  2  usage error, a PATH that does not exist, or the site could not be reached

Example:
  check-doc-links.sh nextjs-store-rest-api README.md
USAGE
}

show_all=0
paths=()
while [ $# -gt 0 ]; do
  case "$1" in
    --all) show_all=1 ;;
    -h|--help) usage; exit 0 ;;
    -*) echo "Error: unknown option \"$1\". Run --help for usage." >&2; exit 2 ;;
    *) paths+=("$1") ;;
  esac
  shift
done
[ ${#paths[@]} -gt 0 ] || { echo "Error: no PATH given. Run --help for usage." >&2; exit 2; }
for p in "${paths[@]}"; do
  [ -e "$p" ] || { echo "Error: \"$p\" does not exist." >&2; exit 2; }
done
command -v curl >/dev/null 2>&1 || { echo "Error: curl is not installed." >&2; exit 2; }

cache=$(mktemp -d)
trap 'rm -rf "$cache"' EXIT

# A link ends at whitespace or at a character that closes it in Markdown, HTML or code.
link_re="(https?://)?documentacion\\.unopago\\.com[^][:space:])>\"'\`<]*"

matches=$(grep -rnoHIE "$link_re" \
  --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=.git --exclude-dir=vendor \
  --exclude-dir=dist --exclude-dir=build --exclude-dir=.venv --exclude-dir=.data \
  --exclude='*.lock' --exclude='pnpm-lock.yaml' --exclude='package-lock.json' \
  -- "${paths[@]}" || true)

declare -A page_status=()

fetch_page() { # site path (no fragment); sets $status and leaves the body in $cache
  local path="$1" key url code
  key=$(printf '%s' "$path" | tr -c 'A-Za-z0-9._-' '_')
  key="${key:-_root}" # a link to the bare domain has an empty path
  if [ -n "${page_status[$key]:-}" ]; then
    status="${page_status[$key]}"; body="$cache/$key"; return
  fi
  case "$path" in
    "") url="$SITE/" ;;
    *.md|*.txt|*.xml|*.json) url="$SITE$path" ;;
    *) url="$SITE$path.md" ;;
  esac
  code=$(curl -sS -L --max-time 60 -o "$cache/$key" -w '%{http_code}' "$url") || {
    echo "Error: could not reach $url (curl failed)." >&2
    exit 2
  }
  page_status[$key]="$code"
  status="$code"; body="$cache/$key"
}

checked=0
failed=0
while IFS= read -r line; do
  [ -n "$line" ] || continue
  if [[ "$line" =~ ^(.+):([0-9]+):((https?://)?documentacion\.unopago\.com.*)$ ]]; then
    file="${BASH_REMATCH[1]}"; lineno="${BASH_REMATCH[2]}"; link="${BASH_REMATCH[3]}"
  else
    continue
  fi

  # Sentence punctuation and Markdown emphasis right after a link are not part of it.
  while [[ "$link" =~ [.,\;:!?*_]$ ]]; do link="${link%?}"; done

  rest="${link#*"$HOST"}"
  fragment=""
  case "$rest" in *"#"*) fragment="${rest#*#}"; rest="${rest%%#*}" ;; esac
  rest="${rest%%\?*}"
  rest="${rest%/}"

  fetch_page "$rest"
  checked=$((checked + 1))

  result="ok"
  if [ "$status" != "200" ]; then
    result="dead:$status"
  elif [ -n "$fragment" ]; then
    # Headings carry their anchor as "[#anchor]"; a fragment may arrive percent-encoded.
    decoded=$(printf '%b' "${fragment//%/\\x}")
    grep -qF "[#$decoded]" "$body" || result="no-anchor"
  fi

  if [ "$result" != "ok" ]; then
    failed=$((failed + 1))
    printf '%s\t%s\t%s:%s\n' "$result" "$link" "$file" "$lineno"
  elif [ "$show_all" = 1 ]; then
    printf '%s\t%s\t%s:%s\n' "$result" "$link" "$file" "$lineno"
  fi
done <<< "$matches"

printf 'summary\t%d\t%d\n' "$checked" "$failed"
[ "$failed" -eq 0 ] || exit 1
