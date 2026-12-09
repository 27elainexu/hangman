"use strict";

const sharedModel = String.raw`
<p>Let \(X\) be the hidden phrase and \(p(x)\) be the probability that \(X=x\), given all previous answers. Let \(\mathcal X\) be the set of phrases still possible.</p>
<p>For a character \(a\), let \(R_a(x)\) be the set of positions where \(a\) occurs in \(x\). Under assignment scoring, asking for \(a\) costs</p>
<p>\[
c(a)=\begin{cases}
  2 &amp; \text{if }a\text{ is a vowel},\\
  1 &amp; \text{otherwise}.
\end{cases}
\]</p>
<p>Words are initially assumed to be independently and uniformly chosen from the dictionary. If word boundaries are unknown, the solver considers all word-length combinations that fit the total character count and the configured word-count weights.</p>
<p>Candidate probabilities are updated using Bayes’ rule after each response. When lies are enabled, a phrase containing a letter reported absent can remain possible. Its probability is weighted by the chance of a false absence while a lie is available. Refusals provide no information about the phrase.</p>
<p>For large candidate pools, the solver uses random samples to approximate the probability distribution. A correct full-phrase guess ends the round.</p>`;

const policyMethods = {
  "random": String.raw`
<p>Guess a uniformly random letter that has not yet been answered.</p>`,

  "fixed-frequency": String.raw`
<p>Guess letters in the fixed frequency order <code>ETAOINSHRDLCUMWFGYPBVKJXQZ</code>.</p>`,

  "better-frequency": String.raw`
<p>Guess the character with the highest probability of occurring in the hidden phrase per point spent.</p>
<p>\[
\operatorname{score}(a)=\frac{P(a\in X)}{c(a)}
\]</p>
<p>Multiple occurrences of the same character count only once.</p>`,

  "largest-number-of-groups": String.raw`
<p>Each character divides the candidate phrases into groups according to its positions in the phrase.</p>
<p>Guess the character that creates the largest number of distinct groups.</p>
<p>\[
\operatorname{score}(a) = \left|\{R_a(x):x\in\mathcal X\}\right|
\]</p>
<p>Each distinct position set counts once, regardless of its size, probability, or guess cost.</p>`,

  "reduction": String.raw`
<p>Guess the character that eliminates the largest expected number of candidates per point spent.</p>
<p>Since candidates may have unequal probabilities, define the effective number of candidates as</p>
<p>\[
D(p)=\frac{1}{\sum_x p(x)^2}.
\]</p>
<p>When all \(N\) candidates are equally likely, \(D(p)=N\).</p>
<p>For each possible reply, update the probabilities to \(p_{\text{after}}\). Average the resulting effective counts using the reply probabilities. The score of a guess is</p>
<p>\[
\operatorname{score}(a)= \frac{D(p)-\mathbb E[D(p_{\text{after}})]}{c(a)}.
\]</p>`,

  "entropy": String.raw`
<p>Guess the character that provides the greatest expected reduction in entropy per point spent.</p>
<p>The entropy of the hidden phrase is</p>
<p>\[
H(X)=-\sum_x p(x)\log_2p(x).
\]</p>
<p>Let \(Y_a\) be the response to guessing character \(a\). The expected information gained is</p>
<p>\[
I(X;Y_a)=H(X)-H(X\mid Y_a).
\]</p>
<p>Choose the character maximizing</p>
<p>\[
\operatorname{score}(a)=\frac{I(X;Y_a)}{c(a)}.
\]</p>
<p>With truthful answers and no refusals, \(I(X;Y_a)=H(Y_a)\). When lies or refusals are possible, mutual information accounts for the uncertainty introduced by those responses.</p>`,

  "layer-info": String.raw`
<p>Extend greedy information by considering the next \(d\) guesses in one plan.</p>
<p>For each possible first guess, consider its possible responses and the best subsequent guesses for each response. Choose the plan maximizing</p>
<p>\[
\frac{\mathbb E[\text{total information gained}]} {\mathbb E[\text{total points spent}]}.
\]</p>
<p>Only the top \(w\) characters ranked by greedy information, together with the most probable full phrase, are considered at each step.</p>
<p>Here, \(d\) is the search depth and \(w\) is the search width.</p>`,

  "layer-cost": String.raw`
<p>Search \(d\) guesses ahead, choosing the plan that minimizes the expected total cost of solving the phrase.</p>
<p>Under assignment scoring, estimate the remaining cost at the search horizon using</p>
<p>\[
V_0(s)=1+H(X).
\]</p>
<p>This heuristic treats each remaining bit of uncertainty as approximately one additional point and includes one point for final confirmation. Custom scoring uses the configured confirmation price.</p>
<p>For each reply \(y\), add the current cost \(c(a,y)\) to the remaining cost in the updated state \(s_y\). Average over replies and choose the cheapest action.</p>
<p>\[
V_d(s)=\min_a\mathbb E\!\left[c(a,Y_a)+V_{d-1}(s_{Y_a})\right].
\]</p>
<p>A correct full-phrase guess has zero continuation cost.</p>`,

  "pruned": String.raw`
<p>Search until the phrase is solved.</p>
<p>At each step, consider only the top \(w\) characters ranked by greedy information and the most probable full phrase.</p>
<p>Calculate the expected total cost of each possible continuation and choose the cheapest one.</p>
<p>To limit computation, the current implementation switches to guessing the most probable phrase after expanding 120 non-singleton states.</p>`,

  "exact": String.raw`
<p>Consider every possible character guess, full-phrase guess, response, and subsequent decision until the game is completed.</p>
<p>Let \(V(s)\) denote the minimum expected remaining cost from state \(s\). Then</p>
<p>\[
V(s)=\min_a \sum_y P(y\mid s,a) \left[c(a,y)+V(s_y)\right],
\]</p>
<p>where \(s_y\) is the updated state after receiving response \(y\), and completed games have remaining cost zero.</p>
<p>When the search finishes, its choice minimizes expected points under the assumed probability model. Because exhaustive search is expensive, the current implementation only attempts it with at most eight fully enumerated candidate phrases, subject to a computation limit.</p>`
};
