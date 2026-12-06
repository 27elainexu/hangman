"""The shared Hangman dictionary, indexed once when the server starts."""

from collections import defaultdict
from pathlib import Path

WORD_FILE = Path(__file__).resolve().parents[1] / "data" / "words.txt"


def _load():
    words = tuple(dict.fromkeys(WORD_FILE.read_text(encoding="ascii").splitlines()))
    by_length = defaultdict(list)
    for word in words:
        if not (word.isascii() and word.isalpha() and word.islower()):
            raise ValueError(f"Expected lowercase letters in {WORD_FILE}: {word!r}")
        by_length[len(word)].append(word)
    if not words:
        raise ValueError(f"Empty dictionary: {WORD_FILE}")
    return words, {length: tuple(group) for length, group in by_length.items()}


WORDS, _BY_LENGTH = _load()


def candidates(pattern: str, guessed: tuple[str, ...]) -> tuple[str, ...]:
    """Return words that would produce exactly this visible pattern."""
    guessed_letters = set(guessed)
    return tuple(
        word for word in _BY_LENGTH.get(len(pattern), ())
        if all(letter == shown if shown != "_" else letter not in guessed_letters
               for letter, shown in zip(word, pattern))
    )
