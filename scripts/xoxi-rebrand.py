#!/usr/bin/env python3
"""Surgical XoxiClaw rebrand: rename user-facing brand text + CLI examples,
preserve load-bearing identifiers (module specifiers, package IDs, URLs, env vars,
legacy paths, TS symbols)."""
import os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DRY = "--apply" not in sys.argv

# Only walk the running-app source + UI by default; extra dirs via args.
TARGET_DIRS = ["src", "ui"]
for a in sys.argv[1:]:
    if not a.startswith("--"):
        TARGET_DIRS = [a]
        break

EXCLUDE_DIRS = {"node_modules", "dist", "dist-runtime", ".git", "coverage", ".artifacts"}
EXTS = {".ts", ".tsx", ".js", ".mjs", ".cjs", ".html", ".css", ".scss", ".md", ".mdx", ".json", ".txt"}

# PascalCase brand word: standalone "OpenClaw" NOT part of an identifier
#  - left:  not preceded by ident char, @, /, .   (avoids @openclaw, x.OpenClaw, MyOpenClaw)
#  - right: not followed by ident char or .        (avoids OpenClawConfig, OpenClaw.member)
RE_PASCAL = re.compile(r"(?<![A-Za-z0-9_@/.])OpenClaw(?![A-Za-z0-9_.])")
# Lowercase CLI-example word: "openclaw" used as a command (followed by a space),
# not a module path / scoped pkg / legacy dotfile / larger identifier.
RE_CLI = re.compile(r"(?<![A-Za-z0-9_@/.])openclaw(?= )")
# camelCase + odd-case brand (rare)
RE_CAMEL = re.compile(r"(?<![A-Za-z0-9_@/.])openClaw(?![A-Za-z0-9_.])")
RE_TITLE = re.compile(r"(?<![A-Za-z0-9_@/.])Openclaw(?![A-Za-z0-9_.])")

def transform(text):
    n = 0
    text, c = RE_PASCAL.subn("XoxiClaw", text); n += c
    text, c = RE_CLI.subn("xoxiclaw", text); n += c
    text, c = RE_CAMEL.subn("xoxiClaw", text); n += c
    text, c = RE_TITLE.subn("Xoxiclaw", text); n += c
    return text, n

total_files = 0
total_subs = 0
per_file = []
for base in TARGET_DIRS:
    root = os.path.join(ROOT, base)
    if not os.path.isdir(root):
        continue
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in EXCLUDE_DIRS]
        for fn in filenames:
            if os.path.splitext(fn)[1] not in EXTS:
                continue
            p = os.path.join(dirpath, fn)
            try:
                with open(p, "r", encoding="utf-8") as f:
                    src = f.read()
            except (UnicodeDecodeError, OSError):
                continue
            new, n = transform(src)
            if n:
                total_files += 1
                total_subs += n
                per_file.append((n, os.path.relpath(p, ROOT)))
                if not DRY:
                    with open(p, "w", encoding="utf-8") as f:
                        f.write(new)

per_file.sort(reverse=True)
for n, rel in per_file[:25]:
    print(f"{n:5d}  {rel}")
print(f"\n{'DRY-RUN' if DRY else 'APPLIED'}: {total_subs} replacements across {total_files} files")
