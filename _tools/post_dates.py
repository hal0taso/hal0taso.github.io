"""公開用コピーにだけ、本文を最後に更新したコミットの日時を設定する。"""

from datetime import datetime, timedelta, timezone
from pathlib import Path
import re
import subprocess
import sys


def git(*args):
    return subprocess.check_output(["git", *args], text=True, encoding="utf-8")


def content(markdown):
    # 共有用メタデータや表・見出しの属性のみの変更は除外する。
    body = markdown.split("\n---\n", 1)[-1]
    return "\n".join(line for line in body.splitlines() if not line.startswith("{: "))


def modified_at(path):
    history = git("log", "--diff-filter=AM", "--format=%ct %H", "--", path).splitlines()
    if len(history) < 2:
        return None
    last, revision = history[0].split()
    current = content(git("show", f"{revision}:{path}"))
    for record in history[1:]:
        timestamp, revision = record.split()
        body = content(git("show", f"{revision}:{path}"))
        if current != body:
            return datetime.fromtimestamp(int(last), timezone(timedelta(hours=9)))
        last = timestamp
    return None


def prepare(staging):
    if staging.resolve() == Path.cwd().resolve():
        raise ValueError("公開用コピーのディレクトリを指定してください")
    for folder in ("_posts", "en/_posts"):
        for post in (staging / folder).glob("*.md"):
            source = post.read_text(encoding="utf-8")
            front = source.split("\n---\n", 1)[0]
            if not source.startswith("---\n") or re.search(r"^last_modified_at:", front, re.M):
                continue
            date = modified_at(post.relative_to(staging).as_posix())
            if date and date.date().isoformat() > post.name[:10]:
                post.write_text(f"---\nlast_modified_at: {date.isoformat()}\n" + source[4:], encoding="utf-8")
                print(post.name, date.isoformat())


if __name__ == "__main__":
    prepare(Path(sys.argv[1]))
