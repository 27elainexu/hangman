"use strict";

const strategyGroups = [
  ["Baselines", [
    ["random", "Random", [
      "List the letters A through Z that have not received a positions or absent reply.",
      "Give each available letter the same chance and draw one. If four letters remain, each has a 1-in-4 chance, even if one appears in many more dictionary words.",
      "Ask for that letter and update the board and candidates from the reply. Draw again on the next turn. Once the full candidate pool contains one phrase, submit it for confirmation."
    ], "letter-selection"],
    ["fixed-frequency", "Dummy — Fixed frequency", [
      "Use the fixed order ETAOINSHRDLCUMWFGYPBVKJXQZ. The same list applies to every word and phrase.",
      "Scan from the start and ask for the first letter that has not received a positions or absent reply. After E and T have been answered, the next letter is A, even though it costs two points by default.",
      "Use the reply to update the board and candidates. Submit the phrase once the full candidate pool has a single answer."
    ], "fixed-frequency"]
  ]],
  ["One-step strategies", [
    ["better-frequency", "Candidate frequency", [
      "Start with the remaining phrases and their probabilities after the replies so far. For each letter still hidden, add the probabilities of the phrases containing it anywhere. Each phrase contributes once, even if the letter occurs in two words.",
      "Divide each total by the cost of asking. If E occurs with 80% probability and S with 60%, their default scores are 0.80 ÷ 2 = 0.40 and 0.60 ÷ 1 = 0.60.",
      "Ask the highest-scoring letter (S in this example). Update the phrase probabilities from the reply and calculate the scores again."
    ], "reply-partitions"],
    ["largest-number-of-groups", "Largest number of groups", [
      "Try a letter on every candidate phrase being considered. Write down all positions where it occurs. An empty list means absent.",
      "Group phrases with identical position lists. For T in TENT, TEST, TEAM and SEAM, the lists are [1, 4], [1, 4], [1] and []. That makes three groups.",
      "Count the groups for each letter still hidden and ask the letter with the most. Each distinct pattern counts once regardless of its probability or the letter’s price.",
      "Update the candidates and regroup on the next turn. If no letter splits the pool, try a most probable phrase."
    ], "letter-selection"],
    ["reduction", "Expected candidate reduction", [
      "Measure how many plausible phrases you effectively have. Square each phrase probability, add the squares, and take the reciprocal. Four equally likely phrases give an effective count of four.",
      "Try a letter and predict each possible reply using the lie and refusal settings. For each reply, update the probabilities and calculate the new effective count.",
      "Average those new counts using the probability of each reply. For a truthful split of four equally likely phrases into groups of three and one, the expected count is ¾ × 3 + ¼ × 1 = 2.5.",
      "Subtract that average from the starting count, then divide by the letter’s price. The example removes 1.5 effective candidates for a one-point letter. Ask the letter with the highest score."
    ], "reply-partitions"],
    ["entropy", "Greedy information", [
      "Measure the uncertainty about the whole phrase in bits. For each phrase with probability p, add −p × log₂(p). Four equally likely phrases start at two bits.",
      "Try a letter. Work out how likely each reply is, including each exact position list, an absence and any allowed refusal. A false absence can leave a phrase containing the letter in play.",
      "For each reply, update the phrase probabilities and measure the uncertainty that would remain. Average those uncertainties by reply probability, then subtract from the starting uncertainty.",
      "Divide the expected bits learned by the letter’s cost. A truthful split into two equal pairs learns one bit. That scores 1 bit per point for a consonant or 0.5 for a two-point vowel. Ask the highest-scoring letter."
    ], "reply-partitions"]
  ]],
  ["Lookahead strategies", [
    ["layer-info", "Multi-layer information", [
      "Rank letters by immediate information per point. Keep the leading informative letters up to the search width, and include a most probable full-phrase guess.",
      "Create a branch for each possible reply to each guess. Update the board, phrase probabilities and remaining allowances separately on each branch.",
      "Repeat until the selected depth or a correct full guess. At depth two, an absent reply can lead to a different second guess than a reply revealing positions 2 and 5.",
      "Compare plans by their expected total bits learned divided by expected total points. To find the best ratio, the solver tries a rate in bits per point, chooses branches that maximize bits minus rate times points, and updates the rate from that plan.",
      "Make the winning plan’s first guess. After the actual reply, plan again from the new board."
    ], "information-search"],
    ["layer-cost", "Multi-layer expected cost", [
      "Shortlist the leading letters by information per point and add a most probable phrase guess. Search width controls how many letters to keep.",
      "For each move, work out the price and probability of each reply. A wrong phrase guess uses the configured penalty, including the number of covered positions under assignment scoring.",
      "Explore follow-up moves until the depth limit. At an unresolved leaf, estimate the points still needed as the correct-guess price plus the remaining phrase entropy. For example, two bits at the limit and a one-point confirmation give an estimate of three more points.",
      "Work back toward the current turn. For each move, add its expected price to the probability-weighted future cost. Keep the cheapest continuation per reply, then play the first move with the lowest estimated total."
    ], "information-search"]
  ]],
  ["Search-to-completion strategies", [
    ["pruned", "Pruned full-depth search", [
      "At each decision, rank letters by information per point. Keep the leading letters allowed by the search width and add a most probable phrase guess.",
      "Follow each shortlisted move through its possible replies. On each branch update the board, phrase probabilities, costs and allowances, then build a new shortlist.",
      "Continue through final confirmation. After 120 expanded decision states, newly expanded states consider only a most probable phrase guess. If it is rejected, the branch continues with the remaining candidates.",
      "Work backward from completed games. Weight each continuation’s cost by its reply probability and choose the first move with the lowest expected points among the branches searched."
    ], "information-search"],
    ["exact", "Exact optimal search", [
      "Start with the complete probability distribution over at most eight remaining phrases. Consider each letter, SPACE and each remaining full-phrase guess.",
      "For each move, list every possible reply, its probability, its point cost and the resulting board and probabilities. A correct phrase ends that branch. A refusal uses an allowance and leaves the game active.",
      "For each unfinished branch, solve the same decision again. Reuse previously solved states and skip choices whose minimum possible cost already reaches the best known cost.",
      "For each first move, average “points for this reply + best future points” across replies. Choose the move with the smallest average. This minimizes expected points under the solver’s assumed rules.",
      "If the complete pool or search exceeds the browser limits, the lab reports that limit. A small experiment dictionary lets you try this search from the opening turn."
    ], "information-search"]
  ]]
];

