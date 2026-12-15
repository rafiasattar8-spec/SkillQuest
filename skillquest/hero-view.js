/**
 * SkillQuest — My Hero View Module
 * Renders:
 *  1. Hero Switcher & "Create New Hero" toggle
 *  2. Full Hero Card (avatar, name, class, level, XP bar, bio, department) with full inline editing & Save
 *  3. Visual Skill Tree for "Skills I Offer" (Abilities) with connected glowing SVG paths & unlock animations
 *  4. Editable Lists for "Skills I Offer" (Abilities) and "Skills I Want" (Quests to learn) with Category & Level
 *  5. Trophy Shelf displaying earned guild badges & locked milestones
 */

import {
  AVATAR_OPTIONS,
  BADGE_CATALOG,
  CATEGORY_META,
  HERO_CLASSES,
  SKILL_CATEGORIES,
  SKILL_LEVELS,
  getLevelInfo,
  normalizeSkillCategory,
} from "./data.js";
import {
  createHero,
  getCurrentHero,
  getHeroes,
  setCurrentHeroId,
  updateHero,
} from "./storage.js";
import { findDirectMatches, findThreePersonLoops } from "./matcher.js";
import { playUiSound } from "./sound.js";
import {
  clearFormErrors,
  showFormError,
  validateHeroProfileInput,
  validateSkillEntry,
} from "./validation.js";

