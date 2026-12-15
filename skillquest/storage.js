/**
 * SkillQuest — LocalStorage Persistence Layer
 * Handles heroes (heroesTaught, questStreak, skillsLearned, structured skills),
 * unified quests (duo / party / guild), progress-only XP rewards, badges, and incoming invites.
 */

import {
  SEED_HEROES,
  SEED_QUESTS,
  SKILL_CATEGORIES,
  getLevelInfo,
  inferSkillCategory,
  makeSkill,
  normalizeSkillCategory,
} from "./data.js";

const KEYS = {
  HEROES: "skillquest_heroes_v1",
  QUESTS: "skillquest_quests_v1",
  CURRENT_HERO_ID: "skillquest_current_hero_id_v1",
  SESSION_MIGRATION: "skillquest_no_default_session_v2",
};

const SEED_HERO_BY_ID = new Map(SEED_HEROES.map((h) => [h.id, h]));

const BADGE_MIGRATION = {
  "First Swap": "First Quest",
  "Loop Pioneer": "Party Player",
  "Guild Mentor": "Mentor",
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizeSkillList(list, fallbackText, seedSkills, idPrefix, heroId, defaultLevel) {
  if (!Array.isArray(list) || list.length === 0) {
    if (Array.isArray(seedSkills) && seedSkills.length > 0 && (!fallbackText || seedSkills[0].name === fallbackText)) {
      return clone(seedSkills);
    }
    return fallbackText
      ? [makeSkill(`${idPrefix}-${heroId}-1`, fallbackText, inferSkillCategory(fallbackText), defaultLevel)]
      : [];
  }

  return list.map((sk, idx) => {
    const name = String(sk?.name ?? fallbackText ?? "Skill").trim();
    const rawCat = String(sk?.category ?? "").trim();
    const isLegacyPlaceholder = sk?.id === `${idPrefix}-${heroId}-1`;
    const matchedSeed = (seedSkills || []).find(
      (s) => s.name.trim().toLowerCase() === name.toLowerCase()
    );

    let resolvedCategory = normalizeSkillCategory(rawCat, "");
    if (!resolvedCategory || (resolvedCategory === "Other" && isLegacyPlaceholder)) {
      resolvedCategory = matchedSeed
        ? matchedSeed.category
        : inferSkillCategory(name, "Other");
    } else if (
      resolvedCategory === "Other" &&
      matchedSeed &&
      matchedSeed.category !== "Other"
    ) {
      resolvedCategory = matchedSeed.category;
    }

    return makeSkill(
      sk?.id || `${idPrefix}-${heroId}-${idx + 1}`,
      name,
      SKILL_CATEGORIES.includes(resolvedCategory) ? resolvedCategory : "Other",
      sk?.level || defaultLevel
    );
  });
}

export function normalizeHeroRecord(hero) {
  const normalized = { ...hero };
  const seedHero = SEED_HERO_BY_ID.get(normalized.id);

  normalized.offeredSkills = normalizeSkillList(
    normalized.offeredSkills,
    normalized.offers,
    seedHero?.offeredSkills,
    "sk",
    normalized.id,
    "Adept"
  );

  normalized.wantedSkills = normalizeSkillList(
    normalized.wantedSkills,
    normalized.wants,
    seedHero?.wantedSkills,
    "wk",
    normalized.id,
    "Novice"
  );

  normalized.xp = Number.isFinite(Number(normalized.xp)) ? Math.max(0, Number(normalized.xp)) : 0;

  normalized.offers =
    normalized.offeredSkills[0]?.name || String(normalized.offers || "").trim();
  normalized.wants =
    normalized.wantedSkills[0]?.name || String(normalized.wants || "").trim();

  if (!Array.isArray(normalized.badges)) {
    normalized.badges =
      seedHero && Array.isArray(seedHero.badges) ? clone(seedHero.badges) : [];
  } else {
    normalized.badges = Array.from(
      new Set(normalized.badges.map((b) => BADGE_MIGRATION[b] || b))
    );
  }

  if (typeof normalized.heroesTaught !== "number") {
    normalized.heroesTaught = normalized.id === "hero-7" ? 3 : 0;
  }

  if (typeof normalized.questStreak !== "number") {
    normalized.questStreak = normalized.id === "hero-7" ? 2 : 0;
  }

  if (!Array.isArray(normalized.learnedSkillsHistory)) {
    normalized.learnedSkillsHistory = [];
  }

  return normalized;
}

/**
 * Recompute quest status from participant acceptances / rejections:
 * - "completed" stays "completed"
 * - Any participant with status === "rejected" -> "declined"
 * - All participants have status === "accepted" (and for guild classes, at least 1 learner) -> "active"
 * - Otherwise -> "pending"
 */
export function computeQuestStatus(quest) {
  if (quest.status === "completed") return "completed";
  const parts = Array.isArray(quest.participants) ? quest.participants : [];
  if (parts.some((p) => p.status === "rejected")) return "declined";

  if (quest.mode === "guild") {
    const learners = parts.filter((p) => p.role === "learner");
    if (learners.length === 0) return "pending";
    return parts.every((p) => p.status === "accepted") ? "active" : "pending";
  }

  if (parts.length > 0 && parts.every((p) => p.status === "accepted")) {
    return "active";
  }
  return "pending";
}

/**
 * Normalize legacy or partial quest objects into the unified exchange schema.
 */
export function normalizeQuestRecord(quest) {
  const q = { ...quest };

  if (!q.mode) {
    if (q.type === "loop") q.mode = "party";
    else if (q.type === "group") q.mode = "guild";
    else q.mode = "duo";
  }

  if (!Array.isArray(q.participants)) {
    q.participants = [];
  } else if (q.participants.length > 0 && typeof q.participants[0] === "string") {
    const legacyStatus =
      q.status === "completed" || q.status === "active" ? "accepted" : "pending";
    q.participants = q.participants.map((heroId, idx) => ({
      heroId,
      role: q.mode === "guild" ? (idx === 0 ? "teacher" : "learner") : "both",
      skillTaught: "",
      skillLearned: "",
      status: idx === 0 ? "accepted" : legacyStatus,
    }));
  }

  if (!Array.isArray(q.messages)) {
    q.messages = [];
  }

  if (q.mode === "guild" && !q.guildClass) {
    const teacher = q.participants.find((p) => p.role === "teacher") || q.participants[0];
    q.guildClass = {
      teacherId: teacher ? teacher.heroId : "",
      skillTaught: teacher ? teacher.skillTaught || q.title : q.title,
      maxLearners: 5,
      returnWantSkill: false,
      wantedSkill: "",
      returnMentorBadge: true,
    };
  }

  q.status = computeQuestStatus(q);
  return q;
}

export function clearStaleFilterStorage() {
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && /^skillquest_.*(filter|category|guild_sort|guild_search|guild_ui)/i.test(k)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore storage errors
  }
}

