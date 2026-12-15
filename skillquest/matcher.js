/**
 * SkillQuest — Quest Finder Matchmaking Engine
 * Supports both primary offers/wants and multi-skill offeredSkills/wantedSkills arrays!
 */

export function normalizeSkill(skill) {
  return String(skill || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export function skillsMatch(skillA, skillB) {
  const a = normalizeSkill(skillA);
  const b = normalizeSkill(skillB);
  if (!a || !b) return false;
  return a === b;
}

export function getHeroOfferNames(hero) {
  if (Array.isArray(hero.offeredSkills) && hero.offeredSkills.length > 0) {
    return hero.offeredSkills.map((s) => s.name);
  }
  return hero.offers ? [hero.offers] : [];
}

export function getHeroWantNames(hero) {
  if (Array.isArray(hero.wantedSkills) && hero.wantedSkills.length > 0) {
    return hero.wantedSkills.map((s) => s.name);
  }
  return hero.wants ? [hero.wants] : [];
}

function findMatchingPairSkill(offerList, wantList) {
  for (const offer of offerList) {
    for (const want of wantList) {
      if (skillsMatch(offer, want)) return offer;
    }
  }
  return null;
}

/**
 * Find all direct 1-on-1 mutual swaps across the guild.
 */
export function findDirectMatches(heroes, focusHeroId = "all") {
  const matches = [];

  for (let i = 0; i < heroes.length; i++) {
    for (let j = i + 1; j < heroes.length; j++) {
      const heroA = heroes[i];
      const heroB = heroes[j];

      const aTeachesB = findMatchingPairSkill(
        getHeroOfferNames(heroA),
        getHeroWantNames(heroB)
      );
      const bTeachesA = findMatchingPairSkill(
        getHeroOfferNames(heroB),
        getHeroWantNames(heroA)
      );

      if (aTeachesB && bTeachesA) {
        if (
          focusHeroId !== "all" &&
          heroA.id !== focusHeroId &&
          heroB.id !== focusHeroId
        ) {
          continue;
        }
        matches.push({
          id: `direct-${heroA.id}-${heroB.id}`,
          heroA,
          heroB,
          skillAtoB: aTeachesB,
          skillBtoA: bTeachesA,
          involvesFocus:
            focusHeroId !== "all" &&
            (heroA.id === focusHeroId || heroB.id === focusHeroId),
        });
      }
    }
  }

  return matches;
}

/**
 * Find unique 3-person circular skill loops: X -> Y -> Z -> X
 */
export function findThreePersonLoops(heroes, focusHeroId = "all") {
  const loops = [];
  const seenTriads = new Set();

  for (const x of heroes) {
    const xOffers = getHeroOfferNames(x);
    const xWants = getHeroWantNames(x);

    for (const y of heroes) {
      if (y.id === x.id) continue;
      const xySkill = findMatchingPairSkill(xOffers, getHeroWantNames(y));
      if (!xySkill) continue;

      const yOffers = getHeroOfferNames(y);

      for (const z of heroes) {
        if (z.id === x.id || z.id === y.id) continue;
        const yzSkill = findMatchingPairSkill(yOffers, getHeroWantNames(z));
        if (!yzSkill) continue;

        const zxSkill = findMatchingPairSkill(getHeroOfferNames(z), xWants);
        if (!zxSkill) continue;

        if (skillsMatch(xySkill, yzSkill) && skillsMatch(yzSkill, zxSkill)) {
          continue;
        }

        const canonicalKey = [x.id, y.id, z.id].sort().join("|");
        if (seenTriads.has(canonicalKey)) continue;
        seenTriads.add(canonicalKey);

        if (
          focusHeroId !== "all" &&
          x.id !== focusHeroId &&
          y.id !== focusHeroId &&
          z.id !== focusHeroId
        ) {
          continue;
        }

        loops.push({
          id: `loop-${canonicalKey}`,
          heroes: [x, y, z],
          skills: [xySkill, yzSkill, zxSkill],
        });
      }
    }
  }

  return loops;
}

/**
 * Find popular skills wanted by 3+ other heroes that have at least 1 mentor offering them.
 */
export function findGroupClasses(heroes, focusHeroId = "all") {
  const skillBuckets = new Map();

  for (const hero of heroes) {
    const wantedSet = new Set();
    for (const wantName of getHeroWantNames(hero)) {
      const wantedKey = normalizeSkill(wantName);
      if (!wantedKey || wantedSet.has(wantedKey)) continue;
      wantedSet.add(wantedKey);

      if (!skillBuckets.has(wantedKey)) {
        skillBuckets.set(wantedKey, {
          skillKey: wantedKey,
          displayName: wantName.trim(),
          learners: [],
          mentors: [],
        });
      }
      skillBuckets.get(wantedKey).learners.push(hero);
    }
  }

  for (const hero of heroes) {
    const offeredSet = new Set();
    for (const offerName of getHeroOfferNames(hero)) {
      const offerKey = normalizeSkill(offerName);
      if (!offerKey || offeredSet.has(offerKey)) continue;
      offeredSet.add(offerKey);

      if (skillBuckets.has(offerKey)) {
        skillBuckets.get(offerKey).mentors.push(hero);
      }
    }
  }

  const classes = [];
  for (const bucket of skillBuckets.values()) {
    const uniqueLearners = bucket.learners.filter(
      (learner) => !bucket.mentors.some((m) => m.id === learner.id)
    );
    if (uniqueLearners.length >= 3 && bucket.mentors.length >= 1) {
      if (focusHeroId !== "all") {
        const isParticipant =
          uniqueLearners.some((l) => l.id === focusHeroId) ||
          bucket.mentors.some((m) => m.id === focusHeroId);
        if (!isParticipant) continue;
      }
      classes.push({
        skillKey: bucket.skillKey,
        skillName: bucket.displayName,
        mentors: bucket.mentors,
        learners: uniqueLearners,
      });
    }
  }

  return classes.sort((a, b) => b.learners.length - a.learners.length);
}