const heroUiState = {
  editingProfile: false,
  showCreateHero: false,
  editingSkillId: null, // { list: 'offered'|'wanted', id: string }
  lastUnlockedSkillId: null,
  editAvatar: null,
  editClass: null,
  createAvatar: AVATAR_OPTIONS[0].glyph,
  createClass: "Coder",
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderCategoryOptions(selected) {
  return SKILL_CATEGORIES.map(
    (cat) =>
      `<option value="${escapeHtml(cat)}" ${selected === cat ? "selected" : ""}>${escapeHtml(cat)}</option>`
  ).join("");
}

function renderLevelOptions(selected) {
  return SKILL_LEVELS.map(
    (lvl) =>
      `<option value="${escapeHtml(lvl)}" ${selected === lvl ? "selected" : ""}>${escapeHtml(lvl)}</option>`
  ).join("");
}

/**
 * Compute node coordinates for the Visual Skill Tree SVG connectors & glowing nodes.
 */
function renderVisualSkillTree(hero) {
  const skills = hero.offeredSkills || [];
  const classMeta = HERO_CLASSES[hero.heroClass] || HERO_CLASSES.Scholar;
  const levelInfo = getLevelInfo(hero.xp);

  // Build SVG connecting paths from root (x=50%, y=16%) to each skill node row
  const totalNodes = skills.length + 1; // +1 for "+ Unlock Ability" node
  const cols = Math.min(4, Math.max(2, totalNodes));
  const nodePositions = [];

  for (let i = 0; i < totalNodes; i++) {
    const row = Math.floor(i / cols);
    const itemsInRow = Math.min(cols, totalNodes - row * cols);
    const colIdx = i % cols;
    const xPct = ((colIdx + 1) / (itemsInRow + 1)) * 100;
    const yPx = 148 + row * 164;
    nodePositions.push({ xPct, yPx });
  }

  const totalHeight = 148 + Math.ceil(totalNodes / cols) * 164 + 16;

  // Generate glowing curved SVG paths from Root Core (50, 56) to each node
  const svgPaths = nodePositions
    .map((pos, idx) => {
      const isUnlockSlot = idx === skills.length;
      const skill = skills[idx];
      const catMeta = skill
        ? CATEGORY_META[skill.category] || CATEGORY_META.Other
        : { color: "#64748b" };
      const strokeColor = isUnlockSlot ? "rgba(148, 163, 184, 0.35)" : catMeta.color;
      const dashClass = isUnlockSlot ? "tree-path-locked" : "tree-path-active";

      // ViewBox 1000 x totalHeight for crisp curved Béziers
      const x1 = 500;
      const y1 = 76;
      const x2 = (pos.xPct / 100) * 1000;
      const y2 = pos.yPx + 10;
      const cy1 = y1 + (y2 - y1) * 0.48;
      const cy2 = y1 + (y2 - y1) * 0.52;

      return `
        <path
          d="M ${x1} ${y1} C ${x1} ${cy1}, ${x2} ${cy2}, ${x2} ${y2}"
          fill="none"
          stroke="${strokeColor}"
          stroke-width="${isUnlockSlot ? 2 : 3}"
          class="${dashClass}"
          opacity="${isUnlockSlot ? 0.5 : 0.78}"
        />
      `;
    })
    .join("");

  const nodesHtml = skills
    .map((skill, idx) => {
      const pos = nodePositions[idx];
      const catMeta = CATEGORY_META[skill.category] || CATEGORY_META.Other;
      const tierNum = skill.level === "Master" ? 3 : skill.level === "Adept" ? 2 : 1;
      const canUpgrade = skill.level !== "Master";
      const nextTier = skill.level === "Novice" ? "Adept" : "Master";
      const isFresh = heroUiState.lastUnlockedSkillId === skill.id;

      return `
        <div
          class="tree-node tier-${skill.level.toLowerCase()} ${isFresh ? "is-just-unlocked" : ""}"
          style="left: ${pos.xPct}%; top: ${pos.yPx}px; --node-color: ${catMeta.color}; --node-glow: ${catMeta.glow};"
        >
          <div class="tree-node-orb" aria-hidden="true">
            <span class="tree-tier-dots">${"★".repeat(tierNum)}${"☆".repeat(3 - tierNum)}</span>
          </div>
          <div class="tree-node-title" title="${escapeHtml(skill.name)}">${escapeHtml(skill.name)}</div>
          <div class="tree-node-meta">${escapeHtml(skill.category)} · ${escapeHtml(skill.level)}</div>
          ${
            canUpgrade
              ? `<button type="button" class="tree-upgrade-btn" data-upgrade-skill="${escapeHtml(skill.id)}" title="Upgrade to ${nextTier}">
                   Upgrade &rarr; ${nextTier}
                 </button>`
              : `<span class="tree-mastered-label">Mastered</span>`
          }
        </div>
      `;
    })
    .join("");

  const addSlotPos = nodePositions[skills.length];
  const addNodeHtml = `
    <button
      type="button"
      class="tree-node tree-node-add"
      style="left: ${addSlotPos.xPct}%; top: ${addSlotPos.yPx}px;"
      data-focus-add-offer="true"
    >
      <div class="tree-node-orb" aria-hidden="true">+</div>
      <div class="tree-node-title">Unlock Ability</div>
      <div class="tree-node-meta">Add a new node</div>
    </button>
  `;

  return `
    <div class="skill-tree-stage" style="min-height: ${totalHeight}px;">
      <svg class="skill-tree-svg" viewBox="0 0 1000 ${totalHeight}" preserveAspectRatio="none" aria-hidden="true">
        ${svgPaths}
      </svg>

      <!-- Root Hero Core -->
      <div class="tree-root-node">
        <span class="tree-root-avatar" aria-hidden="true">${escapeHtml(hero.avatar)}</span>
        <div>
          <div class="tree-root-title">${escapeHtml(hero.heroClass)} Core</div>
          <div class="tree-root-sub">${escapeHtml(classMeta.title)} · Lv.${levelInfo.level}</div>
        </div>
      </div>

      ${nodesHtml}
      ${addNodeHtml}
    </div>
  `;
}

/**
 * Render Trophy Shelf showing earned guild badges & upcoming milestones.
 */
function renderTrophyShelf(hero) {
  const earnedSet = new Set(Array.isArray(hero.badges) ? hero.badges : []);

  return `
    <div class="trophy-shelf-grid">
      ${BADGE_CATALOG.map((badge) => {
        const unlocked = earnedSet.has(badge.id);
        return `
          <div class="trophy-pedestal ${unlocked ? `is-unlocked tier-${badge.tier}` : "is-locked"}">
            <div class="trophy-crest" aria-hidden="true">${badge.icon}</div>
            <div class="trophy-name">${escapeHtml(badge.title)}</div>
            <div class="trophy-desc">${escapeHtml(badge.desc)}</div>
            <div class="trophy-status">${unlocked ? "Earned" : "Locked"}</div>
          </div>
        `;
      }).join("")}
    </div>
  `;
}

function renderSkillRow(hero, skill, listType) {
  const isEditing =
    heroUiState.editingSkillId &&
    heroUiState.editingSkillId.list === listType &&
    heroUiState.editingSkillId.id === skill.id;

  const catMeta = CATEGORY_META[skill.category] || CATEGORY_META.Other;

  if (isEditing) {
    return `
      <form class="skill-edit-inline-form" data-save-skill-form="${listType}|${escapeHtml(skill.id)}">
        <input
          type="text"
          name="name"
          class="input-control"
          required
          value="${escapeHtml(skill.name)}"
          aria-label="Skill name"
        />
        <select name="category" class="input-control" aria-label="Skill category">
          ${renderCategoryOptions(skill.category)}
        </select>
        <select name="level" class="input-control" aria-label="Skill level">
          ${renderLevelOptions(skill.level)}
        </select>
        <div class="skill-inline-btns">
          <button type="submit" class="btn btn-emerald btn-sm">Save</button>
          <button type="button" class="btn btn-outline btn-sm" data-cancel-skill-edit="true">Cancel</button>
        </div>
      </form>
    `;
  }

  return `
    <div class="skill-manage-row">
      <div class="skill-manage-main">
        <span class="skill-color-marker" style="background: ${catMeta.color};" aria-hidden="true"></span>
        <div>
          <div class="skill-manage-name">${escapeHtml(skill.name)}</div>
          <div class="skill-manage-meta">
            ${escapeHtml(skill.category)} · ${escapeHtml(skill.level)}
          </div>
        </div>
      </div>
      <div class="skill-manage-actions">
        <button
          type="button"
          class="btn btn-outline btn-sm"
          data-edit-skill="${listType}|${escapeHtml(skill.id)}"
        >
          Edit
        </button>
        <button
          type="button"
          class="btn btn-danger btn-sm"
          data-delete-skill="${listType}|${escapeHtml(skill.id)}"
          aria-label="Remove ${escapeHtml(skill.name)}"
        >
          Remove
        </button>
      </div>
    </div>
  `;
}

/**
 * Main render function for View 6: My Hero
 */
export function renderMyHeroPage() {
  const container = document.getElementById("my-hero-content");
  if (!container) return;

  const heroes = getHeroes();
  const activeHero = getCurrentHero();
  const levelInfo = activeHero ? getLevelInfo(activeHero.xp) : null;
  const classMeta = activeHero
    ? HERO_CLASSES[activeHero.heroClass] || HERO_CLASSES.Scholar
    : null;

  const directMatches = activeHero ? findDirectMatches(heroes, activeHero.id) : [];
  const loopMatches = activeHero ? findThreePersonLoops(heroes, activeHero.id) : [];

  const editAvatarVal = heroUiState.editAvatar || (activeHero ? activeHero.avatar : "🧙‍♂️");
  const editClassVal = heroUiState.editClass || (activeHero ? activeHero.heroClass : "Coder");

  container.innerHTML = `
    <!-- Top Switcher, Log Out & Create Hero Controls -->
    <div class="glass-panel hero-toolbar-strip">
      <div class="hero-switcher-group">
        <label for="switch-hero-select" class="field-label-inline">${activeHero ? "Switch Hero:" : "Log In as Hero:"}</label>
        <select id="switch-hero-select" class="input-control" style="max-width: 380px;">
          ${!activeHero ? `<option value="" selected>-- Choose a Hero to Log In --</option>` : ""}
          ${heroes
            .map((h) => {
              const lvl = getLevelInfo(h.xp).level;
              const skillNote = h.offers ? ` · ${h.offers}` : " · New Hero";
              return `
                <option value="${escapeHtml(h.id)}" ${activeHero && h.id === activeHero.id ? "selected" : ""}>
                  ${escapeHtml(h.avatar)} ${escapeHtml(h.name)} (Lv.${lvl} · ${escapeHtml(h.heroClass)}${escapeHtml(skillNote)})
                </option>
              `;
            })
            .join("")}
        </select>
        <button type="button" id="switch-hero-btn" class="btn btn-emerald btn-sm">
          ${activeHero ? "Switch Hero" : "Log In"}
        </button>
      </div>
      ${
        activeHero
          ? `
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" id="toggle-create-hero-btn" class="btn btn-gold btn-sm">
                ${heroUiState.showCreateHero ? "Hide Create Form" : "+ Create New Hero"}
              </button>
              <button type="button" id="logout-hero-btn" class="btn btn-outline btn-sm">
                Log Out
              </button>
            </div>
          `
          : ""
      }
    </div>

    ${
      !activeHero
        ? `
          <section class="glass-panel friendly-empty-state" style="padding: 26px 24px;">
            <div class="empty-lantern" aria-hidden="true">🛡️</div>
            <h2>Create Your Hero or Log In</h2>
            <p>
              No hero is logged in yet. Create your own Level 1 hero below (starting with 0 XP, 0 badges,
              0 quests, and empty skills you fill in yourself), or log in as a seeded campus hero above to test exchanges.
            </p>
          </section>
        `
        : ""
    }

    <!-- Create New Hero Form -->
    ${
      heroUiState.showCreateHero || !activeHero
        ? `
          <section class="glass-panel form-panel" id="create-hero-section">
            <span class="pixel-badge badge-emerald">Sign Up / Onboarding</span>
            <h2 style="margin-top:12px;">Create Your Hero</h2>
            <p class="muted-meta" style="margin:0;">
              Start at Level 1 (0 XP, 0 badges, 0 quests) and add your own Abilities &amp; Learning Quests right after joining.
            </p>
            <form id="create-hero-form" class="form-grid" novalidate>
              <div class="form-field">
                <label for="hero-name-input" class="form-label">Hero Name</label>
                <input id="hero-name-input" name="name" class="input-control" required placeholder="e.g. Sara Mansoor" />
              </div>
              <div class="form-field">
                <label for="hero-email-input" class="form-label">University Email</label>
                <input id="hero-email-input" name="email" type="email" class="input-control" required placeholder="sara@campus.edu.pk" />
              </div>
              <div class="form-field">
                <label for="hero-dept-input" class="form-label">Department</label>
                <input id="hero-dept-input" name="department" class="input-control" required placeholder="e.g. Computer Science" />
              </div>
              <div class="form-field">
                <label for="hero-sem-input" class="form-label">Semester</label>
                <select id="hero-sem-input" name="semester" class="input-control">
                  ${[1, 2, 3, 4, 5, 6, 7, 8]
                    .map((s) => `<option value="${s}">Semester ${s}</option>`)
                    .join("")}
                </select>
              </div>
              <div class="form-field full-span">
                <label for="hero-bio-input" class="form-label">Short Bio</label>
                <textarea id="hero-bio-input" name="bio" rows="2" class="input-control" required placeholder="Tell fellow students what you love building or learning..."></textarea>
              </div>
              <div class="form-field full-span">
                <span class="form-label">Pick Hero Avatar</span>
                <div class="picker-grid">
                  ${AVATAR_OPTIONS.map(
                    (av) => `
                      <button
                        type="button"
                        class="picker-option ${heroUiState.createAvatar === av.glyph ? "is-selected" : ""}"
                        data-create-avatar="${escapeHtml(av.glyph)}"
                      >
                        <span class="avatar-glyph">${escapeHtml(av.glyph)}</span>
                        <span>${escapeHtml(av.label)}</span>
                      </button>
                    `
                  ).join("")}
                </div>
              </div>
              <div class="form-field full-span">
                <span class="form-label">Pick Hero Class</span>
                <div class="class-picker-grid">
                  ${Object.values(HERO_CLASSES)
                    .map(
                      (cls) => `
                        <button
                          type="button"
                          class="picker-option ${heroUiState.createClass === cls.name ? "is-selected" : ""}"
                          data-create-class="${escapeHtml(cls.name)}"
                        >
                          ${cls.iconSvg}
                          <span>${escapeHtml(cls.name)}</span>
                        </button>
                      `
                    )
                    .join("")}
                </div>
              </div>
              <div class="form-field full-span">
                <button type="submit" class="btn btn-gold btn-lg" style="width:100%;">
                  Create Hero &amp; Enter Guild
                </button>
              </div>
            </form>
          </section>
        `
        : ""
    }

    ${
      activeHero
        ? `
          <!-- 1. HERO CARD (with Full Profile Editor) -->
          <section class="glass-panel hero-character-sheet">
            <div class="character-sheet-top">
              <div class="character-identity">
                <div class="character-avatar-crest" aria-hidden="true">${escapeHtml(activeHero.avatar)}</div>
                <div>
                  <div class="character-kicker">
                    ${escapeHtml(activeHero.heroClass)} · ${escapeHtml(classMeta.title)} · ${escapeHtml(activeHero.department)} · Semester ${activeHero.semester}
                  </div>
                  <h2 class="character-name">${escapeHtml(activeHero.name)}</h2>
                  <p class="character-bio">${escapeHtml(activeHero.bio)}</p>
                  <div class="muted-meta" style="margin-top:6px;">
                    ${escapeHtml(activeHero.university || "Campus Guild")} · ${escapeHtml(activeHero.email)}
                  </div>
                </div>
              </div>

              <div class="character-stats-box">
                <div class="character-level-row">
                  <span class="pixel-badge badge-gold">Level ${levelInfo.level} · ${escapeHtml(levelInfo.rankTitle)}</span>
                  <span class="muted-meta" style="font-variant-numeric: tabular-nums;">${levelInfo.totalXp} Total XP</span>
                </div>
                <div class="muted-meta" style="margin-top:6px; font-size:12.5px;">
                  Mentor Counter: <strong style="color:var(--emerald-bright);">${activeHero.heroesTaught || 0} Heroes Taught</strong>
                </div>
                <div class="xp-bar-wrap" style="margin: 12px 0;">
                  <div class="xp-bar-label">
                    <span>Progress to Level ${levelInfo.level + 1}</span>
                    <span>${levelInfo.currentLevelXp} / ${levelInfo.xpPerLevel} XP</span>
                  </div>
                  <div class="xp-track">
                    <div class="xp-fill" style="width: ${levelInfo.progressPct}%"></div>
                  </div>
                </div>
                <div style="display:flex; gap:10px; flex-wrap:wrap;">
                  <button type="button" id="toggle-edit-profile-btn" class="btn btn-gold btn-sm">
                    ${heroUiState.editingProfile ? "Close Editor" : "Edit Hero Card"}
                  </button>
                  <button type="button" id="find-my-matches-btn" class="btn btn-emerald btn-sm">
                    Find Matches (${directMatches.length + loopMatches.length})
                  </button>
                </div>
              </div>
            </div>

            ${
              heroUiState.editingProfile
                ? `
                  <div class="divider-line"></div>
                  <form id="full-profile-edit-form" class="form-grid" novalidate>
                    <div class="form-field">
                      <label for="prof-name" class="form-label">Hero Name</label>
                      <input id="prof-name" name="name" class="input-control" required value="${escapeHtml(activeHero.name)}" />
                    </div>
                    <div class="form-field">
                      <label for="prof-email" class="form-label">Email</label>
                      <input id="prof-email" name="email" type="email" class="input-control" required value="${escapeHtml(activeHero.email)}" />
                    </div>
                    <div class="form-field">
                      <label for="prof-univ" class="form-label">University</label>
                      <input id="prof-univ" name="university" class="input-control" value="${escapeHtml(activeHero.university || "")}" />
                    </div>
                    <div class="form-field">
                      <label for="prof-dept" class="form-label">Department</label>
                      <input id="prof-dept" name="department" class="input-control" required value="${escapeHtml(activeHero.department)}" />
                    </div>
                    <div class="form-field">
                      <label for="prof-sem" class="form-label">Semester</label>
                      <select id="prof-sem" name="semester" class="input-control">
                        ${[1, 2, 3, 4, 5, 6, 7, 8]
                          .map((s) => `<option value="${s}" ${Number(activeHero.semester) === s ? "selected" : ""}>Semester ${s}</option>`)
                          .join("")}
                      </select>
                    </div>
                    <div class="form-field full-span">
                      <label for="prof-bio" class="form-label">Bio</label>
                      <textarea id="prof-bio" name="bio" rows="2" class="input-control" required>${escapeHtml(activeHero.bio)}</textarea>
                    </div>
                    <div class="form-field full-span">
                      <span class="form-label">Avatar</span>
                      <div class="picker-grid">
                        ${AVATAR_OPTIONS.map(
                          (av) => `
                            <button
                              type="button"
                              class="picker-option ${editAvatarVal === av.glyph ? "is-selected" : ""}"
                              data-edit-avatar="${escapeHtml(av.glyph)}"
                            >
                              <span class="avatar-glyph">${escapeHtml(av.glyph)}</span>
                              <span>${escapeHtml(av.label)}</span>
                            </button>
                          `
                        ).join("")}
                      </div>
                    </div>
                    <div class="form-field full-span">
                      <span class="form-label">Hero Class</span>
                      <div class="class-picker-grid">
                        ${Object.values(HERO_CLASSES)
                          .map(
                            (cls) => `
                              <button
                                type="button"
                                class="picker-option ${editClassVal === cls.name ? "is-selected" : ""}"
                                data-edit-class="${escapeHtml(cls.name)}"
                              >
                                ${cls.iconSvg}
                                <span>${escapeHtml(cls.name)}</span>
                              </button>
                            `
                          )
                          .join("")}
                      </div>
                    </div>
                    <div class="form-field full-span" style="flex-direction:row; justify-content:flex-end; gap:10px;">
                      <button type="button" id="cancel-profile-edit-btn" class="btn btn-outline btn-sm">Cancel</button>
                      <button type="submit" class="btn btn-emerald btn-sm">Save Hero Changes</button>
                    </div>
                  </form>
                `
                : ""
            }
          </section>

          <!-- 2. VISUAL SKILL TREE (Abilities / Skills I Offer) -->
          <section class="glass-panel skill-tree-panel">
            <div class="section-head section-head-split" style="margin-bottom:16px;">
              <div>
                <span class="pixel-badge badge-emerald">Abilities Skill Tree</span>
                <h2 style="margin:10px 0 4px; font-size:15px; color:var(--text-primary);">
                  Connected Mastery Nodes
                </h2>
                <p class="muted-meta" style="margin:0;">
                  Each Ability you offer lights up a connected node. Upgrade nodes from Novice to Adept and Master.
                </p>
              </div>
              <div class="tree-legend">
                <span>★☆☆ Novice</span>
                <span>★★☆ Adept</span>
                <span>★★★ Master</span>
              </div>
            </div>
            ${renderVisualSkillTree(activeHero)}
          </section>

          <!-- 3. SKILLS I OFFER & SKILLS I WANT (Full Add / Edit / Save Lists) -->
          <div class="my-hero-layout">
            <!-- Skills I Offer (Abilities) -->
            <section class="glass-panel form-panel">
              <span class="pixel-badge badge-emerald">Abilities</span>
              <h2 style="margin-top:10px;">Skills I Offer</h2>
              <p class="muted-meta" style="margin:0 0 14px;">
                Add, edit, or level up the abilities you can teach other students.
              </p>

              <form id="add-offered-skill-form" class="skill-add-form" novalidate>
                <input
                  id="add-offer-name"
                  name="name"
                  class="input-control"
                  required
                  placeholder="Ability name (e.g. React.js, Poster Design)"
                />
                <div class="skill-add-row">
                  <select name="category" class="input-control" aria-label="Ability category">
                    ${renderCategoryOptions("Programming")}
                  </select>
                  <select name="level" class="input-control" aria-label="Ability level">
                    ${renderLevelOptions("Adept")}
                  </select>
                  <button type="submit" class="btn btn-emerald btn-sm">Add Ability</button>
                </div>
              </form>

              <div class="divider-line" style="margin:16px 0;"></div>

              <div class="skill-manage-list">
                ${
                  (activeHero.offeredSkills || []).length === 0
                    ? `<p class="muted-meta">No abilities added yet. Add one above to light up your Skill Tree!</p>`
                    : activeHero.offeredSkills
                        .map((sk) => renderSkillRow(activeHero, sk, "offered"))
                        .join("")
                }
              </div>
            </section>

            <!-- Skills I Want (Quests to Learn) -->
            <section class="glass-panel form-panel">
              <span class="pixel-badge badge-gold">Quests to Learn</span>
              <h2 style="margin-top:10px;">Skills I Want</h2>
              <p class="muted-meta" style="margin:0 0 14px;">
                List the skills you want to learn so Quest Finder can match you with mentors and loops.
              </p>

              <form id="add-wanted-skill-form" class="skill-add-form" novalidate>
                <input
                  id="add-want-name"
                  name="name"
                  class="input-control"
                  required
                  placeholder="Skill to learn (e.g. Video Editing, Python)"
                />
                <div class="skill-add-row">
                  <select name="category" class="input-control" aria-label="Wanted skill category">
                    ${renderCategoryOptions("Design")}
                  </select>
                  <select name="level" class="input-control" aria-label="Target level">
                    ${renderLevelOptions("Novice")}
                  </select>
                  <button type="submit" class="btn btn-gold btn-sm">Add Quest</button>
                </div>
              </form>

              <div class="divider-line" style="margin:16px 0;"></div>

              <div class="skill-manage-list">
                ${
                  (activeHero.wantedSkills || []).length === 0
                    ? `<p class="muted-meta">No learning quests added yet.</p>`
                    : activeHero.wantedSkills
                        .map((sk) => renderSkillRow(activeHero, sk, "wanted"))
                        .join("")
                }
              </div>
            </section>
          </div>

          <!-- 4. TROPHY SHELF (Earned Badges) -->
          <section class="glass-panel trophy-shelf-panel">
            <div class="section-head section-head-split" style="margin-bottom:16px;">
              <div>
                <span class="pixel-badge badge-purple">Guild Achievements</span>
                <h2 style="margin:10px 0 4px; font-size:15px; color:var(--gold);">
                  Trophy Shelf
                </h2>
                <p class="muted-meta" style="margin:0;">
                  Earned badges: ${(activeHero.badges || []).length} of ${BADGE_CATALOG.length} guild crests unlocked.
                </p>
              </div>
            </div>
            ${renderTrophyShelf(activeHero)}
          </section>
        `
        : ""
    }
  `;
}

/**
 * Bind delegated events specific to the My Hero page.
 * Returns true if the event was handled here.
 */
export function handleMyHeroClick(target, { showToast, navigateTo, renderCurrentView, onSessionChange }) {
  if (target.closest("#toggle-create-hero-btn")) {
    heroUiState.showCreateHero = !heroUiState.showCreateHero;
    renderMyHeroPage();
    return true;
  }

  if (target.closest("#logout-hero-btn")) {
    setCurrentHeroId("");
    heroUiState.editingProfile = false;
    heroUiState.editingSkillId = null;
    heroUiState.lastUnlockedSkillId = null;
    heroUiState.showCreateHero = false;
    if (onSessionChange) onSessionChange("");
    playUiSound("click");
    showToast("Logged out. Create a new hero or select one to log back in.", "gold");
    renderCurrentView();
    return true;
  }

  if (target.closest("#toggle-edit-profile-btn")) {
    const hero = getCurrentHero();
    heroUiState.editingProfile = !heroUiState.editingProfile;
    if (hero) {
      heroUiState.editAvatar = hero.avatar;
      heroUiState.editClass = hero.heroClass;
    }
    renderMyHeroPage();
    return true;
  }

  if (target.closest("#cancel-profile-edit-btn")) {
    heroUiState.editingProfile = false;
    renderMyHeroPage();
    return true;
  }

  if (target.closest("#switch-hero-btn")) {
    const select = document.getElementById("switch-hero-select");
    if (select instanceof HTMLSelectElement) {
      if (!select.value) {
        playUiSound("error");
        showToast("Choose a hero from the dropdown to log in.", "gold");
        return true;
      }
      setCurrentHeroId(select.value);
      heroUiState.editingProfile = false;
      heroUiState.editingSkillId = null;
      heroUiState.lastUnlockedSkillId = null;
      heroUiState.showCreateHero = false;
      if (onSessionChange) onSessionChange(select.value);
      const h = getCurrentHero();
      playUiSound("click");
      showToast(`Logged in as ${h ? h.name : "Hero"}!`);
      renderCurrentView();
    }
    return true;
  }

  // Create Hero avatar & class pickers
  const createAv = target.closest("[data-create-avatar]");
  if (createAv) {
    heroUiState.createAvatar = createAv.getAttribute("data-create-avatar");
    renderMyHeroPage();
    return true;
  }

  const createCls = target.closest("[data-create-class]");
  if (createCls) {
    heroUiState.createClass = createCls.getAttribute("data-create-class");
    renderMyHeroPage();
    return true;
  }

  // Edit Hero avatar & class pickers
  const editAv = target.closest("[data-edit-avatar]");
  if (editAv) {
    heroUiState.editAvatar = editAv.getAttribute("data-edit-avatar");
    renderMyHeroPage();
    return true;
  }

  const editCls = target.closest("[data-edit-class]");
  if (editCls) {
    heroUiState.editClass = editCls.getAttribute("data-edit-class");
    renderMyHeroPage();
    return true;
  }

  // Focus add ability input from Skill Tree "+ Unlock Ability" node
  if (target.closest("[data-focus-add-offer]")) {
    const input = document.getElementById("add-offer-name");
    if (input instanceof HTMLInputElement) {
      input.scrollIntoView({ behavior: "smooth", block: "center" });
      input.focus();
    }
    return true;
  }

  // Upgrade Ability node tier directly on the Skill Tree with unlock animation!
  const upgradeBtn = target.closest("[data-upgrade-skill]");
  if (upgradeBtn) {
    const skillId = upgradeBtn.getAttribute("data-upgrade-skill");
    const hero = getCurrentHero();
    if (!hero || !skillId) return true;

    const updatedSkills = (hero.offeredSkills || []).map((sk) => {
      if (sk.id !== skillId) return sk;
      const next = sk.level === "Novice" ? "Adept" : "Master";
      return { ...sk, level: next };
    });

    const targetSkill = updatedSkills.find((s) => s.id === skillId);
    heroUiState.lastUnlockedSkillId = skillId;
    updateHero(hero.id, { offeredSkills: updatedSkills });
    showToast(
      `Skill Node Unlocked: ${targetSkill ? `${targetSkill.name} (${targetSkill.level})` : "Upgraded"}!`,
      "gold"
    );
    renderCurrentView();
    return true;
  }

  // Inline Skill Edit / Cancel / Delete
  const editSkillBtn = target.closest("[data-edit-skill]");
  if (editSkillBtn) {
    const [list, id] = (editSkillBtn.getAttribute("data-edit-skill") || "").split("|");
    heroUiState.editingSkillId = { list, id };
    renderMyHeroPage();
    return true;
  }

  if (target.closest("[data-cancel-skill-edit]")) {
    heroUiState.editingSkillId = null;
    renderMyHeroPage();
    return true;
  }

  const delSkillBtn = target.closest("[data-delete-skill]");
  if (delSkillBtn) {
    const [list, id] = (delSkillBtn.getAttribute("data-delete-skill") || "").split("|");
    const hero = getCurrentHero();
    if (!hero) return true;

    if (list === "offered") {
      const nextList = (hero.offeredSkills || []).filter((s) => s.id !== id);
      updateHero(hero.id, { offeredSkills: nextList, offers: nextList[0]?.name || "" });
      showToast("Ability removed and saved.");
    } else {
      const nextList = (hero.wantedSkills || []).filter((s) => s.id !== id);
      updateHero(hero.id, { wantedSkills: nextList, wants: nextList[0]?.name || "" });
      showToast("Wanted skill removed and saved.");
    }
    renderCurrentView();
    return true;
  }

  return false;
}

/**
 * Handle form submissions on My Hero page.
 * Returns true if the form belonged to My Hero.
 */
export function handleMyHeroSubmit(form, { showToast, renderCurrentView, onSessionChange }) {
  if (form.id === "create-hero-form") {
    clearFormErrors(form);
    const data = new FormData(form);
    const check = validateHeroProfileInput(
      {
        name: data.get("name"),
        email: data.get("email"),
        department: data.get("department"),
        semester: data.get("semester"),
        bio: data.get("bio"),
      },
      { requireSkills: false }
    );

    if (!check.ok) {
      playUiSound("error");
      showFormError(form, check.error, check.field);
      return true;
    }

    const created = createHero({
      name: check.values.name,
      email: check.values.email,
      department: check.values.department,
      semester: check.values.semester,
      bio: check.values.bio,
      avatar: heroUiState.createAvatar,
      heroClass: heroUiState.createClass,
    });
    heroUiState.showCreateHero = false;
    heroUiState.lastUnlockedSkillId = null;
    if (onSessionChange) onSessionChange(created.id);
    playUiSound("quest");
    showToast(`Welcome to the Guild, ${created.name}! You start at Level 1 (0 XP) — add your skills below.`, "gold");
    renderCurrentView();
    return true;
  }

  if (form.id === "full-profile-edit-form") {
    const hero = getCurrentHero();
    if (!hero) return true;
    clearFormErrors(form);
    const data = new FormData(form);
    const check = validateHeroProfileInput({
      name: data.get("name"),
      email: data.get("email"),
      university: data.get("university"),
      department: data.get("department"),
      semester: data.get("semester"),
      bio: data.get("bio"),
    });

    if (!check.ok) {
      playUiSound("error");
      showFormError(form, check.error, check.field);
      return true;
    }

    updateHero(hero.id, {
      name: check.values.name,
      email: check.values.email,
      university: check.values.university || "Campus Guild",
      department: check.values.department,
      semester: check.values.semester,
      bio: check.values.bio,
      avatar: heroUiState.editAvatar || hero.avatar,
      heroClass: heroUiState.editClass || hero.heroClass,
    });
    heroUiState.editingProfile = false;
    playUiSound("success");
    showToast("Hero Card updated and saved!", "gold");
    renderCurrentView();
    return true;
  }

  if (form.id === "add-offered-skill-form") {
    const hero = getCurrentHero();
    if (!hero) return true;
    clearFormErrors(form);
    const data = new FormData(form);
    const check = validateSkillEntry(data.get("name"), hero.offeredSkills || []);
    if (!check.ok) {
      playUiSound("error");
      showFormError(form, check.error, "name");
      return true;
    }

    const newSkill = {
      id: `sk-${Date.now()}`,
      name: check.name,
      category: normalizeSkillCategory(data.get("category")),
      level: String(data.get("level") || "Novice"),
    };
    heroUiState.lastUnlockedSkillId = newSkill.id;
    const nextOffered = [...(hero.offeredSkills || []), newSkill];
    updateHero(hero.id, { offeredSkills: nextOffered, offers: nextOffered[0].name });
    playUiSound("success");
    showToast(`Ability "${check.name}" unlocked on your Skill Tree!`, "emerald");
    renderCurrentView();
    return true;
  }

  if (form.id === "add-wanted-skill-form") {
    const hero = getCurrentHero();
    if (!hero) return true;
    clearFormErrors(form);
    const data = new FormData(form);
    const check = validateSkillEntry(data.get("name"), hero.wantedSkills || []);
    if (!check.ok) {
      playUiSound("error");
      showFormError(form, check.error, "name");
      return true;
    }

    const newQuest = {
      id: `wk-${Date.now()}`,
      name: check.name,
      category: normalizeSkillCategory(data.get("category")),
      level: String(data.get("level") || "Novice"),
    };
    const nextWanted = [...(hero.wantedSkills || []), newQuest];
    updateHero(hero.id, { wantedSkills: nextWanted, wants: nextWanted[0].name });
    playUiSound("success");
    showToast(`Learning Quest "${check.name}" added and saved!`, "gold");
    renderCurrentView();
    return true;
  }

  const saveSkillAttr = form.getAttribute("data-save-skill-form");
  if (saveSkillAttr) {
    const [listType, skillId] = saveSkillAttr.split("|");
    const hero = getCurrentHero();
    if (!hero) return true;
    clearFormErrors(form);
    const data = new FormData(form);
    const existing = listType === "offered" ? hero.offeredSkills || [] : hero.wantedSkills || [];
    const check = validateSkillEntry(data.get("name"), existing, skillId);
    if (!check.ok) {
      playUiSound("error");
      showFormError(form, check.error, "name");
      return true;
    }

    const patch = {
      name: check.name,
      category: normalizeSkillCategory(data.get("category")),
      level: String(data.get("level") || "Novice"),
    };

    if (listType === "offered") {
      const nextList = hero.offeredSkills.map((s) => (s.id === skillId ? { ...s, ...patch } : s));
      heroUiState.lastUnlockedSkillId = skillId;
      updateHero(hero.id, { offeredSkills: nextList, offers: nextList[0].name });
    } else {
      const nextList = hero.wantedSkills.map((s) => (s.id === skillId ? { ...s, ...patch } : s));
      updateHero(hero.id, { wantedSkills: nextList, wants: nextList[0].name });
    }

    heroUiState.editingSkillId = null;
    playUiSound("success");
    showToast(`Saved "${patch.name}" changes!`);
    renderCurrentView();
    return true;
  }

  return false;
}
