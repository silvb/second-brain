#!/bin/bash
# PostToolUse hook: after Edit/Write under src/content/docs/, require
# frontmatter with non-empty title and description. Exit 2 blocks the
# result and feeds stderr back to Claude.

input=$(cat)
file_path=$(printf '%s' "$input" | python3 -c "import sys, json; print(json.load(sys.stdin).get('tool_input', {}).get('file_path', ''))" 2>/dev/null)

case "$file_path" in
	*/src/content/docs/*.md | */src/content/docs/*.mdx) ;;
	*) exit 0 ;;
esac

[ -f "$file_path" ] || exit 0

python3 - "$file_path" <<'PY'
import re
import sys

path = sys.argv[1]
with open(path, encoding="utf-8") as f:
    text = f.read()

match = re.match(r"^---\n(.*?)\n---(\n|$)", text, re.S)
if not match:
    print(f"{path}: note is missing a frontmatter block (--- ... ---)", file=sys.stderr)
    sys.exit(2)

frontmatter = match.group(1)
missing = [
    field
    for field in ("title", "description")
    if not re.search(rf"^{field}\s*:\s*\S", frontmatter, re.M)
]
if missing:
    print(f"{path}: frontmatter is missing required field(s): {', '.join(missing)}", file=sys.stderr)
    sys.exit(2)
PY
exit $?
