/**
 * SkillQuest — Main SPA Controller
 * Handles view navigation, particle sparks, Guild Board, Quest Finder,
 * Quest Log, Interactive World Map, Hero Creation/Switching, and Modals.
 */

import {
  AVATAR_OPTIONS,
  CAMPUS_REALMS,
  CATEGORY_META,
  SKILL_CATEGORIES,
  getLevelInfo,
} from "./data.js";
import {
  addQuest,
  getCurrentHero,
  getHeroes,
  getIncomingInvites,
  getQuests,
  initStorage,
  resetDemoWorld,
  updateQuest,
} from "./storage.js";
import {
  findDirectMatches,
  findGroupClasses,
  findThreePersonLoops,
} from "./matcher.js";
import {
  handleMyHeroClick,
  handleMyHeroSubmit,
  renderMyHeroPage,
} from "./hero-view.js";
import {
  handleGuildBoardClick,
  initGuildCardTilt,
  renderGuildBoardPage,
  resetGuildBoardFilters,
  setGuildSearch,
  setGuildSort,
} from "./guild-board.js";
import {
  handleQuestStarterClick,
  renderHomeRecommendedQuests,
  renderQuestFinderPage,
} from "./matching.js";
import {
  grantXpWithFeedback,
  handleExchangeClick,
  handleExchangeSubmit,
  renderQuestLogPage,
} from "./exchange.js";
import {
  focusWorldMapCategory,
  getReduceEffects,
  mountHomeIslandScene,
  mountWorldMapScene,
  nudgeWorldMapCamera,
  onReduceEffectsChange,
  playQuestLaunch3D,
  resetWorldMapCamera,
  setHomeHero3DActive,
  setReduceEffects,
  setWorldMap3DActive,
  syncReduceEffectsDom,
} from "./three-world.js";
import {
  isSoundEnabled,
  playUiSound,
  setSoundEnabled,
  syncSoundToggleDom,
} from "./sound.js";
import {
  openOnboardingTutorial,
  shouldShowOnboardingTutorial,
} from "./tutorial.js";
import {
  cleanText,
  clearFormErrors,
  showFormError,
} from "./validation.js";

/* ==========================================================================
   Application UI State
   ========================================================================== */

const uiState = {
  activeView: "home",
  finderTab: "duo",
  finderFocus: "",
  logTab: "active",
  notifOpen: false,
  selectedRealmId: CAMPUS_REALMS[0].id,
  selectedCategory: SKILL_CATEGORIES[0],
  selectedAvatar: AVATAR_OPTIONS[0].glyph,
  selectedClass: "Coder",
  home3DMounted: false,
  map3DMounted: false,
  map3DHeroSignature: "",
  mapUsing2DFallback: false,
};

/* ==========================================================================
   Safe HTML Escaping & Helpers
   ========================================================================== */

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getHeroById(heroes, id) {
  return heroes.find((h) => h.id === id) || null;
}

