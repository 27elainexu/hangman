# Hangman

Open `index.html` directly in a browser for the **weighted assignment lab**. The same files work under a GitHub Pages project path. The local Python server also links to the assignment lab.

## Weighted assignment lab

Simulation supports random dictionary words and custom phrases. In Manual mode the teacher enters the length including spaces, then reports every matching position (numbered from 1) or marks the query absent. Use the full-guess control to propose a word or phrase in either mode.

Every query counts once. Consonants and SPACE cost 1, vowels cost 2, a correct full guess costs 1, and a wrong full guess costs three times the number of covered positions. Revealing the last position or correctly guessing the phrase ends play.

Both strategies ask SPACE first. Dummy follows `ETAOINSHRDLCUMWFGYPBVKJXQZ`. Most common remaining letter counts distinct dictionary words containing each unasked letter. For phrases it pools distinct matches across unfinished word slots after revealing the spaces. Ties and empty candidate sets use Dummy order. Both strategies issue character queries automatically. The full-guess control is available to the operator.

After editing `data/words.txt`, run `python3 data/build_dictionary.py` to refresh the offline browser copy.

## Python strategy simulator

A local strategy lab for solving Hangman using information theory. Step through a strategy's guesses or use auto-play to watch a round. Six incorrect letters end the round.

## Run

With Python 3.9 or newer, run `python3 web/server.py` and open http://127.0.0.1:8000. Use `--port 8001` to choose another port.

## Implement a strategy

Use `random.py` as the template for any of the five other strategy files. Define `guess(pattern, guessed, misses_left)` and return one unguessed lowercase ASCII letter. The pattern uses underscores for hidden letters. The guess history is a tuple in chronological order and includes hits and misses. For example, after guessing `e` and `x` against “cedar”, the inputs are `"_e___"`, `("e", "x")`, and `5`.

Restart the server to pick up strategy changes. Files with a callable `guess` become selectable in the UI.

## Dictionary

Each round draws uniformly from `data/words.txt`. The bundled list comes from the Webster’s Second International word list shipped as `/usr/share/dict/web2` on macOS. It includes distinct lowercase ASCII entries of 3–12 letters, including uncommon words. To use a different dictionary, replace the file with one lowercase word per line and restart the server.

In a strategy file, use `from dictionary import WORDS, candidates`. `WORDS` is the complete tuple of possible answers. `candidates(pattern, guessed)` returns the words consistent with every guess, including repeated letters and misses. For example, after guessing `e` and `x`, a candidate for `"_e___"` must have exactly one `e` in the second position and contain no `x`.
