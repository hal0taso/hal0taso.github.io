"""公開前チェックの正常系と、公開を止めるべき変更を検証する。"""

from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from pathlib import Path
import runpy
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch


SCRIPT = Path(__file__).with_name("check_site.py")


class SiteCheck(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.site = Path(directory.name)
        (self.site / "index.html").write_text(
            '<link rel="canonical" href="https://example.org/">'
            '<a href="https://example.org/post/#%E5%9B%B3">図</a>'
            '<a id="home" href="https://example.invalid/reference">参考文献</a>'
        )
        (self.site / "post").mkdir()

    def check(self, body, expected_status):
        (self.site / "post/index.html").write_text('<h2 id="図">図</h2>\n' + body)
        result = subprocess.run(
            [sys.executable, SCRIPT, self.site],
            text=True, capture_output=True,
        )
        self.assertEqual(result.returncode, expected_status, result.stderr)
        return result

    def test_valid(self):
        result = self.check(r"""
            <a href="../?q=1#home">戻る</a>
            <code>\(\bad\)</code><pre>$$</pre><script>\[</script>
            <p>\(x^2\)</p>
            \[\begin{aligned}x&amp;=1\\[6pt]y&amp;=2\end{aligned}\]
        """, 0)
        self.assertIn("数式 2 件", result.stdout)
        self.assertFalse(result.stderr)

    def test_broken_links(self):
        result = self.check("""
            <a href="#missing">見出し</a><a href="/old/">リンク</a>
            <img src="../deleted.jpg" alt=""><meta property="og:image" content="/no-card.png">
        """, 1)
        for missing in ("#missing", "/old/", "../deleted.jpg", "/no-card.png"):
            self.assertIn(missing, result.stderr)

    def test_math(self):
        result = self.check(r"<p>\(\badCommand\)</p><p>$$x + 1</p>", 1)
        self.assertIn("badCommand", result.stderr)
        self.assertIn("終了記号", result.stderr)

    def test_external_timeout_only_warns(self):
        (self.site / "post/index.html").write_text('<h2 id="図">図</h2>')
        stderr = StringIO()
        with patch("urllib.request.urlopen", side_effect=TimeoutError("timeout")) as fetch:
            check = runpy.run_path(str(SCRIPT))["main"]
            with patch.object(sys, "argv", [str(SCRIPT), str(self.site), "--external"]):
                with redirect_stderr(stderr), redirect_stdout(StringIO()):
                    self.assertEqual(check(), 0)
            fetch.assert_called_once()
        self.assertIn("警告", stderr.getvalue())
        self.assertIn("https://example.invalid/reference", stderr.getvalue())

    def test_unreferenced_exif(self):
        # 画像本体は不要。公開先にあるメタデータのシグネチャだけで検出する。
        (self.site / "a.JPG").write_bytes(b"\xff\xd8\xff\xe1\x00\x08Exif\x00\x00")
        (self.site / "b.png").write_bytes(b"eXIfII\x2a\x00")
        (self.site / "c.webp").write_bytes(b"EXIF\x04\x00\x00\x00MM\x00\x2a")
        result = self.check("", 1)
        for name in ("a.JPG", "b.png", "c.webp"):
            self.assertIn(name, result.stderr)


if __name__ == "__main__":
    unittest.main()
