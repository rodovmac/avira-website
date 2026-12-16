"""Compare a production build with the captured, public Avira deployment baseline.

Run after `npx next build --webpack`. This is an explicit deployment-comparison
check, not a restriction against intentionally developing a newer feature branch.
"""
import hashlib
import json
from html.parser import HTMLParser
from pathlib import Path


class PublicMarkup(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.in_body = False
        self.script_depth = 0
        self.tokens = []

    def handle_starttag(self, tag, attrs):
        if tag == 'body':
            self.in_body = True
        if tag == 'script':
            self.script_depth += 1
        if self.in_body and not self.script_depth:
            self.tokens.append(('open', tag, tuple(sorted(attrs))))

    def handle_endtag(self, tag):
        if tag == 'script':
            self.script_depth = max(0, self.script_depth - 1)
            return
        if self.in_body and not self.script_depth:
            self.tokens.append(('close', tag))
        if tag == 'body':
            self.in_body = False

    def handle_data(self, text):
        if self.in_body and not self.script_depth and text.strip():
            self.tokens.append(('text', ' '.join(text.split())))


def digest(data):
    return hashlib.sha256(data).hexdigest()


def main():
    root = Path(__file__).resolve().parents[1]
    baseline = json.loads((root / 'deploy/oracle/live-baseline.json').read_text(encoding='utf-8'))
    failures = []
    for relative, expected in baseline['public_assets'].items():
        path = root / relative
        if not path.exists() or digest(path.read_bytes()) != expected:
            failures.append(relative)
    for relative, expected in baseline['stylesheet_assets'].items():
        path = root / relative
        if not path.exists() or digest(path.read_bytes()) != expected:
            failures.append(relative)
    parser = PublicMarkup()
    parser.feed((root / '.next/server/app/index.html').read_text(encoding='utf-8'))
    markup = json.dumps(parser.tokens, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    if digest(markup) != baseline['public_markup_sha256']:
        failures.append('public homepage markup')
    for relative, expected in baseline['admin_source'].items():
        text = (root / relative).read_text(encoding='utf-8-sig').replace('\r\n', '\n').rstrip()
        if digest(text.encode('utf-8')) != expected:
            failures.append(relative)
    if failures:
        raise SystemExit('Build differs from the captured live baseline: ' + ', '.join(failures))
    print(f"Live baseline verified: {len(baseline['public_assets'])} public assets, "
          f"{len(baseline['stylesheet_assets'])} stylesheet, {len(parser.tokens)} markup tokens, "
          f"{len(baseline['admin_source'])} administrator source files.")
    print('Build-specific JavaScript hashes and browser hydration are not compared by this check.')


if __name__ == '__main__':
    main()
