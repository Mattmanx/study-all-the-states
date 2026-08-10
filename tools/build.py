"""Inline src/* into a single self-contained index.html."""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, "src")

# Order matters: data and pure logic before the views that consume them.
JS_FILES = ["map-data.js", "matcher.js", "storage.js", "quiz.js", "views.js"]


def read(name):
    with open(os.path.join(SRC, name)) as fh:
        return fh.read()


def main():
    js = "\n".join(read(name) for name in JS_FILES)
    css = read("app.css")
    html = read("app.html")
    for token, value in (("{{CSS}}", css), ("{{JS}}", js)):
        assert token in html, "missing %s in app.html" % token
        html = html.replace(token, value)
    assert "{{" not in html, "unreplaced template token remains"
    out = os.path.join(ROOT, "index.html")
    with open(out, "w") as fh:
        fh.write(html)
    print("wrote %s (%.1f KB)" % (out, os.path.getsize(out) / 1024.0))


if __name__ == "__main__":
    main()
