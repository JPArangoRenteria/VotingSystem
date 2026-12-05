/* Voting engine: ranked ballots use candidate indexes (A=0, B=1, ...). */
(function (global) {
  "use strict";
  function hashSeed(text) {
    let hash = 2166136261 >>> 0;
    for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
    return hash >>> 0;
  }
  function createRandom(seed) {
    if (seed === undefined || seed === null || String(seed).trim() === "") return Math.random;
    let state = hashSeed(String(seed));
    return function () {
      let value = state += 0x6D2B79F5;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(items, random) {
    const result = items.slice();
    for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]; }
    return result;
  }
  function generateBallots(voters, candidates, model, random) {
    if (!Number.isInteger(voters) || voters < 1) throw new Error("Enter at least one voter.");
    if (!Number.isInteger(candidates) || candidates < 2 || candidates > 26) throw new Error("Choose between 2 and 26 candidates.");
    if (model === "single-peaked") {
      const positions = Array.from({ length: candidates }, () => random());
      return Array.from({ length: voters }, () => {
        const voter = random();
        return positions.map((position, index) => ({ index, distance: Math.abs(position - voter) }))
          .sort((a, b) => a.distance - b.distance || a.index - b.index).map(item => item.index);
      });
    }
    return Array.from({ length: voters }, () => shuffle(Array.from({ length: candidates }, (_, i) => i), random));
  }
  function argMax(scores) {
    let best = -Infinity, winner = null;
    scores.forEach((score, index) => { if (score > best) { best = score; winner = index; } });
    return winner;
  }
  function plurality(ballots) {
    if (!ballots.length) return null;
    const scores = Array(ballots[0].length).fill(0);
    ballots.forEach(ballot => scores[ballot[0]]++);
    return argMax(scores);
  }
  function irv(ballots) {
    if (!ballots.length) return null;
    let remaining = Array.from({ length: ballots[0].length }, (_, i) => i);
    while (remaining.length > 1) {
      const counts = Array(ballots[0].length).fill(0);
      ballots.forEach(ballot => { const choice = ballot.find(candidate => remaining.includes(candidate)); if (choice !== undefined) counts[choice]++; });
      const high = Math.max(...remaining.map(candidate => counts[candidate]));
      const leaders = remaining.filter(candidate => counts[candidate] === high);
      if (high > ballots.length / 2 || leaders.length === remaining.length) return leaders[0];
      const low = Math.min(...remaining.map(candidate => counts[candidate]));
      const losers = remaining.filter(candidate => counts[candidate] === low);
      remaining = remaining.filter(candidate => !losers.includes(candidate));
    }
    return remaining[0] ?? null;
  }
  function borda(ballots) {
    if (!ballots.length) return null;
    const scores = Array(ballots[0].length).fill(0);
    ballots.forEach(ballot => ballot.forEach((candidate, rank) => scores[candidate] += ballot.length - rank - 1));
    return argMax(scores);
  }
  function approval(ballots, threshold) {
    if (!ballots.length) return null;
    const scores = Array(ballots[0].length).fill(0);
    ballots.forEach(ballot => ballot.slice(0, threshold).forEach(candidate => scores[candidate]++));
    return argMax(scores);
  }
  function score(ballots) {
    if (!ballots.length) return null;
    const scores = Array(ballots[0].length).fill(0);
    ballots.forEach(ballot => ballot.forEach((candidate, rank) => scores[candidate] += ballot.length - rank));
    return argMax(scores);
  }
  function condorcet(ballots) {
    if (!ballots.length) return null;
    const candidates = ballots[0].length;
    for (let candidate = 0; candidate < candidates; candidate++) {
      let winner = true;
      for (let opponent = 0; opponent < candidates; opponent++) {
        if (opponent === candidate) continue;
        let votes = 0;
        ballots.forEach(ballot => { if (ballot.indexOf(candidate) < ballot.indexOf(opponent)) votes++; });
        if (votes <= ballots.length / 2) { winner = false; break; }
      }
      if (winner) return candidate;
    }
    return null;
  }
  global.VotingEngine = { createRandom, generateBallots, methods: { Plurality: plurality, IRV: irv, Borda: borda, Approval: approval, Score: score, Condorcet: condorcet } };
})(window);
