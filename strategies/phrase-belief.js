/**
 * Build the posterior from public replies. Each hypothesis specifies which
 * absent replies were false. A suffix DP counts dictionary completions
 * by offset, remaining words and which false absences still need a matching word.
 * Each completion has the same weight within a word-count/lie hypothesis.
 * Unranking lets large phrase spaces be sampled without building their product.
 */
"use strict";

function phraseBelief(round, index, sampleLimit) {
  const {rules, board, history} = round;
  const size = board.length;
  const turns = history.filter(h => h.type === "character");
  const spaces = turns.find(h => h.query === " ");
  const replies = turns.filter(h => h.query !== " ");
  const denied = new Set(history.filter(h => h.type === "phrase" && h.reply === "Incorrect").map(h => h.query));
  const p = rules.allowLie ? rules.solverLie : 0;
  const totalWords = [...index.values()].reduce((sum, pool) => sum + pool.length, 0);
  const lengths = [...index.keys()];
  const components = [];
  const groups = new Map();
  const maxLies = rules.allowLie ? rules.maxLies : 0;
  const wordCounts = rules.wordWeights;
  const minLength = Math.min(...lengths);
  const maxLength = Math.max(...lengths);

  function pool(start, length) {
    const key = start + "/" + length;
    if (groups.has(key)) return groups.get(key);
    const map = new Map();
    const end = start + length;
    if (!board.slice(start,end).includes(" ")) {
      const checks = replies.map(h => ({
        letter:h.query, positive:h.positions.length > 0,
        positions:h.positions.filter(pos => pos > start && pos <= end).map(pos => pos-start-1)
      }));
      for (const word of index.get(length) ?? []) {
        let mismatch = 0n, misses = 0;
        let valid = true;
        for (const [i, check] of checks.entries()) {
          let pos = word.indexOf(check.letter);
          if (!check.positive) {
            if (pos >= 0) {
              if (!p || ++misses > maxLies) { valid = false; break; }
              mismatch |= 1n << BigInt(i);
            }
          } else {
            for (const expected of check.positions) {
              if (pos !== expected) { valid = false; break; }
              pos = word.indexOf(check.letter,pos+1);
            }
            if (!valid || pos >= 0) { valid = false; break; }
          }
        }
        if (valid) {
          if (!map.has(mismatch)) map.set(mismatch, []);
          map.get(mismatch).push(word);
        }
      }
    }
    groups.set(key,map);
    return map;
  }

  // Only construct lie histories realizable by dictionary word slots.
  const labels = new Set([0n]);
  const starts = spaces ? [0,...spaces.positions] : Array.from({length:size},(_,i) => i);
  for (const start of starts) for (const length of lengths) {
    const end = start+length;
    if (end > size || spaces && end < size && board[end] !== " ") continue;
    if (!spaces && !replies.length) continue;
    for (const tag of pool(start,length).keys()) {
      if (!tag) continue;
      for (const prev of [...labels]) {
        const combined = tag | prev;
        if (combined.toString(2).replaceAll("0","").length <= maxLies) labels.add(combined);
      }
    }
  }
  for (const label of labels) {
    let used = 0, likelihood = 1;
    replies.forEach((h,i) => {
      if (label & (1n << BigInt(i))) { likelihood *= p; used++; }
      else if (h.positions.length && used < maxLies) likelihood *= 1-p;
    });
    if (!likelihood) continue;
    const cache = new Map();
    function suffix(start,n,needed) {
      const key = [start,n,needed].join("/");
      if (cache.has(key)) return cache.get(key);
      const node = {start,count:0, edges:[]};
      cache.set(key,node);
      if (size-start < n*minLength+n-1 || size-start > n*maxLength+n-1) return node;
      for (const length of lengths) {
        const end = start+length;
        if (n === 1 ? end !== size : end >= size) continue;
        if (n > 1 && (board[end] && board[end] !== " " || spaces && board[end] !== " ")) continue;
        for (const [tag,words] of pool(start,length)) {
          if ((tag & label) !== tag) continue;
          const requireHit = needed & ~tag;
          const tail = n > 1 ? suffix(end+1,n-1,requireHit) : null;
          const stride = tail?.count ?? Number(!requireHit);
          if (!stride) continue;
          node.edges.push({words,tail,stride});
          node.count += words.length*stride;
        }
      }
      return node;
    }
    const knownCount = spaces ? spaces.positions.length+1 : 0;
    // Once SPACE is answered, condition directly on its observed layout.
    const counts = knownCount ? [knownCount] : wordCounts.map((_,i) => i+1);
    for (const n of counts) {
      const prior = wordCounts[n-1];
      if (!prior) continue;
      const node = suffix(0,n,label);
      if (node.count) components.push({node, used,
        weight:likelihood * prior / (knownCount ? 1 : totalWords**n)});
    }
  }
  function unrank(node, rank) {
    for (const {words,tail,stride} of node.edges) {
      if (rank < words.length*stride) {
        const word = words[Math.floor(rank/stride)];
        return tail ? word+" "+unrank(tail,rank % stride) : word;
      }
      rank -= words.length*stride;
    }
    throw Error("Phrase rank outside the dictionary pool.");
  }
  const support = components.reduce((sum,c) => sum+c.node.count,0);
  const complete = support <= sampleLimit + denied.size;
  const rows = new Map();
  function add(c,rank,weight) {
    const text = unrank(c.node,rank);
    if (denied.has(text)) return;
    if (!rows.has(text)) rows.set(text,{text,used:c.used,w:0});
    rows.get(text).w += weight;
  }
  if (complete) {
    for (const c of components) for (let i=0;i<c.node.count;i++) add(c,i,c.weight);
  } else {
    const total = components.reduce((sum,c) => sum+c.node.count*c.weight,0);
    for (let i=0;i<sampleLimit;i++) {
      let t = Math.random()*total;
      const c = components.find(c => (t -= c.node.count*c.weight) < 0) ?? components.at(-1);
      add(c,Math.floor(Math.random()*c.node.count),1);
    }
  }
  if (round.trackInsights && (spaces || size < 2*minLength+1 || wordCounts.length === 1)) {
    const masses = new Map();
    for (const c of components) {
      let layer = new Map([[c.node,c.weight]]);
      while (layer.size) {
        const next = new Map();
        for (const [node,weight] of layer) {
          if (!masses.has(node.start)) masses.set(node.start,new Map());
          const slot = masses.get(node.start);
          for (const {words,stride,tail} of node.edges) {
            for (const w of words) slot.set(w,(slot.get(w) ?? 0)+weight*stride);
            if (tail) next.set(tail,(next.get(tail) ?? 0)+weight*words.length);
          }
        }
        layer = next;
      }
      for (const phrase of denied) {
        let node = c.node, offset = 0;
        const path = [];
        for (const word of phrase.split(" ")) {
          const edge = node?.edges.find(e => e.words.includes(word));
          if (!edge) break;
          path.push([offset,word]); offset += word.length+1; node=edge.tail;
        }
        if (node || offset !== phrase.length+1) continue;
        for (const [start,word] of path) {
          const slot=masses.get(start);
          slot.set(word,slot.get(word)-c.weight);
        }
      }
    }
    round.slotSummary = [...masses.entries()].sort((a,b) => a[0]-b[0]).map(([start,weights]) => {
      const entries = [...weights].filter(([,w]) => w>0).sort((a,b) => b[1]-a[1]);
      const total = entries.reduce((s,[,w]) => s+w,0);
      const length = entries[0]?.[0].length ?? 0;
      return {start,pattern:board.slice(start,start+length).map(c => c ?? "_").join(""),
        count:entries.length,examples:entries.slice(0,12).map(([w]) => w),
        entropy:entries.reduce((h,[,w]) => h-w/total*Math.log2(w/total),0)};
    });
  }
  const items = [...rows.values()];
  const mass = items.reduce((sum,r) => sum+r.w,0);
  for (const row of items) row.w /= mass;
  return {rows:items, complete, board:board.map(c => c ?? "_").join(""),
    refused:round.refusalCount, rules};
}
