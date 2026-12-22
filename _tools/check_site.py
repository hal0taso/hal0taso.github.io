"""公開用の Jekyll 出力を検査する。外部アクセスは --external 指定時のみ。"""

import argparse
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from http.client import HTTPException
import json
from pathlib import Path
import re
import subprocess
import sys
from urllib.error import HTTPError
from urllib.parse import quote, unquote, urljoin, urlsplit
from urllib.request import Request, urlopen


# kramdown が出力する区切りを調べる。コード例や数式内の改行 \\[6pt] は除外。
DELIMITER = re.compile(r"(?<!\\)(?:\\[()\[\]]|\$\$)")
END = {r"\(": r"\)", r"\[": r"\]", "$$": "$$"}
IGNORE = {"script", "noscript", "style", "textarea", "pre", "code", "option"}


class Page(HTMLParser):
    def __init__(self, root, path):
        super().__init__()
        self.path = path
        self.canonical = None
        self.anchors = set()
        self.links = []
        self.math = []
        self.errors = []
        self.ignored = 0
        self.feed((root / path).read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        location = f"{self.path}:{self.getpos()[0]}"
        if tag in IGNORE:
            self.ignored += 1
        if "id" in a:
            self.anchors.add(a["id"])
        if tag == "a" and "name" in a:
            self.anchors.add(a["name"])
        if tag == "link" and a.get("rel") == "canonical":
            self.canonical = a.get("href")
        for key in ("href", "src", "poster", "action"):
            if a.get(key):
                self.links.append((location, a[key], tag))
        if tag == "img" and not (a.get("src") or a.get("srcset")):
            self.errors.append(f"{location} 画像の参照先が空です")
        if a.get("srcset") and "data:" not in a["srcset"]:
            for item in a["srcset"].split(","):
                if item.strip():
                    self.links.append((location, item.split()[0], tag))
        if tag == "meta" and (a.get("property") or a.get("name")) in {"og:image", "twitter:image"}:
            if not a.get("content"):
                self.errors.append(f"{location} 共有画像の参照先が空です")
            else:
                self.links.append((location, a["content"], tag))

    def handle_endtag(self, tag):
        if tag in IGNORE:
            self.ignored -= 1

    def handle_data(self, text):
        if self.ignored:
            return
        opening = None
        for token in DELIMITER.finditer(text):
            if opening is None:
                line = self.getpos()[0] + text.count("\n", 0, token.start())
                location = f"{self.path}:{line}"
                if token.group() not in END:
                    self.errors.append(f"{location} 数式の開始記号がありません")
                    continue
                opening = token
            elif token.group() == END[opening.group()]:
                self.math.append((location, text[opening.end():token.start()], opening.group() != r"\("))
                opening = None
        if opening:
            self.errors.append(f"{location} 数式の終了記号 {END[opening.group()]} がありません")


def check_math(formulas):
    if not formulas:
        return []
    # サイトと同じ版を使用。数式は実行コードに埋め込まず標準入力で渡す。
    script = """
        const katex = require('./assets/katex/katex.min.js');
        for (const [location, tex, displayMode] of JSON.parse(require('fs').readFileSync(0, 'utf8'))) {
            try {
                katex.renderToString(tex, {displayMode, throwOnError: true, strict: false});
            } catch (error) {
                console.log(location, error.message.replaceAll('\\n', ' '));
            }
        }
    """
    result = subprocess.run(
        ["node", "-e", script], cwd=Path(__file__).resolve().parents[1],
        input=json.dumps(formulas), text=True, stdout=subprocess.PIPE, check=True,
    )
    return result.stdout.splitlines()


def check_links(pages, files, external):
    origin = pages["index.html"].canonical or "https://hal0taso.github.io/"
    site = urlsplit(origin)
    for path, page in pages.items():
        base = urljoin(origin, quote(path))
        for location, href, tag in page.links:
            try:
                target = urlsplit(urljoin(base, href))
            except ValueError:
                yield f"{location} 無効な URL {href}"
                continue
            if target.scheme not in ("https", "http"):
                continue
            if target.netloc != site.netloc:
                # フォーム、アクセス解析タグ、共有ボタンは送信先を開かない。
                if tag in ("a", "img") and target.path != "/sharing/share-offsite/":
                    external.setdefault(target._replace(fragment="").geturl(), location)
                continue
            file = unquote(target.path.removeprefix(site.path)).lstrip("/")
            if not file or file.endswith("/"):
                file += "index.html"
            elif file not in files and file + "/index.html" in files:
                file += "/index.html"
            anchor = unquote(target.fragment).split(":~:text=")[0]
            if file not in files:
                yield f"{location} リンク先がありません {href}"
            elif file in pages and anchor and anchor.lower() != "top" and anchor not in pages[file].anchors:
                yield f"{location} アンカーがありません {href}"


def has_exif(path):
    # JPEG の APP1 と、PNG の eXIf / WebP の EXIF チャンクに続く TIFF ヘッダー。
    if path.suffix.lower() not in (".jpg", ".jpeg", ".png", ".webp", ".avif", ".heic"):
        return False
    data = path.read_bytes()
    if path.suffix.lower() in (".avif", ".heic"):
        return b"Exif\x00" in data
    return b"Exif\x00\x00" in data or re.search(
        rb"(?:eXIf|EXIF.{4})(?:II\x2a\x00|MM\x00\x2a)", data, re.DOTALL
    )


def check_external(url):
    for method in ("HEAD", "GET"):
        try:
            with urlopen(Request(url, method=method), timeout=8):
                return None
        except HTTPError as error:
            error.close()
            if method == "HEAD" and error.code in (403, 404, 405, 410, 501):
                continue
            return f"HTTP {error.code}"
        except (OSError, ValueError, HTTPException) as error:
            return str(error)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path)
    parser.add_argument("--external", action="store_true", help="外部リンクも確認（警告のみ）")
    args = parser.parse_args()
    root = args.site
    if not (root / "index.html").is_file():
        parser.error(f"{root} に公開用 index.html がありません")
    files = {p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file()}
    pages = {p: Page(root, p) for p in sorted(files) if p.endswith(".html")}
    formulas = [m for page in pages.values() for m in page.math]
    errors = [e for page in pages.values() for e in page.errors]
    external = {}
    errors.extend(check_links(pages, files, external))
    errors.extend(check_math(formulas))
    errors.extend(f"{p} に EXIF が残っています" for p in sorted(files) if has_exif(root / p))
    for error in errors:
        print(error, file=sys.stderr)
    if args.external:
        with ThreadPoolExecutor(max_workers=4) as pool:
            for url, problem in zip(external, pool.map(check_external, external)):
                if problem:
                    print(f"警告 {external[url]} {url} ({problem})", file=sys.stderr)
    print(f"{len(pages)} ページ、数式 {len(formulas)} 件、エラー {len(errors)} 件")
    return int(bool(errors))


if __name__ == "__main__":
    sys.exit(main())
