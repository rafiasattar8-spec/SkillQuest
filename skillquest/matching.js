/**
 * SkillQuest — Quest Finder & Matchmaking Engine (matching.js)
 * Implements:
 *  1) Duo Quests: Direct 1v1 matches (I offer what they want AND they offer what I want) with a score out of 100
 *  2) Party Quests: 3-hero circular loops A -> B -> C -> A rendered as an SVG + node ring diagram
 *  3) Guild Classes: Skills I offer that 2+ heroes want, suggesting "Open a Guild Class"
 *  4) Recommended Quests strip on Home page for the active logged-in hero
 */

import { getLevelInfo } from "./data.js";
import { addQuest, getCurrentHero, getHeroes } from "./storage.js";
import { getHeroOfferNames, getHeroWantNames, normalizeSkill, skillsMatch } from "./matcher.js";
import { playQuestLaunch3D } from "./three-world.js";
import { playUiSound } from "./sound.js";

const LEVEL_RANK = { Novice: 1, Adept: 2, Master: 3 };

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getSkillLevelRank(hero, skillName, kind = "offered") {
  const list = kind === "offered" ? hero.offeredSkills || [] : hero.wantedSkills || [];
  const found = list.find((s) => skillsMatch(s.name, skillName));
  return found ? LEVEL_RANK[found.level] || 2 : 2;
}

function findMatchingSkillName(offerNames, wantNames) {
  for (const offer of offerNames) {
    for (const want of wantNames) {
      if (skillsMatch(offer, want)) return offer;
    }
  }
  return null;
}

/**
 * Compute Duo Quest compatibility score out of 100.
 */
function computeDuoScore(heroA, heroB, skillAtoB, skillBtoA) {
  let score = 74; // Base score for verified mutual 1v1 swap

  // Mastery fit: higher teacher mastery relative to learner target adds bonus
  const aTeachRank = getSkillLevelRank(heroA, skillAtoB, "offered");
  const bWantRank = getSkillLevelRank(heroB, skillAtoB, "wanted");
  const bTeachRank = getSkillLevelRank(heroB, skillBtoA, "offered");
  const aWantRank = getSkillLevelRank(heroA, skillBtoA, "wanted");

  if (aTeachRank >= bWantRank) score += 7;
  if (bTeachRank >= aWantRank) score += 7;

  // Same university or close semester bonus
  if (
    heroA.university &&
    heroB.university &&
    heroA.university.toLowerCase() === heroB.university.toLowerCase()
  ) {
    score += 6;
  } else {
    score += 2;
  }

  const semGap = Math.abs((Number(heroA.semester) || 4) - (Number(heroB.semester) || 4));
  if (semGap <= 2) score += 4;

  // Multi-skill overlap bonus
  const aOffers = getHeroOfferNames(heroA);
  const bWants = getHeroWantNames(heroB);
  const overlapCount = aOffers.filter((o) => bWants.some((w) => skillsMatch(o, w))).length;
  if (overlapCount > 1) score += 2;

  return Math.min(99, Math.max(75, Math.round(score)));
}

/**
 * 1) Duo Quests: Direct 1v1 matches where `me` offers what `they` want AND `they` offer what `me` want.
 */