export function initStorage() {
  clearStaleFilterStorage();

  if (!localStorage.getItem(KEYS.HEROES)) {
    localStorage.setItem(KEYS.HEROES, JSON.stringify(SEED_HEROES.map(normalizeHeroRecord)));
  } else {
    const migrated = getHeroes().map(normalizeHeroRecord);
    localStorage.setItem(KEYS.HEROES, JSON.stringify(migrated));
  }

  if (!localStorage.getItem(KEYS.QUESTS)) {
    localStorage.setItem(KEYS.QUESTS, JSON.stringify(SEED_QUESTS.map(normalizeQuestRecord)));
  } else {
    const migratedQuests = getQuests().map(normalizeQuestRecord);
    localStorage.setItem(KEYS.QUESTS, JSON.stringify(migratedQuests));
  }

  if (!localStorage.getItem(KEYS.SESSION_MIGRATION)) {
    localStorage.removeItem(KEYS.CURRENT_HERO_ID);
    localStorage.setItem(KEYS.SESSION_MIGRATION, "1");
  }
}

export function resetDemoWorld() {
  localStorage.setItem(KEYS.HEROES, JSON.stringify(SEED_HEROES.map(normalizeHeroRecord)));
  localStorage.setItem(KEYS.QUESTS, JSON.stringify(SEED_QUESTS.map(normalizeQuestRecord)));
  localStorage.removeItem(KEYS.CURRENT_HERO_ID);
  localStorage.setItem(KEYS.SESSION_MIGRATION, "1");
}

export function getHeroes() {
  try {
    const raw = localStorage.getItem(KEYS.HEROES);
    const list = raw ? JSON.parse(raw) : clone(SEED_HEROES);
    return list.map(normalizeHeroRecord);
  } catch {
    return clone(SEED_HEROES).map(normalizeHeroRecord);
  }
}

export function saveHeroes(heroes) {
  localStorage.setItem(KEYS.HEROES, JSON.stringify(heroes.map(normalizeHeroRecord)));
}

export function getCurrentHeroId() {
  return localStorage.getItem(KEYS.CURRENT_HERO_ID) || "";
}

export function setCurrentHeroId(heroId) {
  if (heroId) {
    localStorage.setItem(KEYS.CURRENT_HERO_ID, heroId);
  } else {
    localStorage.removeItem(KEYS.CURRENT_HERO_ID);
  }
}

export function getCurrentHero() {
  const heroes = getHeroes();
  const id = getCurrentHeroId();
  return heroes.find((h) => h.id === id) || null;
}

