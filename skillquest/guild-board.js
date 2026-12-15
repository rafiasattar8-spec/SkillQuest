/**
 * SkillQuest — Guild Board Module
 * Handles RPG character card browsing, live search by skill or name,
 * category filter pills, Best Match / Highest Level / Newest sorting,
 * Grid/List view toggle, glowing rarity borders by level, 3D card tilt on hover,
 * and friendly empty state.
 */

import {
  CATEGORY_META,
  HERO_CLASSES,
  SKILL_CATEGORIES,
  categoriesMatch,
  getLevelInfo,
  normalizeSkillCategory,
} from "./data.js";
import {
  clearStaleFilterStorage,
  getCurrentHero,
  getCurrentHeroId,
  getHeroes,
} from "./storage.js";
import {
  getHeroOfferNames,
  getHeroWantNames,
  skillsMatch,
} from "./matcher.js";
import { getReduceEffects } from "./three-world.js";

const guildUiState = {
  search: "",
  category: "All",
  sort: "best-match",
  viewMode: "grid", // "grid" | "list"
};

export function resetGuildBoardFilters() {
  clearStaleFilterStorage();
  guildUiState.search = "";
  guildUiState.category = "All";
  guildUiState.sort = "best-match";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Determine RPG rarity tier from hero level.
 * Levels 1-2: Common | Level 3: Rare | Levels 4-5: Epic | Level 6+: Legendary
 */
export function getRarityForLevel(level) {
  if (level >= 6) {
    return { key: "legendary", label: "Legendary" };
  }
  if (level >= 4) {
    return { key: "epic", label: "Epic" };
  }
  if (level === 3) {
    return { key: "rare", label: "Rare" };
  }
  return { key: "common", label: "Common" };
}

/**
 * Compute compatibility score for "Best match" sorting relative to active hero.
 */
function computeMatchScore(candidate, activeHero) {
  if (!activeHero || candidate.id === activeHero.id) {
    return candidate.xp || 0;
  }

  const myOffers = getHeroOfferNames(activeHero);
  const myWants = getHeroWantNames(activeHero);
  const theirOffers = getHeroOfferNames(candidate);
  const theirWants = getHeroWantNames(candidate);

  const theyTeachMe = theirOffers.some((o) =>
    myWants.some((w) => skillsMatch(o, w))
  );
  const iTeachThem = myOffers.some((o) =>
    theirWants.some((w) => skillsMatch(o, w))
  );

  let score = 0;
  if (theyTeachMe && iTeachThem) score += 2000; // Mutual direct swap
  else if (theyTeachMe || iTeachThem) score += 900; // One-way loop partner

  // Category synergy bonus
  const myWantCats = new Set(
    (activeHero.wantedSkills || []).map((s) => normalizeSkillCategory(s.category))
  );
  const theirOfferCats = (candidate.offeredSkills || []).map((s) =>
    normalizeSkillCategory(s.category)
  );
  if (theirOfferCats.some((c) => myWantCats.has(c))) {
    score += 250;
  }

  return score + (candidate.xp || 0) * 0.01;
}

function getHeroCreationOrder(hero, indexInList) {
  if (hero.createdAt) {
    const t = Date.parse(hero.createdAt);
    if (!Number.isNaN(t)) return t;
  }
  const match = /^hero-(\d{10,})$/.exec(hero.id || "");
  if (match) return Number(match[1]);
  // Seeded heroes maintain deterministic recency from list order
  return 100000 - indexInList;
}

/**
 * Categories live on each skill (offeredSkills & wantedSkills), not on the hero itself.
 * A hero matches a category if ANY offered OR wanted skill matches case-insensitively.
 */
export function matchesCategoryFilter(hero, category) {
  const target = String(category ?? "All").trim();
  if (!target || target.toLowerCase() === "all") return true;

  const offered = Array.isArray(hero.offeredSkills) ? hero.offeredSkills : [];
  const wanted = Array.isArray(hero.wantedSkills) ? hero.wantedSkills : [];
  return (
    offered.some((s) => categoriesMatch(s?.category, target)) ||
    wanted.some((s) => categoriesMatch(s?.category, target))
  );
}

export function filterHeroesByCategory(indexedHeroes, category) {
  return indexedHeroes.filter(({ hero }) => matchesCategoryFilter(hero, category));
}

export function filterHeroesBySearch(indexedHeroes, searchText) {
  const query = String(searchText ?? "").trim().toLowerCase();
  if (!query) return indexedHeroes;

  return indexedHeroes.filter(({ hero }) => {
    const skillText = [
      ...(hero.offeredSkills || []).map((s) => `${s.name} ${s.category}`),
      ...(hero.wantedSkills || []).map((s) => `${s.name} ${s.category}`),
    ].join(" ");

    const haystack = [
      hero.name,
      hero.heroClass,
      hero.department,
      hero.university,
      hero.bio,
      skillText,
    ]
      .join(" ")
      .toLowerCase();

    return haystack.includes(query);
  });
}

export function sortIndexedHeroes(indexedHeroes, sortKey, activeHero) {
  return [...indexedHeroes].sort((a, b) => {
    if (sortKey === "best-match") {
      return computeMatchScore(b.hero, activeHero) - computeMatchScore(a.hero, activeHero);
    }
    if (sortKey === "highest-level") {
      return (b.hero.xp || 0) - (a.hero.xp || 0);
    }
    if (sortKey === "newest") {
      return getHeroCreationOrder(b.hero, b.idx) - getHeroCreationOrder(a.hero, a.idx);
    }
    return 0;
  });
}

function renderSkillChip(skill, kind) {
  const canonicalCat = normalizeSkillCategory(skill.category);
  const catMeta = CATEGORY_META[canonicalCat] || CATEGORY_META.Other;
  return `
    <span
      class="skill-chip ${kind === "offer" ? "chip-offer" : "chip-want"}"
      style="--chip-accent: ${catMeta.color};"
      title="${escapeHtml(canonicalCat)} · ${escapeHtml(skill.level)}"
    >
      <span class="chip-name">${escapeHtml(skill.name)}</span>
      <span class="chip-level">${escapeHtml(skill.level)}</span>
    </span>
  `;
}

/**
 * Render category filter pills dynamically from SKILL_CATEGORIES with hero counts.
 */
function renderCategoryPills(heroes) {
  const container = document.getElementById("guild-category-filters");
  if (!container) return;

  const categories = ["All", ...SKILL_CATEGORIES];
  container.innerHTML = categories
    .map((cat) => {
      const count =
        cat === "All"
          ? heroes.length
          : heroes.filter((h) => matchesCategoryFilter(h, cat)).length;
      const isActive = categoriesMatch(guildUiState.category, cat);
      return `
        <button
          type="button"
          class="category-pill ${isActive ? "is-active" : ""}"
          data-guild-category="${escapeHtml(cat)}"
          role="tab"
          aria-selected="${isActive ? "true" : "false"}"
        >
          ${escapeHtml(cat)} (${count})
        </button>
      `;
    })
    .join("");
}

/**
 * Render the filtered & sorted Guild Board hero cards.
 */
function renderGuildHeroCards(filteredItems, { totalCount, activeHero, currentId }) {
  const countEl = document.getElementById("guild-result-count");
  if (countEl) {
    const catNote =
      guildUiState.category && guildUiState.category !== "All"
        ? ` in ${guildUiState.category}`
        : "";
    countEl.textContent = `Showing ${filteredItems.length} of ${totalCount} guild heroes${catNote} · Rarity reflects hero level`;
  }

  const gridEl = document.getElementById("guild-heroes-grid");
  if (!gridEl) return;

  gridEl.className =
    guildUiState.viewMode === "list" ? "heroes-list-layout" : "heroes-grid";

  if (filteredItems.length === 0) {
    gridEl.innerHTML = `
      <div class="glass-panel friendly-empty-state" style="grid-column: 1 / -1;">
        <div class="empty-lantern" aria-hidden="true">🏮</div>
        <h3>No Guild Heroes Matched Your Scroll</h3>
        <p>
          We couldn't find a campus hero matching "${escapeHtml(guildUiState.search || guildUiState.category)}".
          Try clearing the search or exploring all skill categories.
        </p>
        <button type="button" class="btn btn-gold btn-sm" id="clear-guild-filters">
          Reset Search &amp; Filters
        </button>
      </div>
    `;
    return;
  }

  gridEl.innerHTML = filteredItems
    .map(({ hero }) => {
      const info = getLevelInfo(hero.xp);
      const rarity = getRarityForLevel(info.level);
      const classMeta = HERO_CLASSES[hero.heroClass] || HERO_CLASSES.Scholar;
      const isSelf = hero.id === currentId;

      const theirOffers = getHeroOfferNames(hero);
      const theirWants = getHeroWantNames(hero);
      const myOffers = activeHero ? getHeroOfferNames(activeHero) : [];
      const myWants = activeHero ? getHeroWantNames(activeHero) : [];

      const isMutual =
        !isSelf &&
        activeHero &&
        theirOffers.some((o) => myWants.some((w) => skillsMatch(o, w))) &&
        myOffers.some((o) => theirWants.some((w) => skillsMatch(o, w)));

      const offeredChips =
        (hero.offeredSkills || []).length > 0
          ? hero.offeredSkills.map((s) => renderSkillChip(s, "offer")).join("")
          : `<span class="muted-meta" style="font-size:12px;">No abilities listed yet</span>`;
      const wantedChips =
        (hero.wantedSkills || []).length > 0
          ? hero.wantedSkills.map((s) => renderSkillChip(s, "want")).join("")
          : `<span class="muted-meta" style="font-size:12px;">No wanted skills listed yet</span>`;

      return `
        <article
          class="glass-panel guild-hero-card rarity-${rarity.key} ${isSelf ? "is-self" : ""} ${
            guildUiState.viewMode === "list" ? "is-list-card" : ""
          }"
          data-tilt-card="true"
        >
          <div class="guild-card-header">
            <div class="hero-card-top">
              <div class="hero-avatar rarity-avatar-${rarity.key}" aria-hidden="true">
                ${escapeHtml(hero.avatar)}
              </div>
              <div class="hero-identity">
                <div class="hero-name-row">
                  <h3 class="hero-name" title="${escapeHtml(hero.name)}">${escapeHtml(hero.name)}</h3>
                  <span class="hero-level-tag">LV.${info.level}</span>
                </div>
                <p class="hero-meta-line">
                  <span class="inline-class-icon">${classMeta.iconSvg}</span>
                  <span>${escapeHtml(hero.heroClass)}</span>
                  <span aria-hidden="true">·</span>
                  <span class="rarity-label rarity-text-${rarity.key}">${rarity.label}</span>
                  ${isMutual ? `<span aria-hidden="true">·</span><span class="mutual-tag">Mutual Match</span>` : ""}
                </p>
                <p class="hero-meta-line">
                  ${escapeHtml(hero.department)} · Sem ${hero.semester}${
                    hero.heroesTaught > 0
                      ? ` · <span style="color:var(--emerald-bright);">Taught ${hero.heroesTaught}</span>`
                      : ""
                  }
                </p>
              </div>
            </div>
            <p class="hero-bio">${escapeHtml(hero.bio)}</p>
          </div>

          <div class="guild-card-skills">
            <div class="chip-group">
              <span class="chip-group-label">Abilities (Offers)</span>
              <div class="chip-wrap">${offeredChips}</div>
            </div>
            <div class="chip-group">
              <span class="chip-group-label">Quests (Wants)</span>
              <div class="chip-wrap">${wantedChips}</div>
            </div>
          </div>

          <div class="guild-card-footer">
            <div class="xp-bar-wrap">
              <div class="xp-bar-label">
                <span>${escapeHtml(info.rankTitle)} · ${escapeHtml(hero.university || "Campus Guild")}</span>
                <span>${info.totalXp} XP</span>
              </div>
              <div class="xp-track" aria-hidden="true">
                <div class="xp-fill" style="width: ${info.progressPct}%"></div>
              </div>
            </div>

            <div class="hero-card-actions">
              <button type="button" class="btn btn-outline btn-sm" data-inspect-hero="${escapeHtml(hero.id)}">
                Inspect
              </button>
              ${
                isSelf
                  ? `<button type="button" class="btn btn-emerald btn-sm" data-nav="hero">Your Hero</button>`
                  : `<button type="button" class="btn btn-gold btn-sm" data-propose-hero="${escapeHtml(hero.id)}">Send Quest Invite</button>`
              }
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

/**
 * Render the Guild Board view: toolbar states, category->search->sort pipeline, and cards.
 */
export function renderGuildBoardPage() {
  const heroes = getHeroes();
  const activeHero = getCurrentHero();
  const currentId = getCurrentHeroId();

  // Ensure selected category always matches a valid canonical option or "All"
  if (
    guildUiState.category !== "All" &&
    !SKILL_CATEGORIES.some((c) => categoriesMatch(c, guildUiState.category))
  ) {
    guildUiState.category = "All";
  }

  renderCategoryPills(heroes);

  const searchInput = document.getElementById("guild-search");
  if (searchInput instanceof HTMLInputElement && searchInput.value !== guildUiState.search) {
    searchInput.value = guildUiState.search;
  }

  const sortSelect = document.getElementById("guild-sort");
  if (sortSelect instanceof HTMLSelectElement) {
    sortSelect.value = guildUiState.sort;
  }

  document.querySelectorAll("[data-guild-view]").forEach((btn) => {
    const mode = btn.getAttribute("data-guild-view");
    btn.classList.toggle("is-active", mode === guildUiState.viewMode);
    btn.setAttribute("aria-pressed", mode === guildUiState.viewMode ? "true" : "false");
  });

  const indexedHeroes = heroes.map((hero, idx) => ({ hero, idx }));

  // 1) Category filter -> 2) Search filter (no-op if empty) -> 3) Sort -> 4) Pass to render
  const categoryFiltered = filterHeroesByCategory(indexedHeroes, guildUiState.category);
  const searchFiltered = filterHeroesBySearch(categoryFiltered, guildUiState.search);
  const sortedResults = sortIndexedHeroes(searchFiltered, guildUiState.sort, activeHero);

  renderGuildHeroCards(sortedResults, {
    totalCount: heroes.length,
    activeHero,
    currentId,
  });
}

/**
 * Handle delegated clicks & inputs for Guild Board.
 */
export function handleGuildBoardClick(target) {
  const catBtn = target.closest("[data-guild-category]");
  if (catBtn) {
    const rawCat = catBtn.getAttribute("data-guild-category") || "All";
    guildUiState.category =
      rawCat.trim().toLowerCase() === "all"
        ? "All"
        : normalizeSkillCategory(rawCat, "All");
    renderGuildBoardPage();
    return true;
  }

  const viewBtn = target.closest("[data-guild-view]");
  if (viewBtn) {
    guildUiState.viewMode = viewBtn.getAttribute("data-guild-view") || "grid";
    renderGuildBoardPage();
    return true;
  }

  if (target.closest("#clear-guild-filters")) {
    resetGuildBoardFilters();
    renderGuildBoardPage();
    return true;
  }

  return false;
}

export function setGuildSearch(value) {
  guildUiState.search = value;
  renderGuildBoardPage();
}

export function setGuildSort(value) {
  guildUiState.sort = value;
  renderGuildBoardPage();
}

/**
 * Attach smooth 3D pointer tilt on Guild Board hero cards.
 */
export function initGuildCardTilt() {
  const grid = document.getElementById("guild-heroes-grid");
  if (!grid) return;

  grid.addEventListener("pointermove", (event) => {
    if (getReduceEffects()) return;
    const card =
      event.target instanceof Element ? event.target.closest("[data-tilt-card]") : null;
    if (!(card instanceof HTMLElement)) return;
    if (guildUiState.viewMode === "list") return;

    const rect = card.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    const rotateY = (x * 8).toFixed(2);
    const rotateX = (-y * 8).toFixed(2);

    card.style.transform = `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-3px)`;
  });

  grid.addEventListener(
    "pointerleave",
    (event) => {
      const card =
        event.target instanceof Element ? event.target.closest("[data-tilt-card]") : null;
      if (card instanceof HTMLElement) {
        card.style.transform = "";
      }
    },
    true
  );

  grid.addEventListener("pointerout", (event) => {
    const card =
      event.target instanceof Element ? event.target.closest("[data-tilt-card]") : null;
    if (card instanceof HTMLElement && !card.contains(event.relatedTarget)) {
      card.style.transform = "";
    }
  });
}
