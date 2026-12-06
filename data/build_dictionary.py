"""Rebuild the browser dictionary after changing data/words.txt."""
from pathlib import Path

folder = Path(__file__).resolve().parent
words = (folder / "words.txt").read_text(encoding="ascii").splitlines()
if not words or any(not (word.isascii() and word.islower() and word.isalpha()) for word in words):
    raise ValueError("Expected one lowercase ASCII word per line.")
(folder.parent / "web/static/assignment/words.js").write_text(
    'const dictionaryWords = `' + '\n'.join(dict.fromkeys(words)) + '`.split("\\n");\n',
    encoding="ascii",
)
