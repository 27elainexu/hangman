"""Copy this function into another strategy file to implement a solver."""

from secrets import choice
from string import ascii_lowercase


def guess(pattern: str, guessed: tuple[str, ...], misses_left: int) -> str:
    """Return one unused letter. Unknown positions in pattern contain '_'."""
    return choice([letter for letter in ascii_lowercase if letter not in guessed])