export function createHero(heroInput) {
  const heroes = getHeroes();
  const id = `hero-${Date.now()}`;
  const offerName = String(heroInput.offers || "").trim();
  const wantName = String(heroInput.wants || "").trim();

  const offeredSkills =
    Array.isArray(heroInput.offeredSkills) && heroInput.offeredSkills.length > 0
      ? heroInput.offeredSkills
      : offerName
        ? [
            makeSkill(
              `sk-${id}-1`,
              offerName,
              heroInput.offerCategory || "Other",
              heroInput.offerLevel || "Adept"
            ),
          ]
        : [];

  const wantedSkills =
    Array.isArray(heroInput.wantedSkills) && heroInput.wantedSkills.length > 0
      ? heroInput.wantedSkills
      : wantName
        ? [
            makeSkill(
              `wk-${id}-1`,
              wantName,
              heroInput.wantCategory || "Other",
              heroInput.wantLevel || "Novice"
            ),
          ]
        : [];

  const newHero = normalizeHeroRecord({
    id,
    name: heroInput.name.trim(),
    email: heroInput.email.trim().toLowerCase(),
    university: heroInput.university ? heroInput.university.trim() : "Campus Guild",
    department: heroInput.department.trim(),
    semester: Number(heroInput.semester) || 1,
    heroClass: heroInput.heroClass,
    avatar: heroInput.avatar,
    xp: 0,
    offers: offeredSkills[0]?.name || offerName,
    wants: wantedSkills[0]?.name || wantName,
    offeredSkills,
    wantedSkills,
    bio: heroInput.bio.trim(),
    badges: [],
    heroesTaught: 0,
    questStreak: 0,
    learnedSkillsHistory: [],
    createdAt: new Date().toISOString(),
  });

  heroes.unshift(newHero);
  saveHeroes(heroes);
  setCurrentHeroId(newHero.id);
  return newHero;
}

export function updateHero(heroId, patch) {
  const heroes = getHeroes();
  const idx = heroes.findIndex((h) => h.id === heroId);
  if (idx === -1) return null;

  const merged = normalizeHeroRecord({ ...heroes[idx], ...patch });

  const badges = new Set(merged.badges || []);
  if ((merged.offeredSkills || []).length >= 3) badges.add("Skill Polymath");
  if ((merged.offeredSkills || []).some((s) => s.category === "Design" && (s.level === "Adept" || s.level === "Master"))) {
    badges.add("Pixel Artisan");
  }
  if ((merged.offeredSkills || []).some((s) => s.category === "Programming" && (s.level === "Adept" || s.level === "Master"))) {
    badges.add("Code Mentor");
  }
  merged.badges = Array.from(badges);

  heroes[idx] = merged;
  saveHeroes(heroes);
  return heroes[idx];
}

/**
 * Award progress-only XP to a single hero (sending invite, accepting, etc.).
 * Returns level comparison metadata for animated XP bars and LEVEL UP popups.
 */
export function awardHeroXp(heroId, amount) {
  const xpDelta = Math.max(0, Number(amount) || 0);
  if (!heroId || xpDelta <= 0) return null;

  const heroes = getHeroes();
  const idx = heroes.findIndex((h) => h.id === heroId);
  if (idx === -1) return null;

  const hero = heroes[idx];
  const before = getLevelInfo(hero.xp);
  hero.xp = (Number(hero.xp) || 0) + xpDelta;
  const after = getLevelInfo(hero.xp);

  const badges = new Set(hero.badges || []);
  if (hero.xp >= 500) badges.add("Quest Veteran");
  if (hero.xp >= 1000) badges.add("Grand Scholar");
  hero.badges = Array.from(badges);

  heroes[idx] = hero;
  saveHeroes(heroes);

  return {
    hero,
    xpAdded: xpDelta,
    levelBefore: before.level,
    levelAfter: after.level,
    rankTitle: after.rankTitle,
    leveledUp: after.level > before.level,
  };
}

/**
 * Award completion XP, guild teaching bonus XP, heroesTaught, learnedSkillsHistory,
 * questStreak, and badges (First Quest, Party Player, Guild Master, Mentor, Speed Learner, Streak).
 * Returns reward breakdown keyed for the currently active hero.
 */