function showToast(message, variant = "emerald") {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast ${variant === "gold" ? "toast-gold" : ""}`;
  toast.textContent = message;
  container.appendChild(toast);

  window.setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(6px)";
    toast.style.transition = "opacity 200ms ease, transform 200ms ease";
    window.setTimeout(() => toast.remove(), 220);
  }, 3400);
}

/* ==========================================================================
   Ambient Particle Sparks Canvas
   ========================================================================== */

function initParticles() {
  const canvas = document.getElementById("particle-canvas");
  if (!(canvas instanceof HTMLCanvasElement)) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let width = (canvas.width = window.innerWidth);
  let height = (canvas.height = window.innerHeight);

  const colors = [
    "rgba(251, 191, 36, 0.55)",
    "rgba(16, 185, 129, 0.50)",
    "rgba(167, 139, 250, 0.45)",
  ];

  const particleCount = Math.min(48, Math.max(22, Math.floor(width / 32)));
  const sparks = Array.from({ length: particleCount }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    r: Math.random() * 1.9 + 0.8,
    vx: (Math.random() - 0.5) * 0.28,
    vy: -(Math.random() * 0.42 + 0.14),
    alpha: Math.random() * 0.6 + 0.25,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));

  window.addEventListener("resize", () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  });

  let rafId = 0;

  function animate() {
    if (getReduceEffects()) {
      rafId = 0;
      ctx.clearRect(0, 0, width, height);
      return;
    }

    ctx.clearRect(0, 0, width, height);
    for (const p of sparks) {
      p.x += p.vx;
      p.y += p.vy;

      if (p.y < -10) {
        p.y = height + 10;
        p.x = Math.random() * width;
      }
      if (p.x < -10) p.x = width + 10;
      if (p.x > width + 10) p.x = -10;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.alpha;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    rafId = window.requestAnimationFrame(animate);
  }

  onReduceEffectsChange((reduced) => {
    if (reduced && rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
      ctx.clearRect(0, 0, width, height);
    } else if (!reduced && !rafId) {
      rafId = window.requestAnimationFrame(animate);
    }
  });

  if (!getReduceEffects()) {
    rafId = window.requestAnimationFrame(animate);
  }
}

/* ==========================================================================
   Navigation & Routing
   ========================================================================== */

function navigateTo(viewName) {
  const validViews = ["home", "guild", "finder", "log", "map", "hero"];
  const target = validViews.includes(viewName) ? viewName : "home";
  uiState.activeView = target;

  document.querySelectorAll(".view-section").forEach((section) => {
    const isMatch = section.getAttribute("data-view") === target;
    if (section instanceof HTMLElement) {
      section.hidden = !isMatch;
    }
    section.classList.toggle("is-active", isMatch);
  });

  document.querySelectorAll("[data-nav]").forEach((el) => {
    if (el.classList.contains("nav-link") || el.classList.contains("mobile-nav-link")) {
      el.classList.toggle("is-active", el.getAttribute("data-nav") === target);
    }
  });

  setHomeHero3DActive(target === "home");
  setWorldMap3DActive(target === "map");

  closeMobileDrawer();
  renderCurrentView();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function closeMobileDrawer() {
  const drawer = document.getElementById("mobile-drawer");
  const btn = document.getElementById("mobile-menu-btn");
  if (drawer && btn) {
    drawer.hidden = true;
    btn.setAttribute("aria-expanded", "false");
  }
}

function closeNotifDropdown() {
  uiState.notifOpen = false;
  const dropdown = document.getElementById("notif-dropdown");
  const btn = document.getElementById("notif-bell-btn");
  if (dropdown) dropdown.hidden = true;
  if (btn) btn.setAttribute("aria-expanded", "false");
}

function renderNotificationBell() {
  const countEl = document.getElementById("notif-bell-count");
  const dropdown = document.getElementById("notif-dropdown");
  const btn = document.getElementById("notif-bell-btn");
  if (!countEl || !dropdown || !btn) return;

  const activeHero = getCurrentHero();
  const heroes = getHeroes();
  const invites = activeHero ? getIncomingInvites(activeHero.id) : [];

  if (invites.length > 0) {
    countEl.hidden = false;
    countEl.textContent = String(invites.length);
    btn.classList.add("has-unread");
  } else {
    countEl.hidden = true;
    countEl.textContent = "0";
    btn.classList.remove("has-unread");
  }

  dropdown.hidden = !uiState.notifOpen;
  btn.setAttribute("aria-expanded", String(uiState.notifOpen));

  if (!activeHero) {
    dropdown.innerHTML = `
      <div class="notif-header">Incoming Invites</div>
      <div class="notif-empty">
        <p class="muted-meta" style="margin:0 0 10px;">Create your hero or log in to see incoming quest invites.</p>
        <button type="button" class="btn btn-gold btn-xs" data-nav="hero">Create Your Hero</button>
      </div>
    `;
    return;
  }

  if (invites.length === 0) {
    dropdown.innerHTML = `
      <div class="notif-header">Incoming Invites</div>
      <div class="notif-empty">
        <p class="muted-meta" style="margin:0 0 10px;">All caught up — no pending invites for ${escapeHtml(activeHero.name.split(" ")[0])}.</p>
        <button type="button" class="btn btn-outline btn-xs" data-nav="finder">Explore Quest Finder</button>
      </div>
    `;
    return;
  }

  dropdown.innerHTML = `
    <div class="notif-header">
      <span>Incoming Invites (${invites.length})</span>
      <button type="button" class="btn btn-outline btn-xs" data-nav="log">Open Board</button>
    </div>
    <div class="notif-list">
      ${invites
        .map((q) => {
          const modeIcon = q.mode === "party" ? "🔄" : q.mode === "guild" ? "🏛️" : "⚔️";
          const mePart = (q.participants || []).find((p) => p.heroId === activeHero.id);
          const others = (q.participants || [])
            .filter((p) => p.heroId !== activeHero.id)
            .map((p) => getHeroById(heroes, p.heroId)?.name.split(" ")[0] || "Hero")
            .join(", ");

          return `
            <div class="notif-item">
              <div class="notif-item-title">
                <span aria-hidden="true">${modeIcon}</span> ${escapeHtml(q.title)}
              </div>
              <div class="muted-meta" style="font-size:12px;">
                From ${escapeHtml(others || "Guild Hero")}
                ${mePart && mePart.skillLearned ? ` · Learn ${escapeHtml(mePart.skillLearned)}` : ""}
              </div>
              <div class="notif-item-actions">
                <button
                  type="button"
                  class="btn btn-emerald btn-xs"
                  data-part-respond="${escapeHtml(q.id)}|${escapeHtml(activeHero.id)}|accepted"
                >
                  Accept (+25 XP)
                </button>
                <button
                  type="button"
                  class="btn btn-danger btn-xs"
                  data-part-respond="${escapeHtml(q.id)}|${escapeHtml(activeHero.id)}|rejected"
                >
                  Reject
                </button>
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function updateHeaderAction() {
  const btn = document.getElementById("nav-hero-action");
  if (!btn) return;
  const activeHero = getCurrentHero();
  if (activeHero) {
    const info = getLevelInfo(activeHero.xp);
    btn.textContent = `${activeHero.avatar} Lv.${info.level} ${activeHero.name.split(" ")[0]}`;
  } else {
    btn.textContent = "Create Your Hero";
  }
}

function renderCurrentView() {
  updateHeaderAction();
  renderNotificationBell();
  switch (uiState.activeView) {
    case "home":
      renderHomeView();
      break;
    case "guild":
      renderGuildBoard();
      break;
    case "finder":
      renderQuestFinder();
      break;
    case "log":
      renderQuestLog();
      break;
    case "map":
      renderWorldMap();
      break;
    case "hero":
      renderMyHeroView();
      break;
  }
}

/* ==========================================================================
   VIEW 1: HOME
   ========================================================================== */

function renderHomeView() {
  const heroes = getHeroes();
  const quests = getQuests();
  const direct = findDirectMatches(heroes);
  const loops = findThreePersonLoops(heroes);
  const groups = findGroupClasses(heroes);

  if (!uiState.home3DMounted) {
    const homeWrap = document.getElementById("home-3d-wrap");
    if (homeWrap) {
      mountHomeIslandScene(homeWrap);
      uiState.home3DMounted = true;
    }
  }
  setHomeHero3DActive(true);

  const metricsEl = document.getElementById("home-metrics");
  if (metricsEl) {
    metricsEl.innerHTML = `
      <div class="metric-box">
        <span class="metric-value">${heroes.length}</span>
        <span class="metric-label">Campus Heroes</span>
      </div>
      <div class="metric-box">
        <span class="metric-value">${direct.length}</span>
        <span class="metric-label">Direct Swaps</span>
      </div>
      <div class="metric-box">
        <span class="metric-value">${loops.length}</span>
        <span class="metric-label">3-Way Loops</span>
      </div>
      <div class="metric-box">
        <span class="metric-value">${groups.length + quests.filter((q) => q.status === "completed").length}</span>
        <span class="metric-label">Group &amp; Cleared Quests</span>
      </div>
    `;
  }

  const featuredEl = document.getElementById("home-featured-matches");
  if (!featuredEl) return;

  const topDirect = direct[0];
  const topLoop = loops[0];
  const topGroup = groups[0];

  const cards = [];

  if (topDirect) {
    cards.push(`
      <article class="glass-panel step-card">
        <span class="pixel-badge badge-emerald">Direct 1-on-1 Swap</span>
        <h3>${escapeHtml(topDirect.heroA.name)} &harr; ${escapeHtml(topDirect.heroB.name)}</h3>
        <p>
          <strong>${escapeHtml(topDirect.heroA.name)}</strong> offers ${escapeHtml(topDirect.heroA.offers)} and wants
          ${escapeHtml(topDirect.heroA.wants)}. <strong>${escapeHtml(topDirect.heroB.name)}</strong> offers the exact inverse!
        </p>
        <div style="margin-top: 16px;">
          <button type="button" class="btn btn-outline btn-sm" data-open-finder="duo">Inspect Swap</button>
        </div>
      </article>
    `);
  }

  if (topLoop) {
    const [x, y, z] = topLoop.heroes;
    cards.push(`
      <article class="glass-panel step-card">
        <span class="pixel-badge badge-gold">3-Person Loop</span>
        <h3>${escapeHtml(x.name.split(" ")[0])} &rarr; ${escapeHtml(y.name.split(" ")[0])} &rarr; ${escapeHtml(z.name.split(" ")[0])}</h3>
        <p>
          ${escapeHtml(x.offers)} &rarr; ${escapeHtml(y.offers)} &rarr; ${escapeHtml(z.offers)} circular triad. Every hero teaches one skill and learns another.
        </p>
        <div style="margin-top: 16px;">
          <button type="button" class="btn btn-outline btn-sm" data-open-finder="party">Inspect Loop</button>
        </div>
      </article>
    `);
  }

  if (topGroup) {
    cards.push(`
      <article class="glass-panel step-card">
        <span class="pixel-badge badge-purple">Group Guild Class</span>
        <h3>${escapeHtml(topGroup.skillName)}</h3>
        <p>
          ${topGroup.learners.length} campus heroes want to learn this ability, mentored by
          <strong>${escapeHtml(topGroup.mentors.map((m) => m.name).join(" & "))}</strong>.
        </p>
        <div style="margin-top: 16px;">
          <button type="button" class="btn btn-outline btn-sm" data-open-finder="classes">View Group Class</button>
        </div>
      </article>
    `);
  }

  featuredEl.innerHTML = cards.join("");
  renderHomeRecommendedQuests();
}

/* ==========================================================================
   VIEW 2: GUILD BOARD
   ========================================================================== */

function renderGuildBoard() {
  renderGuildBoardPage();
}

/* ==========================================================================
   VIEW 3: QUEST FINDER
   ========================================================================== */

function renderQuestFinder() {
  renderQuestFinderPage({
    get tab() {
      return uiState.finderTab;
    },
    set tab(v) {
      uiState.finderTab = v;
    },
    get focusHeroId() {
      return uiState.finderFocus;
    },
    set focusHeroId(v) {
      uiState.finderFocus = v;
    },
  });
}

/* ==========================================================================
   VIEW 4: QUEST LOG
   ========================================================================== */

function renderQuestLog() {
  renderQuestLogPage();
}

/* ==========================================================================
   VIEW 5: WORLD MAP (3D Skill-Category Archipelago + Graceful 2D Fallback)
   ========================================================================== */

function getHeroCategory(hero) {
  const cat = hero?.offeredSkills?.[0]?.category;
  return SKILL_CATEGORIES.includes(cat) ? cat : "Other";
}

function getHeroesForRealm(heroes, realm) {
  return heroes.filter((h) => realm.departments.includes(h.department));
}

function renderWorldMap2DFallback(heroes) {
  const fallbackEl = document.getElementById("map-2d-fallback");
  const mount3dEl = document.getElementById("map-3d-mount");
  const hintEl = document.getElementById("map-controls-hint");
  if (!fallbackEl) return;

  if (mount3dEl) mount3dEl.hidden = true;
  if (hintEl) hintEl.hidden = true;
  fallbackEl.hidden = false;

  const selectedRealm =
    CAMPUS_REALMS.find((r) => r.id === uiState.selectedRealmId) || CAMPUS_REALMS[0];

  const leyLines = `
    <svg class="map-svg-bg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <radialGradient id="mapGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="rgba(167, 139, 250, 0.25)" />
          <stop offset="100%" stop-color="rgba(16, 185, 129, 0)" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="48" r="34" fill="url(#mapGlow)" />
      <g stroke="rgba(251, 191, 36, 0.25)" stroke-width="0.45" stroke-dasharray="1.5 1.5" fill="none">
        <line x1="22" y1="26" x2="50" y2="48" />
        <line x1="75" y1="25" x2="50" y2="48" />
        <line x1="78" y1="72" x2="50" y2="48" />
        <line x1="23" y1="73" x2="50" y2="48" />
        <line x1="22" y1="26" x2="75" y2="25" />
        <line x1="23" y1="73" x2="78" y2="72" />
      </g>
    </svg>
  `;

  const nodesHtml = CAMPUS_REALMS.map((realm) => {
    const realmHeroes = getHeroesForRealm(heroes, realm);
    const isSelected = realm.id === selectedRealm.id;
    return `
      <button
        type="button"
        class="realm-node ${isSelected ? "is-selected" : ""}"
        style="left: ${realm.x}%; top: ${realm.y}%;"
        data-select-realm="${escapeHtml(realm.id)}"
      >
        <span class="realm-node-icon" aria-hidden="true">${realm.icon}</span>
        <span class="realm-node-title">${escapeHtml(realm.name)}</span>
        <span class="realm-node-count">${realmHeroes.length} Heroes</span>
      </button>
    `;
  }).join("");

  fallbackEl.innerHTML = leyLines + nodesHtml;
}

function renderWorldMapInspector(heroes) {
  const inspectorEl = document.getElementById("map-inspector");
  if (!inspectorEl) return;

  const selectedCat = uiState.selectedCategory || SKILL_CATEGORIES[0];
  const catMeta = CATEGORY_META[selectedCat] || { color: "#a78bfa", short: selectedCat };
  const stationed = heroes.filter((h) => getHeroCategory(h) === selectedCat);

  const catPillsHtml = SKILL_CATEGORIES.map((cat) => {
    const count = heroes.filter((h) => getHeroCategory(h) === cat).length;
    const isActive = cat === selectedCat;
    return `
      <button
        type="button"
        class="map-cat-pill ${isActive ? "is-active" : ""}"
        data-select-map-category="${escapeHtml(cat)}"
      >
        ${escapeHtml(cat)} (${count})
      </button>
    `;
  }).join("");

  inspectorEl.innerHTML = `
    <div>
      <span class="pixel-badge badge-gold">Skill Region</span>
      <h2 style="margin:12px 0 8px; font-size:15px; line-height:1.5; color:${escapeHtml(catMeta.color)};">
        ${escapeHtml(selectedCat)} Island
      </h2>
      <p style="margin:0; font-size:13px; color:var(--text-secondary);">
        Select any skill-category island below or click a glowing hero pillar on the 3D map to inspect skills and send a Quest Invite.
      </p>
      <div class="map-category-pills">${catPillsHtml}</div>
    </div>

    <div class="divider-line" style="margin:4px 0;"></div>

    <div>
      <h3 style="margin:0 0 12px; font-size:14px; color:var(--emerald-bright);">
        Heroes in ${escapeHtml(selectedCat)} (${stationed.length})
      </h3>
      <div class="realm-hero-list">
        ${
          stationed.length === 0
            ? `<div class="friendly-empty-state" style="padding:20px 12px;">
                 <div class="empty-lantern" aria-hidden="true">🏝️</div>
                 <p class="muted-meta">No heroes currently stationed on this island.</p>
                 <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:center;">
                   <button type="button" class="btn btn-gold btn-xs" data-nav="hero">Create Hero Here</button>
                   <button type="button" class="btn btn-outline btn-xs" id="map-reset-camera-btn">Reset View</button>
                 </div>
               </div>`
            : stationed
                .map((h) => {
                  const info = getLevelInfo(h.xp);
                  return `
                    <div class="realm-hero-item">
                      <div style="min-width:0;">
                        <div style="font-weight:600; font-size:13.5px;">
                          ${escapeHtml(h.avatar)} ${escapeHtml(h.name)}
                          <span style="color:var(--gold); font-size:11px;">Lv.${info.level}</span>
                        </div>
                        <div class="muted-meta" style="font-size:12px;">
                          Offers: ${escapeHtml(h.offers || "None yet")} · Wants: ${escapeHtml(h.wants || "None yet")}
                        </div>
                      </div>
                      <div style="display:flex; gap:6px; flex-shrink:0;">
                        <button
                          type="button"
                          class="btn btn-outline btn-xs"
                          data-inspect-hero="${escapeHtml(h.id)}"
                        >
                          Profile
                        </button>
                        <button
                          type="button"
                          class="btn btn-gold btn-xs"
                          data-propose-hero="${escapeHtml(h.id)}"
                        >
                          Invite
                        </button>
                      </div>
                    </div>
                  `;
                })
                .join("")
        }
      </div>
    </div>
  `;
}

function renderWorldMap() {
  const heroes = getHeroes();
  const mount3dEl = document.getElementById("map-3d-mount");
  const tooltipEl = document.getElementById("map-3d-tooltip");
  const fallbackEl = document.getElementById("map-2d-fallback");
  const hintEl = document.getElementById("map-controls-hint");
  if (!mount3dEl) return;

  const signature = heroes.map((h) => `${h.id}:${getHeroCategory(h)}:${h.xp}`).join("|");

  if (!uiState.mapUsing2DFallback && (!uiState.map3DMounted || uiState.map3DHeroSignature !== signature)) {
    if (fallbackEl) fallbackEl.hidden = true;
    mount3dEl.hidden = false;
    if (hintEl) hintEl.hidden = false;

    const controller = mountWorldMapScene(mount3dEl, {
      heroes,
      selectedCategory: uiState.selectedCategory,
      onHoverHero: (hero, category, x, y) => {
        if (!tooltipEl) return;
        if (!hero) {
          tooltipEl.hidden = true;
          return;
        }
        const info = getLevelInfo(hero.xp);
        tooltipEl.hidden = false;
        tooltipEl.style.left = `${Math.max(12, Math.min(mount3dEl.clientWidth - 220, x))}px`;
        tooltipEl.style.top = `${Math.max(76, y)}px`;
        tooltipEl.innerHTML = `
          <div style="font-weight:600; color:var(--text-primary); margin-bottom:2px;">
            ${escapeHtml(hero.avatar)} ${escapeHtml(hero.name)} <span style="color:var(--gold);">Lv.${info.level}</span>
          </div>
          <div class="muted-meta" style="font-size:11px; margin-bottom:4px;">
            ${escapeHtml(hero.heroClass)} · ${escapeHtml(category)} Island
          </div>
          <div style="font-size:11.5px; color:var(--emerald-bright);">Offers: ${escapeHtml(hero.offers || "None yet")}</div>
          <div style="font-size:11.5px; color:var(--gold);">Wants: ${escapeHtml(hero.wants || "None yet")}</div>
          <div style="font-size:10.5px; color:var(--violet); margin-top:4px;">Click pillar to inspect &amp; invite</div>
        `;
      },
      onSelectHero: (hero) => {
        openInspectHeroModal(hero.id);
      },
      onSelectCategory: (category) => {
        uiState.selectedCategory = category;
        renderWorldMapInspector(getHeroes());
      },
      onWebGLUnavailable: () => {
        uiState.mapUsing2DFallback = true;
        renderWorldMap2DFallback(getHeroes());
      },
    });

    if (controller) {
      uiState.map3DMounted = true;
      uiState.map3DHeroSignature = signature;
    } else {
      uiState.mapUsing2DFallback = true;
      renderWorldMap2DFallback(heroes);
    }
  } else if (uiState.mapUsing2DFallback) {
    renderWorldMap2DFallback(heroes);
  }

  setWorldMap3DActive(true);
  renderWorldMapInspector(heroes);
}

/* ==========================================================================
   VIEW 6: MY HERO (Create Hero, Login/Switch, Edit Profile & Progress)
   ========================================================================== */

function renderMyHeroView() {
  renderMyHeroPage();
}

/* ==========================================================================
   Modals (Inspect Hero, Propose Quest, Log Session, Edit Hero)
   ========================================================================== */

let lastModalTrigger = null;

function getFocusableIn(container) {
  return Array.from(
    container.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => el instanceof HTMLElement && !el.hidden && el.offsetParent !== null);
}

function openModal(title, bodyHtml) {
  const backdrop = document.getElementById("app-modal");
  const titleEl = document.getElementById("modal-title");
  const bodyEl = document.getElementById("modal-body");
  if (!backdrop || !titleEl || !bodyEl) return;

  if (backdrop.hidden && document.activeElement instanceof HTMLElement) {
    lastModalTrigger = document.activeElement;
  }

  titleEl.textContent = title;
  bodyEl.innerHTML = bodyHtml;
  backdrop.hidden = false;

  window.requestAnimationFrame(() => {
    const focusables = getFocusableIn(backdrop);
    const firstInput = focusables.find(
      (el) =>
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement
    );
    (firstInput || focusables[0])?.focus();
  });
}

function closeModal() {
  const backdrop = document.getElementById("app-modal");
  if (!backdrop || backdrop.hidden) return;
  backdrop.hidden = true;
  if (lastModalTrigger && document.contains(lastModalTrigger)) {
    lastModalTrigger.focus();
  }
  lastModalTrigger = null;
}

function openInspectHeroModal(heroId) {
  const heroes = getHeroes();
  const hero = getHeroById(heroes, heroId);
  if (!hero) return;
  const info = getLevelInfo(hero.xp);

  openModal(
    `${hero.avatar} ${hero.name}`,
    `
      <p class="muted-meta" style="margin-top:0;">
        ${escapeHtml(hero.heroClass)} · ${escapeHtml(hero.department)} · Semester ${hero.semester} · ${escapeHtml(hero.university || "Campus Guild")}
      </p>
      <p style="color:var(--text-secondary);">${escapeHtml(hero.bio)}</p>
      <div class="skill-exchange-rows" style="margin:16px 0;">
        <div class="skill-row">
          <span class="skill-label">Abilities Offered</span>
          <span class="skill-val-offer">${escapeHtml((hero.offeredSkills || []).map((s) => `${s.name} (${s.level})`).join(", ") || hero.offers || "None added yet")}</span>
        </div>
        <div class="skill-row">
          <span class="skill-label">Quests Wanted</span>
          <span class="skill-val-want">${escapeHtml((hero.wantedSkills || []).map((s) => `${s.name} (${s.level})`).join(", ") || hero.wants || "None added yet")}</span>
        </div>
        <div class="skill-row">
          <span class="skill-label">Level &amp; Rank</span>
          <span style="color:var(--gold);">Level ${info.level} · ${escapeHtml(info.rankTitle)} (${info.totalXp} XP)</span>
        </div>
        <div class="skill-row">
          <span class="skill-label">Heroes Taught</span>
          <span style="color:var(--emerald-bright);">${hero.heroesTaught || 0} Heroes</span>
        </div>
        <div class="skill-row">
          <span class="skill-label">Badges</span>
          <span>${escapeHtml((hero.badges || []).join(" · ") || "No badges earned yet")}</span>
        </div>
      </div>
      <div style="display:flex; justify-content:flex-end; gap:10px;">
        <button type="button" class="btn btn-outline btn-sm" id="modal-cancel-btn">Close</button>
        <button type="button" class="btn btn-gold btn-sm" data-propose-hero="${escapeHtml(hero.id)}">
          Send Quest Invite
        </button>
      </div>
    `
  );
}

function openProposeQuestModal(targetHeroId) {
  const heroes = getHeroes();
  const target = getHeroById(heroes, targetHeroId);
  const current = getCurrentHero();
  if (!target) return;

  if (!current) {
    closeModal();
    playUiSound("error");
    showToast("Please create your hero or log in first to send a quest invite.", "gold");
    navigateTo("hero");
    return;
  }

  if (current.id === target.id) {
    showToast("Select another campus hero to propose a quest!", "gold");
    return;
  }

  const defaultTeach = current.offers || "";
  const defaultLearn = target.offers || current.wants || "";

  openModal(
    `Send Quest Invite to ${target.name}`,
    `
      <form id="propose-quest-form" class="form-grid" style="margin-top:0;" novalidate>
        <input type="hidden" name="targetId" value="${escapeHtml(target.id)}" />
        <div class="form-field full-span">
          <label class="form-label" for="quest-title-input">Quest Title</label>
          <input
            id="quest-title-input"
            name="title"
            class="input-control"
            maxlength="80"
            value="${escapeHtml(defaultTeach && defaultLearn ? `${defaultTeach} x ${defaultLearn}` : `Skill Quest with ${target.name.split(" ")[0]}`)}"
          />
        </div>
        <div class="form-field">
          <label class="form-label" for="quest-teach-input">Skill You Teach</label>
          <input
            id="quest-teach-input"
            name="skillTaught"
            class="input-control"
            maxlength="50"
            placeholder="e.g. Python Programming"
            value="${escapeHtml(defaultTeach)}"
          />
        </div>
        <div class="form-field">
          <label class="form-label" for="quest-learn-input">Skill You Learn</label>
          <input
            id="quest-learn-input"
            name="skillLearned"
            class="input-control"
            maxlength="50"
            placeholder="e.g. Graphic Designing"
            value="${escapeHtml(defaultLearn)}"
          />
        </div>
        <div class="form-field full-span">
          <label class="form-label" for="quest-note-input">Proposal Message &amp; Study Plan</label>
          <textarea id="quest-note-input" name="notes" rows="3" class="input-control" maxlength="280">Hi ${escapeHtml(target.name.split(" ")[0])}! I'd love to team up for a skill exchange quest this week.</textarea>
        </div>
        <div class="form-field full-span" style="flex-direction:row; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-outline btn-sm" id="modal-cancel-btn">Cancel</button>
          <button type="submit" class="btn btn-gold btn-sm">Send Quest Proposal</button>
        </div>
      </form>
    `
  );
}

function openSessionNoteModal(questId) {
  const quests = getQuests();
  const quest = quests.find((q) => q.id === questId);
  if (!quest) return;

  openModal(
    "Log Study Session",
    `
      <form id="log-session-form" class="form-grid" style="margin-top:0;" novalidate>
        <input type="hidden" name="questId" value="${escapeHtml(quest.id)}" />
        <div class="form-field full-span">
          <label class="form-label" for="session-note-input">What did your party cover in this session?</label>
          <textarea id="session-note-input" name="note" rows="3" class="input-control" maxlength="280" placeholder="e.g. Practiced vector logo grids and Python list comprehensions for 45 mins."></textarea>
        </div>
        <div class="form-field full-span" style="flex-direction:row; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-outline btn-sm" id="modal-cancel-btn">Cancel</button>
          <button type="submit" class="btn btn-emerald btn-sm">Save Session Log</button>
        </div>
      </form>
    `
  );
}

/* ==========================================================================
   Global Event Delegation & Action Handlers
   ========================================================================== */

function setupEvents() {
  // Navigation clicks
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const navEl = target.closest("[data-nav]");
    if (navEl) {
      event.preventDefault();
      navigateTo(navEl.getAttribute("data-nav"));
      return;
    }

    // Open Quest Finder directly to a specific tab
    const finderShortcut = target.closest("[data-open-finder]");
    if (finderShortcut) {
      uiState.finderTab = finderShortcut.getAttribute("data-open-finder") || "duo";
      navigateTo("finder");
      return;
    }

    // Sound Toggle (Default Off)
    if (target.closest("[data-sound-toggle]")) {
      const next = !isSoundEnabled();
      setSoundEnabled(next);
      showToast(next ? "UI sound effects enabled." : "UI sound effects muted.", next ? "emerald" : "gold");
      return;
    }

    // Open Onboarding Tutorial
    if (target.closest("[data-open-tutorial]")) {
      playUiSound("click");
      openOnboardingTutorial();
      return;
    }

    // Start Your Adventure CTA -> takes user to Create Your Hero (or My Hero)
    if (target.closest("#start-adventure-btn") || target.closest("#nav-hero-action")) {
      playUiSound("click");
      navigateTo("hero");
      return;
    }

    // Reset Demo World (Works from My Hero and Footer)
    if (target.closest("#reset-demo-btn") || target.closest("[data-reset-demo]")) {
      resetDemoWorld();
      resetGuildBoardFilters();
      uiState.finderFocus = "";
      uiState.map3DHeroSignature = "";
      uiState.selectedCategory = SKILL_CATEGORIES[0];
      playUiSound("success");
      showToast("Demo data restored with 18 campus heroes. Create your hero or log in to start!", "gold");
      renderCurrentView();
      return;
    }

    // Mobile Menu Toggle
    if (target.closest("#mobile-menu-btn")) {
      const drawer = document.getElementById("mobile-drawer");
      const btn = document.getElementById("mobile-menu-btn");
      if (drawer && btn) {
        const isHidden = drawer.hidden;
        drawer.hidden = !isHidden;
        btn.setAttribute("aria-expanded", String(isHidden));
      }
      return;
    }

    // Modal close
    if (
      target.closest("#modal-close-btn") ||
      target.closest("#modal-cancel-btn") ||
      target.id === "app-modal"
    ) {
      closeModal();
      return;
    }

    // Guild Board category pills, Grid/List toggle & clear filters
    if (handleGuildBoardClick(target)) {
      return;
    }

    // Inspect / Propose Hero
    const inspectBtn = target.closest("[data-inspect-hero]");
    if (inspectBtn) {
      openInspectHeroModal(inspectBtn.getAttribute("data-inspect-hero"));
      return;
    }

    const proposeBtn = target.closest("[data-propose-hero]");
    if (proposeBtn) {
      openProposeQuestModal(proposeBtn.getAttribute("data-propose-hero"));
      return;
    }

    // Notification Bell toggle & outside-click dismissal
    if (target.closest("#notif-bell-btn")) {
      uiState.notifOpen = !uiState.notifOpen;
      renderNotificationBell();
      return;
    }

    if (!target.closest("#notif-bell-wrap") && uiState.notifOpen) {
      closeNotifDropdown();
    }

    if (target.closest("[data-nav]")) {
      closeNotifDropdown();
    }

    // Quest Finder tabs & "Start this quest" actions
    const finderTab = target.closest("[data-finder-tab]");
    if (finderTab) {
      uiState.finderTab = finderTab.getAttribute("data-finder-tab") || "duo";
      if (uiState.activeView !== "finder") {
        navigateTo("finder");
      } else {
        renderQuestFinder();
      }
      return;
    }

    if (
      handleQuestStarterClick(target, {
        showToast,
        navigateTo,
        onInviteXp: (heroId, amount, reason) =>
          grantXpWithFeedback(heroId, amount, reason, showToast),
      })
    ) {
      return;
    }

    // Shared Exchange System (Kanban Accept/Reject, Guild Class Join/Leave, Create Quest, Complete)
    if (
      handleExchangeClick(target, {
        showToast,
        openModal,
        navigateTo,
        renderCurrentView,
      })
    ) {
      closeNotifDropdown();
      return;
    }

    const sessionBtn = target.closest("[data-quest-session]");
    if (sessionBtn) {
      openSessionNoteModal(sessionBtn.getAttribute("data-quest-session"));
      return;
    }

    // World Map 2D Fallback Realm Selection, 3D Category Island Selection & Reset View
    const realmBtn = target.closest("[data-select-realm]");
    if (realmBtn) {
      uiState.selectedRealmId = realmBtn.getAttribute("data-select-realm");
      renderWorldMap2DFallback(getHeroes());
      return;
    }

    const mapCatBtn = target.closest("[data-select-map-category]");
    if (mapCatBtn) {
      const cat = mapCatBtn.getAttribute("data-select-map-category") || SKILL_CATEGORIES[0];
      uiState.selectedCategory = cat;
      focusWorldMapCategory(cat);
      renderWorldMapInspector(getHeroes());
      return;
    }

    if (target.closest("#map-reset-camera-btn")) {
      resetWorldMapCamera();
      return;
    }

    // Delegate My Hero page interactions
    if (
      handleMyHeroClick(target, {
        showToast,
        navigateTo,
        renderCurrentView,
        onSessionChange: (newHeroId) => {
          uiState.finderFocus = newHeroId || "";
        },
      })
    ) {
      return;
    }

    if (target.closest("#find-my-matches-btn")) {
      const current = getCurrentHero();
      uiState.finderFocus = current ? current.id : "";
      uiState.finderTab = "duo";
      navigateTo("finder");
    }
  });

  // Search, Sort, Perspective & Reduce Effects Inputs
  document.addEventListener("input", (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.id === "guild-search") {
      setGuildSearch(target.value);
    }
  });

  document.addEventListener("change", (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.hasAttribute("data-reduce-effects-toggle")) {
      setReduceEffects(target.checked);
      showToast(
        target.checked
          ? "Reduced effects enabled for smoother performance."
          : "Full 3D visual effects enabled.",
        target.checked ? "gold" : "emerald"
      );
      return;
    }

    if (target instanceof HTMLSelectElement) {
      if (target.id === "guild-sort") {
        setGuildSort(target.value);
      } else if (target.id === "finder-focus-select") {
        uiState.finderFocus = target.value;
        renderQuestFinder();
      }
    }
  });

  // Form Submissions (Create Hero, Propose Quest, Log Session, Edit Hero)
  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;

    if (
      handleMyHeroSubmit(form, {
        showToast,
        renderCurrentView,
        onSessionChange: (newHeroId) => {
          uiState.finderFocus = newHeroId || "";
        },
      })
    ) {
      event.preventDefault();
      return;
    }

    if (
      handleExchangeSubmit(form, {
        showToast,
        closeModal,
        navigateTo,
        renderCurrentView,
        setLogTab: (tab) => {
          uiState.logTab = tab;
        },
      })
    ) {
      event.preventDefault();
      return;
    }

    if (form.id === "propose-quest-form") {
      event.preventDefault();
      clearFormErrors(form);
      const data = new FormData(form);
      const targetId = String(data.get("targetId") || "");
      const title = cleanText(data.get("title"), 80);
      const skillTaught = cleanText(data.get("skillTaught"), 50);
      const skillLearned = cleanText(data.get("skillLearned"), 50);
      const notes = cleanText(data.get("notes"), 280);
      const current = getCurrentHero();
      const targetHero = getHeroById(getHeroes(), targetId);

      if (title.length < 3) {
        playUiSound("error");
        showFormError(form, "Quest title must be at least 3 characters.", "title");
        return;
      }
      if (skillTaught.length < 2) {
        playUiSound("error");
        showFormError(form, "Skill you teach must be at least 2 characters.", "skillTaught");
        return;
      }
      if (skillLearned.length < 2) {
        playUiSound("error");
        showFormError(form, "Skill you want to learn must be at least 2 characters.", "skillLearned");
        return;
      }
      if (notes.length < 4) {
        playUiSound("error");
        showFormError(form, "Please include a short proposal message (4+ characters).", "notes");
        return;
      }

      if (current && targetHero) {
        addQuest({
          mode: "duo",
          title,
          participants: [
            {
              heroId: current.id,
              role: "both",
              skillTaught,
              skillLearned,
              status: "accepted",
            },
            {
              heroId: targetHero.id,
              role: "both",
              skillTaught: skillLearned,
              skillLearned: skillTaught,
              status: "pending",
            },
          ],
          xpReward: 120,
          notes: `Proposed to ${targetHero.name}. Pending until every participant accepts.`,
          messages: [
            {
              id: `msg-${Date.now()}`,
              senderId: current.id,
              senderName: current.name,
              text: notes,
              createdAt: new Date().toISOString(),
            },
          ],
        });
        closeModal();
        navigateTo("log");
        playUiSound("quest");
        playQuestLaunch3D({
          mode: "duo",
          title,
          participants: [current, targetHero],
          onDone: () => grantXpWithFeedback(current.id, 15, "Sent Quest Invite", showToast),
        });
      }
      return;
    }

    if (form.id === "log-session-form") {
      event.preventDefault();
      clearFormErrors(form);
      const data = new FormData(form);
      const questId = String(data.get("questId") || "");
      const note = cleanText(data.get("note"), 280);
      if (note.length < 4) {
        playUiSound("error");
        showFormError(form, "Session log note must be at least 4 characters.", "note");
        return;
      }
      const quest = getQuests().find((q) => q.id === questId);
      if (quest) {
        const nextCount = (quest.sessionsLogged || 0) + 1;
        updateQuest(questId, {
          sessionsLogged: nextCount,
          notes: `Session ${nextCount}: ${note}`,
        });
        closeModal();
        playUiSound("success");
        showToast(`Session #${nextCount} recorded in Quest Log!`);
        renderQuestLog();
      }
    }
  });

  // Keyboard Accessibility: Escape, Modal Focus Trap, Tablist Arrow Keys & 3D Map Controls
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeModal();
      closeNotifDropdown();
      closeMobileDrawer();
      return;
    }

    // Modal focus trap
    const modal = document.getElementById("app-modal");
    if (modal && !modal.hidden && event.key === "Tab") {
      const focusables = getFocusableIn(modal);
      if (focusables.length > 0) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      return;
    }

    // Accessible arrow-key navigation inside tablists
    const activeEl = document.activeElement;
    if (activeEl instanceof HTMLElement) {
      const tablist = activeEl.closest('[role="tablist"]');
      if (tablist && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
        const tabs = Array.from(tablist.querySelectorAll("button")).filter(
          (b) => b instanceof HTMLButtonElement && !b.disabled
        );
        const currentIdx = tabs.indexOf(/** @type {HTMLButtonElement} */ (activeEl));
        if (tabs.length > 1 && currentIdx !== -1) {
          event.preventDefault();
          let nextIdx = currentIdx;
          if (event.key === "ArrowRight") nextIdx = (currentIdx + 1) % tabs.length;
          else if (event.key === "ArrowLeft") nextIdx = (currentIdx - 1 + tabs.length) % tabs.length;
          else if (event.key === "Home") nextIdx = 0;
          else if (event.key === "End") nextIdx = tabs.length - 1;
          tabs[nextIdx].focus();
          tabs[nextIdx].click();
          return;
        }
      }

      // 3D World Map keyboard orbit & zoom when canvas mount is focused
      if (activeEl.id === "map-3d-mount") {
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          nudgeWorldMapCamera(-0.18, 0, 0);
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          nudgeWorldMapCamera(0.18, 0, 0);
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          nudgeWorldMapCamera(0, -0.1, 0);
        } else if (event.key === "ArrowDown") {
          event.preventDefault();
          nudgeWorldMapCamera(0, 0.1, 0);
        } else if (event.key === "+" || event.key === "=") {
          event.preventDefault();
          nudgeWorldMapCamera(0, 0, -2.0);
        } else if (event.key === "-" || event.key === "_") {
          event.preventDefault();
          nudgeWorldMapCamera(0, 0, 2.0);
        }
      }
    }
  });
}

/* ==========================================================================
   Game Loading Screen & Boot Application
   ========================================================================== */

function dismissGameLoader() {
  const loader = document.getElementById("game-loader-overlay");
  if (!loader) {
    if (shouldShowOnboardingTutorial()) openOnboardingTutorial();
    return;
  }

  const delay = getReduceEffects() ? 80 : 420;
  window.setTimeout(() => {
    loader.classList.add("is-hidden");
    window.setTimeout(() => {
      loader.hidden = true;
      if (shouldShowOnboardingTutorial()) {
        openOnboardingTutorial();
      }
    }, 260);
  }, delay);
}

function bootstrap() {
  initStorage();
  resetGuildBoardFilters();
  syncReduceEffectsDom();
  syncSoundToggleDom();
  initParticles();
  initGuildCardTilt();
  setupEvents();
  navigateTo("home");
  dismissGameLoader();
}

bootstrap();