export function findDuoQuests(heroes, myHero) {
  if (!myHero) return [];

  const myOffers = getHeroOfferNames(myHero);
  const myWants = getHeroWantNames(myHero);
  const results = [];

  for (const other of heroes) {
    if (other.id === myHero.id) continue;

    const iTeachThem = findMatchingSkillName(myOffers, getHeroWantNames(other));
    const theyTeachMe = findMatchingSkillName(getHeroOfferNames(other), myWants);

    if (iTeachThem && theyTeachMe) {
      const score = computeDuoScore(myHero, other, iTeachThem, theyTeachMe);
      results.push({
        id: `duo-${myHero.id}-${other.id}`,
        heroA: myHero,
        heroB: other,
        iTeachThem,
        theyTeachMe,
        score,
      });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}

/**
 * 2) Party Quests: 3-hero circular loops A -> B -> C -> A
 * Prioritizes loops that include `myHero` (with `myHero` placed at position A),
 * and also includes other campus-wide loops if `myHero` isn't in one yet.
 */
export function findPartyQuests(heroes, myHero) {
  const allLoops = [];
  const seen = new Set();

  for (const a of heroes) {
    const aOffers = getHeroOfferNames(a);
    const aWants = getHeroWantNames(a);

    for (const b of heroes) {
      if (b.id === a.id) continue;
      const skillAB = findMatchingSkillName(aOffers, getHeroWantNames(b));
      if (!skillAB) continue;

      const bOffers = getHeroOfferNames(b);

      for (const c of heroes) {
        if (c.id === a.id || c.id === b.id) continue;
        const skillBC = findMatchingSkillName(bOffers, getHeroWantNames(c));
        if (!skillBC) continue;

        const skillCA = findMatchingSkillName(getHeroOfferNames(c), aWants);
        if (!skillCA) continue;

        if (skillsMatch(skillAB, skillBC) && skillsMatch(skillBC, skillCA)) continue;

        const key = [a.id, b.id, c.id].sort().join("|");
        if (seen.has(key)) continue;
        seen.add(key);

        let orderedHeroes = [a, b, c];
        let orderedSkills = [skillAB, skillBC, skillCA];
        let involvesMe = false;

        if (myHero) {
          if (b.id === myHero.id) {
            orderedHeroes = [b, c, a];
            orderedSkills = [skillBC, skillCA, skillAB];
            involvesMe = true;
          } else if (c.id === myHero.id) {
            orderedHeroes = [c, a, b];
            orderedSkills = [skillCA, skillAB, skillBC];
            involvesMe = true;
          } else if (a.id === myHero.id) {
            involvesMe = true;
          }
        }

        const avgXp =
          orderedHeroes.reduce((acc, h) => acc + (h.xp || 0), 0) / 3;
        const score = (involvesMe ? 100 : 0) + Math.min(95, Math.round(78 + avgXp * 0.015));

        allLoops.push({
          id: `party-${key}`,
          heroes: orderedHeroes,
          skills: orderedSkills,
          involvesMe,
          score,
        });
      }
    }
  }

  return allLoops.sort((a, b) => b.score - a.score);
}

/**
 * 3) Guild Classes: Skills `myHero` offers that 2+ other heroes want, suggesting "Open a Guild Class".
 */
export function findMyGuildClasses(heroes, myHero) {
  if (!myHero) return [];

  const myOffers = getHeroOfferNames(myHero);
  const results = [];
  const seenSkills = new Set();

  for (const offerName of myOffers) {
    const key = normalizeSkill(offerName);
    if (!key || seenSkills.has(key)) continue;
    seenSkills.add(key);

    const interestedLearners = heroes.filter(
      (h) =>
        h.id !== myHero.id &&
        getHeroWantNames(h).some((want) => skillsMatch(want, offerName))
    );

    if (interestedLearners.length >= 2) {
      results.push({
        id: `class-${myHero.id}-${key}`,
        mentor: myHero,
        skillName: offerName,
        skillKey: key,
        learners: interestedLearners,
      });
    }
  }

  return results.sort((a, b) => b.learners.length - a.learners.length);
}

/**
 * Render a 3-hero circular ring diagram A -> B -> C -> A with SVG arrows & skill labels.
 */
function renderPartyRingDiagram(loop) {
  const [heroA, heroB, heroC] = loop.heroes;
  const [skillAB, skillBC, skillCA] = loop.skills;
  const markerId = `arrow-${escapeHtml(loop.id).replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return `
    <div class="party-ring-diagram" aria-label="3-Hero Skill Loop Ring Diagram">
      <svg class="party-ring-svg" viewBox="0 0 420 270" aria-hidden="true">
        <defs>
          <marker id="${markerId}" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
            <path d="M0,1 L7,4 L0,7 Z" fill="#fbbf24"></path>
          </marker>
        </defs>

        <!-- Subtle outer ring track -->
        <circle cx="210" cy="142" r="92" fill="none" stroke="rgba(167,139,250,0.18)" stroke-width="1.5" stroke-dasharray="4 5" />

        <!-- A (top) -> B (bottom-right) -->
        <path
          d="M 248 56 Q 326 88 322 174"
          fill="none"
          stroke="#10b981"
          stroke-width="2.5"
          marker-end="url(#${markerId})"
          class="ring-arc-flow"
        />

        <!-- B (bottom-right) -> C (bottom-left) -->
        <path
          d="M 278 214 Q 210 248 142 214"
          fill="none"
          stroke="#fbbf24"
          stroke-width="2.5"
          marker-end="url(#${markerId})"
          class="ring-arc-flow"
        />

        <!-- C (bottom-left) -> A (top) -->
        <path
          d="M 98 174 Q 94 88 172 56"
          fill="none"
          stroke="#a78bfa"
          stroke-width="2.5"
          marker-end="url(#${markerId})"
          class="ring-arc-flow"
        />
      </svg>

      <!-- Node A (Top) -->
      <div class="ring-hero-node pos-a">
        <span class="ring-node-avatar">${escapeHtml(heroA.avatar)}</span>
        <div class="ring-node-name">${escapeHtml(heroA.name.split(" ")[0])}</div>
        <div class="ring-node-role">Hero A</div>
      </div>

      <!-- Node B (Bottom Right) -->
      <div class="ring-hero-node pos-b">
        <span class="ring-node-avatar">${escapeHtml(heroB.avatar)}</span>
        <div class="ring-node-name">${escapeHtml(heroB.name.split(" ")[0])}</div>
        <div class="ring-node-role">Hero B</div>
      </div>

      <!-- Node C (Bottom Left) -->
      <div class="ring-hero-node pos-c">
        <span class="ring-node-avatar">${escapeHtml(heroC.avatar)}</span>
        <div class="ring-node-name">${escapeHtml(heroC.name.split(" ")[0])}</div>
        <div class="ring-node-role">Hero C</div>
      </div>

      <!-- Directional Skill Labels along Arrows -->
      <div class="ring-skill-label label-ab" title="${escapeHtml(heroA.name)} teaches ${escapeHtml(skillAB)} to ${escapeHtml(heroB.name)}">
        ${escapeHtml(skillAB)} &rarr;
      </div>
      <div class="ring-skill-label label-bc" title="${escapeHtml(heroB.name)} teaches ${escapeHtml(skillBC)} to ${escapeHtml(heroC.name)}">
        &larr; ${escapeHtml(skillBC)}
      </div>
      <div class="ring-skill-label label-ca" title="${escapeHtml(heroC.name)} teaches ${escapeHtml(skillCA)} to ${escapeHtml(heroA.name)}">
        &uarr; ${escapeHtml(skillCA)}
      </div>
    </div>
  `;
}

/**
 * Render the 3-tab Quest Finder view.
 */
export function renderQuestFinderPage(finderState) {
  const heroes = getHeroes();
  const currentHero = getCurrentHero();
  const focusSelect = document.getElementById("finder-focus-select");

  // Default focus to logged-in hero if available; stay empty when logged out
  if (!finderState.focusHeroId || !heroes.some((h) => h.id === finderState.focusHeroId)) {
    finderState.focusHeroId = currentHero ? currentHero.id : "";
  }

  if (focusSelect instanceof HTMLSelectElement) {
    focusSelect.innerHTML = [
      `<option value="">-- Choose a Hero (or Log In) --</option>`,
      ...heroes.map((h) => {
        const suffix = currentHero && h.id === currentHero.id ? " (You)" : "";
        const offerSummary = h.offers ? `Offers ${h.offers}` : "No abilities yet";
        return `<option value="${escapeHtml(h.id)}">${escapeHtml(h.name + suffix)} · ${escapeHtml(offerSummary)}</option>`;
      }),
    ].join("");
    focusSelect.value = finderState.focusHeroId;
  }

  const perspectiveHero =
    heroes.find((h) => h.id === finderState.focusHeroId) || null;

  const duoQuests = perspectiveHero ? findDuoQuests(heroes, perspectiveHero) : [];
  const partyQuests = perspectiveHero ? findPartyQuests(heroes, perspectiveHero) : [];
  const guildClasses = perspectiveHero ? findMyGuildClasses(heroes, perspectiveHero) : [];

  const setCount = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
  };
  setCount("count-duo", duoQuests.length);
  setCount("count-party", partyQuests.length);
  setCount("count-classes", guildClasses.length);

  document.querySelectorAll("[data-finder-tab]").forEach((btn) => {
    const active = btn.getAttribute("data-finder-tab") === finderState.tab;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });

  const container = document.getElementById("finder-results");
  if (!container) return;

  if (!perspectiveHero) {
    container.innerHTML = `
      <div class="glass-panel friendly-empty-state">
        <div class="empty-lantern" aria-hidden="true">🧭</div>
        <h3>Create Your Hero or Log In to Discover Quests</h3>
        <p>
          Create your hero and add your skills to find personal Duo, Party, and Guild matches—or pick any seeded campus hero from the Perspective dropdown above to preview their matches.
        </p>
        <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center;">
          <button type="button" class="btn btn-gold btn-sm" data-nav="hero">Create Your Hero / Log In</button>
          <button type="button" class="btn btn-outline btn-sm" data-nav="guild">Browse Guild Board</button>
        </div>
      </div>
    `;
    return;
  }

  // TAB 1: DUO QUESTS
  if (finderState.tab === "duo") {
    if (duoQuests.length === 0) {
      const hasSkills =
        (perspectiveHero.offeredSkills || []).length > 0 &&
        (perspectiveHero.wantedSkills || []).length > 0;
      container.innerHTML = `
        <div class="glass-panel friendly-empty-state">
          <div class="empty-lantern" aria-hidden="true">🧭</div>
          <h3>No Direct 1v1 Duo Quests Yet for ${escapeHtml(perspectiveHero.name)}</h3>
          <p>
            ${
              hasSkills
                ? `No single hero currently offers "${escapeHtml(perspectiveHero.wants)}" while wanting "${escapeHtml(perspectiveHero.offers)}". Check Party Quests for 3-hero loops or Guild Classes!`
                : `Add at least one offered ability and one wanted skill in My Hero to discover direct 1v1 Duo Quests against campus heroes.`
            }
          </p>
          <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center;">
            <button type="button" class="btn btn-gold btn-sm" data-nav="hero">Manage Skills in My Hero</button>
            <button type="button" class="btn btn-emerald btn-sm" data-finder-tab="party">Check Party Quests</button>
          </div>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="match-grid-2">
        ${duoQuests
          .map((q, idx) => {
            const partnerInfo = getLevelInfo(q.heroB.xp);
            const isTopPick = idx === 0;
            return `
              <article class="glass-panel match-card ${isTopPick ? "is-best-quest" : ""}">
                <div class="match-card-head">
                  <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                    <span class="pixel-badge badge-emerald">Duo Quest</span>
                    ${
                      isTopPick
                        ? `<span class="auto-best-badge">Auto-suggested best quest</span>`
                        : ""
                    }
                  </div>
                  <div class="match-score-pill" title="Compatibility Score">
                    <span class="match-score-num">${q.score}</span><span class="match-score-den">/100</span>
                  </div>
                </div>

                <div class="match-pair">
                  <div class="mini-hero-box">
                    <div class="mini-hero-head">
                      <span class="mini-avatar">${escapeHtml(q.heroA.avatar)}</span>
                      <div>
                        <div class="mini-hero-name">${escapeHtml(q.heroA.name)}</div>
                        <div class="mini-hero-sub">${escapeHtml(q.heroA.heroClass)} · You</div>
                      </div>
                    </div>
                    <div class="muted-meta">Teaches: <strong style="color:var(--emerald-bright)">${escapeHtml(q.iTeachThem)}</strong></div>
                  </div>

                  <div class="swap-arrow" aria-hidden="true">&harr;</div>

                  <div class="mini-hero-box">
                    <div class="mini-hero-head">
                      <span class="mini-avatar">${escapeHtml(q.heroB.avatar)}</span>
                      <div>
                        <div class="mini-hero-name">${escapeHtml(q.heroB.name)}</div>
                        <div class="mini-hero-sub">${escapeHtml(q.heroB.heroClass)} · Lv.${partnerInfo.level}</div>
                      </div>
                    </div>
                    <div class="muted-meta">Teaches: <strong style="color:var(--gold)">${escapeHtml(q.theyTeachMe)}</strong></div>
                  </div>
                </div>

                <div class="match-card-actions">
                  <span class="muted-meta">+120 Progress XP · Mutual 1v1 Swap</span>
                  <button
                    type="button"
                    class="btn btn-gold btn-sm"
                    data-start-duo="${escapeHtml(q.heroA.id)}|${escapeHtml(q.heroB.id)}|${escapeHtml(q.iTeachThem)}|${escapeHtml(q.theyTeachMe)}"
                  >
                    Start this quest
                  </button>
                </div>
              </article>
            `;
          })
          .join("")}
      </div>
    `;
    return;
  }

  // TAB 2: PARTY QUESTS (3-Hero Loops A -> B -> C -> A)
  if (finderState.tab === "party") {
    if (partyQuests.length === 0) {
      container.innerHTML = `
        <div class="glass-panel friendly-empty-state">
          <div class="empty-lantern" aria-hidden="true">🔗</div>
          <h3>No 3-Hero Party Loops Discovered Yet</h3>
          <p>Add more abilities or learning quests in My Hero to unlock circular 3-hero loops.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="match-grid-2">
        ${partyQuests
          .map((loop, idx) => {
            const [a, b, c] = loop.heroes;
            const [sAB, sBC, sCA] = loop.skills;
            const isTopPick = idx === 0;
            return `
              <article class="glass-panel match-card ${isTopPick ? "is-best-quest" : ""}">
                <div class="match-card-head">
                  <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                    <span class="pixel-badge badge-gold">Party Quest · 3-Hero Loop</span>
                    ${
                      isTopPick
                        ? `<span class="auto-best-badge">Auto-suggested best quest</span>`
                        : ""
                    }
                  </div>
                  <span class="muted-meta">${loop.involvesMe ? "Includes You" : "Campus Loop"} · +180 XP</span>
                </div>

                ${renderPartyRingDiagram(loop)}

                <div class="loop-summary-lines">
                  <div><strong>${escapeHtml(a.name)}</strong> teaches <span style="color:var(--emerald-bright)">${escapeHtml(sAB)}</span> &rarr; <strong>${escapeHtml(b.name)}</strong></div>
                  <div><strong>${escapeHtml(b.name)}</strong> teaches <span style="color:var(--gold)">${escapeHtml(sBC)}</span> &rarr; <strong>${escapeHtml(c.name)}</strong></div>
                  <div><strong>${escapeHtml(c.name)}</strong> teaches <span style="color:var(--violet)">${escapeHtml(sCA)}</span> &rarr; <strong>${escapeHtml(a.name)}</strong></div>
                </div>

                <div class="match-card-actions">
                  <span class="muted-meta">Ring Exchange A &rarr; B &rarr; C &rarr; A</span>
                  <button
                    type="button"
                    class="btn btn-emerald btn-sm"
                    data-start-party="${escapeHtml(a.id)}|${escapeHtml(b.id)}|${escapeHtml(c.id)}|${escapeHtml(sAB)}|${escapeHtml(sBC)}|${escapeHtml(sCA)}"
                  >
                    Start this quest
                  </button>
                </div>
              </article>
            `;
          })
          .join("")}
      </div>
    `;
    return;
  }

  // TAB 3: GUILD CLASSES (Skills I offer that 2+ heroes want)
  if (guildClasses.length === 0) {
    container.innerHTML = `
      <div class="glass-panel friendly-empty-state">
        <div class="empty-lantern" aria-hidden="true">🏛️</div>
        <h3>No Guild Classes Ready for ${escapeHtml(perspectiveHero.name)} Yet</h3>
        <p>
          None of ${escapeHtml(perspectiveHero.name.split(" ")[0])}'s offered abilities are currently sought by 2 or more other heroes.
          Try switching perspective to Ayesha, Bilal, Hamza, or Saad, or add more offered skills in My Hero!
        </p>
        <button type="button" class="btn btn-gold btn-sm" data-nav="hero">Manage Abilities in My Hero</button>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="match-grid-2">
      ${guildClasses
        .map((cls, idx) => {
          const isTopPick = idx === 0;
          return `
            <article class="glass-panel match-card ${isTopPick ? "is-best-quest" : ""}">
              <div class="match-card-head">
                <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                  <span class="pixel-badge badge-purple">Guild Class</span>
                  ${
                    isTopPick
                      ? `<span class="auto-best-badge">Auto-suggested best quest</span>`
                      : ""
                  }
                </div>
                <span class="muted-meta">${cls.learners.length} Heroes Interested</span>
              </div>

              <div>
                <div class="guild-class-banner">Open a Guild Class</div>
                <h3 style="margin:6px 0 4px; font-size:18px;">Teach ${escapeHtml(cls.skillName)}</h3>
                <p class="muted-meta" style="margin:0;">
                  Mentor: <strong style="color:var(--emerald-bright)">${escapeHtml(cls.mentor.avatar)} ${escapeHtml(cls.mentor.name)}</strong> ·
                  ${cls.learners.length} students want to learn this skill from you.
                </p>
              </div>

              <div class="group-learners-list">
                ${cls.learners
                  .map(
                    (l) =>
                      `<span class="learner-tag">${escapeHtml(l.avatar)} ${escapeHtml(l.name)} <span class="muted-meta">(Sem ${l.semester})</span></span>`
                  )
                  .join("")}
              </div>

              <div class="match-card-actions">
                <span class="muted-meta">+150 Progress XP · Group Mentor Quest</span>
                <button
                  type="button"
                  class="btn btn-gold btn-sm"
                  data-start-class="${escapeHtml(cls.mentor.id)}|${escapeHtml(cls.skillName)}"
                >
                  Start this quest
                </button>
              </div>
            </article>
          `;
        })
        .join("")}
    </div>
  `;
}

/**
 * Render the "Recommended quests" strip on the Home page after login.
 */
export function renderHomeRecommendedQuests() {
  const sectionEl = document.getElementById("home-recommended-section");
  const gridEl = document.getElementById("home-recommended-grid");
  if (!sectionEl || !gridEl) return;

  const activeHero = getCurrentHero();
  sectionEl.hidden = false;
  if (!activeHero) {
    const subtitleEl = document.getElementById("home-recommended-subtitle");
    if (subtitleEl) {
      subtitleEl.textContent = "Create your hero or log in to unlock personalized Duo, Party, and Guild recommendations.";
    }
    gridEl.innerHTML = `
      <article class="glass-panel friendly-empty-state" style="grid-column: 1 / -1; padding: 28px 20px;">
        <div class="empty-lantern" aria-hidden="true">🛡️</div>
        <h3>Create Your Hero or Log In for Recommendations</h3>
        <p>Create your own Level 1 university hero or log in as a campus hero to unlock personalized Duo, Party, and Guild matches.</p>
        <button type="button" class="btn btn-gold btn-sm" data-nav="hero">Create Your Hero / Log In</button>
      </article>
    `;
    return;
  }
  const heroes = getHeroes();
  const duos = findDuoQuests(heroes, activeHero);
  const parties = findPartyQuests(heroes, activeHero).filter((p) => p.involvesMe);
  const classes = findMyGuildClasses(heroes, activeHero);

  const picks = [];

  if (duos[0]) {
    const q = duos[0];
    picks.push({
      kind: "Duo Quest",
      badgeClass: "badge-emerald",
      isBest: true,
      title: `${q.heroB.avatar} ${q.heroB.name}`,
      meta: `Match Score: ${q.score}/100 · Mutual 1v1 Swap`,
      desc: `You teach ${q.iTeachThem} and learn ${q.theyTeachMe}.`,
      btnAttr: `data-start-duo="${escapeHtml(q.heroA.id)}|${escapeHtml(q.heroB.id)}|${escapeHtml(q.iTeachThem)}|${escapeHtml(q.theyTeachMe)}"`,
    });
  }

  if (classes[0]) {
    const c = classes[0];
    picks.push({
      kind: "Guild Class",
      badgeClass: "badge-purple",
      isBest: picks.length === 0,
      title: `Open a Guild Class: ${c.skillName}`,
      meta: `${c.learners.length} campus heroes want this skill`,
      desc: `Host a peer workshop for ${c.learners.map((l) => l.name.split(" ")[0]).join(", ")}.`,
      btnAttr: `data-start-class="${escapeHtml(c.mentor.id)}|${escapeHtml(c.skillName)}"`,
    });
  }

  if (parties[0]) {
    const p = parties[0];
    const [a, b, c] = p.heroes;
    picks.push({
      kind: "Party Quest",
      badgeClass: "badge-gold",
      isBest: picks.length === 0,
      title: `${a.name.split(" ")[0]} → ${b.name.split(" ")[0]} → ${c.name.split(" ")[0]}`,
      meta: `3-Hero Loop · +180 Progress XP`,
      desc: `${p.skills[0]} → ${p.skills[1]} → ${p.skills[2]}.`,
      btnAttr: `data-start-party="${escapeHtml(a.id)}|${escapeHtml(b.id)}|${escapeHtml(c.id)}|${escapeHtml(p.skills[0])}|${escapeHtml(p.skills[1])}|${escapeHtml(p.skills[2])}"`,
    });
  }

  const subtitleEl = document.getElementById("home-recommended-subtitle");
  if (subtitleEl) {
    const pairText =
      activeHero.offers || activeHero.wants
        ? `(${activeHero.offers || "Add abilities"} ↔ ${activeHero.wants || "Add wanted skills"})`
        : "(Add your skills in My Hero to unlock matches)";
    subtitleEl.textContent = `Personalized matches for ${activeHero.avatar} ${activeHero.name} ${pairText}`;
  }

  if (picks.length === 0) {
    gridEl.innerHTML = `
      <article class="glass-panel friendly-empty-state" style="grid-column: 1 / -1; padding: 26px 20px;">
        <div class="empty-lantern" aria-hidden="true">✨</div>
        <h3>Add Your Skills to Unlock Recommendations</h3>
        <p>Add abilities you can teach and skills you want to learn in My Hero to match with the 18+ campus heroes.</p>
        <button type="button" class="btn btn-emerald btn-sm" data-nav="hero">Add Skills in My Hero</button>
      </article>
    `;
    return;
  }

  gridEl.innerHTML = picks
    .map(
      (pick) => `
        <article class="glass-panel step-card ${pick.isBest ? "is-best-quest" : ""}">
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <span class="pixel-badge ${pick.badgeClass}">${escapeHtml(pick.kind)}</span>
            ${pick.isBest ? `<span class="auto-best-badge">Auto-suggested best quest</span>` : ""}
          </div>
          <h3>${escapeHtml(pick.title)}</h3>
          <div class="muted-meta" style="margin-bottom:8px;">${escapeHtml(pick.meta)}</div>
          <p>${escapeHtml(pick.desc)}</p>
          <div style="margin-top:16px;">
            <button type="button" class="btn btn-gold btn-sm" ${pick.btnAttr}>Start this quest</button>
          </div>
        </article>
      `
    )
    .join("");
}

/**
 * Handle "Start this quest" button clicks across Quest Finder and Home Recommended Quests.
 */
export function handleQuestStarterClick(target, { showToast, navigateTo, onInviteXp }) {
  const starterBtn = target.closest("[data-start-duo], [data-start-party], [data-start-class]");
  if (!starterBtn) return false;

  const currentHero = getCurrentHero();
  if (!currentHero) {
    playUiSound("error");
    showToast("Please create your hero or log in first to start a quest.", "gold");
    navigateTo("hero");
    return true;
  }

  const duoBtn = target.closest("[data-start-duo]");
  if (duoBtn) {
    const [idA, idB, skillAtoB, skillBtoA] = (duoBtn.getAttribute("data-start-duo") || "").split("|");
    const heroes = getHeroes();
    const a = heroes.find((h) => h.id === idA);
    const b = heroes.find((h) => h.id === idB);
    if (a && b) {
      const questTitle = `Duo Quest: ${skillAtoB} ↔ ${skillBtoA}`;
      addQuest({
        mode: "duo",
        title: questTitle,
        participants: [
          {
            heroId: a.id,
            role: "both",
            skillTaught: skillAtoB,
            skillLearned: skillBtoA,
            status: "accepted",
          },
          {
            heroId: b.id,
            role: "both",
            skillTaught: skillBtoA,
            skillLearned: skillAtoB,
            status: "pending",
          },
        ],
        xpReward: 120,
        notes: `Mutual 1v1 Duo Quest started from Quest Finder. Waiting for ${b.name} to accept.`,
        messages: [],
      });
      navigateTo("log");
      playUiSound("quest");
      playQuestLaunch3D({
        mode: "duo",
        title: questTitle,
        participants: [a, b],
        onDone: () => {
          if (onInviteXp) onInviteXp(a.id, 15, "Sent Duo Invite");
          else showToast(`Duo Quest sent to ${b.name}!`);
        },
      });
    }
    return true;
  }

  const partyBtn = target.closest("[data-start-party]");
  if (partyBtn) {
    const [idA, idB, idC, sAB, sBC, sCA] = (partyBtn.getAttribute("data-start-party") || "").split("|");
    const heroes = getHeroes();
    const a = heroes.find((h) => h.id === idA);
    const b = heroes.find((h) => h.id === idB);
    const c = heroes.find((h) => h.id === idC);
    if (a && b && c) {
      const questTitle = `Party Loop: ${sAB} → ${sBC} → ${sCA}`;
      addQuest({
        mode: "party",
        title: questTitle,
        participants: [
          {
            heroId: a.id,
            role: "both",
            skillTaught: sAB,
            skillLearned: sCA,
            status: "accepted",
          },
          {
            heroId: b.id,
            role: "both",
            skillTaught: sBC,
            skillLearned: sAB,
            status: "pending",
          },
          {
            heroId: c.id,
            role: "both",
            skillTaught: sCA,
            skillLearned: sBC,
            status: "pending",
          },
        ],
        xpReward: 180,
        notes: "3-Hero Party Quest loop proposed! Status becomes Active once all 3 heroes accept.",
        messages: [],
      });
      navigateTo("log");
      playUiSound("quest");
      playQuestLaunch3D({
        mode: "party",
        title: questTitle,
        participants: [a, b, c],
        onDone: () => {
          if (onInviteXp) onInviteXp(a.id, 15, "Sent Party Invite");
          else showToast(`Party Quest proposed: ${a.name.split(" ")[0]} → ${b.name.split(" ")[0]} → ${c.name.split(" ")[0]}!`, "gold");
        },
      });
    }
    return true;
  }

  const classBtn = target.closest("[data-start-class]");
  if (classBtn) {
    const [mentorId, skillName] = (classBtn.getAttribute("data-start-class") || "").split("|");
    const heroes = getHeroes();
    const mentor = heroes.find((h) => h.id === mentorId);
    if (mentor) {
      const returnSkill = mentor.wants || "";
      const questTitle = `Guild Class: ${skillName}`;
      addQuest({
        mode: "guild",
        title: questTitle,
        participants: [
          {
            heroId: mentor.id,
            role: "teacher",
            skillTaught: skillName,
            skillLearned: returnSkill || "Mentor Badge",
            status: "accepted",
          },
        ],
        guildClass: {
          teacherId: mentor.id,
          skillTaught: skillName,
          maxLearners: 5,
          returnWantSkill: Boolean(returnSkill),
          wantedSkill: returnSkill,
          returnMentorBadge: true,
        },
        xpReward: 150,
        notes: `Open Guild Class (5 seats max). Learners can join or leave until full.`,
        messages: [],
      });
      navigateTo("log");
      playUiSound("quest");
      playQuestLaunch3D({
        mode: "guild",
        title: questTitle,
        participants: [mentor],
        onDone: () => {
          if (onInviteXp) onInviteXp(mentor.id, 15, "Opened Guild Class");
          else showToast(`Guild Class "${skillName}" opened (5 seats left)!`, "gold");
        },
      });
    }
    return true;
  }

  return false;
}