export function awardQuestRewards(quest) {
  const heroes = getHeroes();
  const currentId = getCurrentHeroId();
  const acceptedParticipants = (quest.participants || []).filter((p) => p.status === "accepted");
  const participantMap = new Map(acceptedParticipants.map((p) => [p.heroId, p]));

  const baseXp = Number(quest.xpReward) || 120;
  const learnerCount = acceptedParticipants.filter((p) => p.role === "learner").length;
  let currentSummary = {
    xpAdded: baseXp,
    leveledUp: false,
    levelBefore: 1,
    levelAfter: 1,
    rankTitle: "Novice",
    newBadges: [],
    heroesTaughtDelta: 0,
  };

  for (const hero of heroes) {
    const part = participantMap.get(hero.id);
    if (!part) continue;

    const beforeInfo = getLevelInfo(hero.xp);
    const prevBadges = new Set(hero.badges || []);
    const nextBadges = new Set(prevBadges);

    let totalXpDelta = baseXp;
    let taughtDelta = 0;

    // Guild Class teaching bonus & Mentor/Guild Master tracking
    if (quest.mode === "guild" && quest.guildClass && quest.guildClass.teacherId === hero.id) {
      const guildBonus = Math.max(40, learnerCount * 40);
      totalXpDelta += guildBonus;
      taughtDelta = Math.max(1, learnerCount);
      hero.heroesTaught = (hero.heroesTaught || 0) + taughtDelta;
      nextBadges.add("Guild Master");
      if (hero.heroesTaught >= 3) {
        nextBadges.add("Mentor");
      }
    }

    // Track distinct skills learned
    const learnedSkill = (part.skillLearned || "").trim();
    if (learnedSkill && learnedSkill !== "Mentor Badge") {
      const learnedSet = new Set(hero.learnedSkillsHistory || []);
      learnedSet.add(learnedSkill.toLowerCase());
      hero.learnedSkillsHistory = Array.from(learnedSet);
    }

    // Track streak & XP
    hero.questStreak = (hero.questStreak || 0) + 1;
    hero.xp = (Number(hero.xp) || 0) + totalXpDelta;
    const afterInfo = getLevelInfo(hero.xp);

    // Core quest badges
    nextBadges.add("First Quest");
    if (quest.mode === "party") nextBadges.add("Party Player");
    if ((hero.learnedSkillsHistory || []).length >= 2) nextBadges.add("Speed Learner");
    if (hero.questStreak >= 2) nextBadges.add("Streak");
    if (hero.xp >= 500) nextBadges.add("Quest Veteran");
    if (hero.xp >= 1000) nextBadges.add("Grand Scholar");

    hero.badges = Array.from(nextBadges);

    if (hero.id === currentId) {
      const newlyUnlocked = Array.from(nextBadges).filter((b) => !prevBadges.has(b));
      currentSummary = {
        hero,
        xpAdded: totalXpDelta,
        leveledUp: afterInfo.level > beforeInfo.level,
        levelBefore: beforeInfo.level,
        levelAfter: afterInfo.level,
        rankTitle: afterInfo.rankTitle,
        newBadges: newlyUnlocked,
        heroesTaughtDelta: taughtDelta,
      };
    }
  }

  saveHeroes(heroes);
  return currentSummary;
}

export function getQuests() {
  try {
    const raw = localStorage.getItem(KEYS.QUESTS);
    const list = raw ? JSON.parse(raw) : clone(SEED_QUESTS);
    return list.map(normalizeQuestRecord);
  } catch {
    return clone(SEED_QUESTS).map(normalizeQuestRecord);
  }
}

export function saveQuests(quests) {
  localStorage.setItem(KEYS.QUESTS, JSON.stringify(quests.map(normalizeQuestRecord)));
}

export function addQuest(questInput) {
  const quests = getQuests();
  const newQuest = normalizeQuestRecord({
    id: `quest-${Date.now()}`,
    mode: questInput.mode || "duo",
    title: questInput.title,
    status: "pending",
    participants: questInput.participants || [],
    guildClass: questInput.guildClass || undefined,
    xpReward: Number(questInput.xpReward) || 120,
    sessionsLogged: 0,
    notes: questInput.notes || "",
    messages: Array.isArray(questInput.messages) ? questInput.messages : [],
    createdAt: new Date().toISOString(),
  });
  quests.unshift(newQuest);
  saveQuests(quests);
  return newQuest;
}

export function updateQuest(questId, patch) {
  const quests = getQuests();
  const idx = quests.findIndex((q) => q.id === questId);
  if (idx === -1) return null;

  const updated = normalizeQuestRecord({ ...quests[idx], ...patch });
  quests[idx] = updated;
  saveQuests(quests);
  return updated;
}

export function addQuestMessage(questId, senderHero, text) {
  const quests = getQuests();
  const idx = quests.findIndex((q) => q.id === questId);
  if (idx === -1) return null;

  const msg = {
    id: `msg-${Date.now()}`,
    senderId: senderHero ? senderHero.id : "guest",
    senderName: senderHero ? senderHero.name : "Guild Hero",
    text: text.trim(),
    createdAt: new Date().toISOString(),
  };

  quests[idx].messages = [...(quests[idx].messages || []), msg];
  saveQuests(quests);
  return quests[idx];
}

/**
 * Return pending quests where the given hero has an incoming invite (status === "pending").
 */
export function getIncomingInvites(heroId) {
  if (!heroId) return [];
  return getQuests().filter(
    (q) =>
      q.status === "pending" &&
      (q.participants || []).some((p) => p.heroId === heroId && p.status === "pending")
  );
}
