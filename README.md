# Hangman Lab

[Open the assignment lab](https://27elainexu.github.io/hangman/) or open `index.html` locally. Step through a simulation, enter a teacher’s replies in Manual mode, or compare strategies on the same list of words and phrases.

Select solvers to play side by side or compare them on a shared target list. Model and search settings control word-count weights, assumed and actual reply probabilities, deception limits, and search budgets. Try a small experiment dictionary for exact search. The default dictionary is Webster’s Second International.

The judge draws for a refusal first, then for a false absence on an eligible letter hit. Each defaults to 10% while its one-use allowance remains. SPACE and phrase verdicts are truthful when answered. A correct full guess ends the round.

The [Algorithms tab](web/static/assignment/index.html#algorithms) explains the shared model and each strategy. Its equations render offline with the bundled KaTeX library. All strategies live in [strategies/](strategies/). After editing `data/words.txt`, run `node data/build_dictionary.mjs` to refresh the browser copy.

Run the model and strategy checks with `node --test tests/strategies.cjs`.

For GitHub Pages, publish `main` from the repository root.
