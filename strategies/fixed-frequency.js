/**
 * Fixed frequency scans LETTER_FREQUENCY_ORDER from left to right and returns the first unasked
 * letter. Every reply advances the scan, whether the letter appears or is absent.
 * Other strategies use this order to resolve ties.
 */
"use strict";

const LETTER_FREQUENCY_ORDER = "ETAOINSHRDLCUMWFGYPBVKJXQZ";

function nextFrequencyLetter(available) {
  return [...LETTER_FREQUENCY_ORDER].find(letter => available.includes(letter));
}
