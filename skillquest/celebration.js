/**
 * SkillQuest — Celebratory Animations & LEVEL UP Sparkles Popup (celebration.js)
 * Renders:
 *  1) Celebratory burst animation + banner when a quest completes
 *  2) LEVEL UP popup modal with twinkling CSS/SVG sparkles whenever XP crosses a level boundary
 *  3) XP bar pulse trigger for immediate visual feedback
 */

import { mountTreasureChest3D } from "./three-world.js";
import { playUiSound } from "./sound.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getRoot() {
  return document.getElementById("celebration-root");
}

function buildSparkleBurstHtml(count = 20) {
  const colors = ["#fbbf24", "#34d399", "#a78bfa", "#fde68a", "#6ee7b7"];
  const pieces = [];
  for (let i = 0; i < count; i++) {
    const angle = (360 / count) * i + ((i % 3) * 7 - 7);
    const dist = 95 + (i % 4) * 38;
    const tx = Math.round(Math.cos((angle * Math.PI) / 180) * dist);
    const ty = Math.round(Math.sin((angle * Math.PI) / 180) * dist);
    const color = colors[i % colors.length];
    const delay = (i % 5) * 35;
    pieces.push(
      `<span class="sparkle-particle" style="--tx:${tx}px; --ty:${ty}px; --sp-color:${color}; --sp-delay:${delay}ms;">✦</span>`
    );
  }
  return `<div class="sparkle-burst" aria-hidden="true">${pieces.join("")}</div>`;
}

/**
 * Trigger smooth pulse animation on visible XP bars.
 */
export function pulseXpBars() {
  window.requestAnimationFrame(() => {
    document.querySelectorAll(".xp-fill").forEach((bar) => {
      bar.classList.remove("is-gaining");
      // Force reflow to restart animation cleanly
      void bar.getBoundingClientRect();
      bar.classList.add("is-gaining");
    });
  });
}

/**
 * Show celebratory Quest Completion overlay with 3D Treasure Chest opening + floating badge reveal.
 * Strictly non-monetary: rewards Progress XP and achievement badges only (never coins/currency).
 */
export function triggerQuestCelebration({
  title,
  xpGained,
  newBadges = [],
  heroesTaughtDelta = 0,
  onDone,
}) {
  const root = getRoot();
  if (!root) {
    if (onDone) onDone();
    return;
  }

  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  playUiSound("quest");

  const badgePills =
    newBadges.length > 0
      ? newBadges.map((b) => `<span class="pixel-badge badge-gold">${escapeHtml(b)}</span>`).join("")
      : `<span class="pixel-badge badge-emerald">Quest Mastery Emblem</span>`;

  const badgesHtml = `
    <div class="celebration-badges">
      <div class="celebration-subhead">${newBadges.length > 0 ? "Badge Revealed from Chest" : "Mastery Crest Earned"}</div>
      <div class="celebration-badge-list">${badgePills}</div>
    </div>
  `;

  const taughtLine =
    heroesTaughtDelta > 0
      ? `<div class="celebration-bonus">+${heroesTaughtDelta} Heroes Taught · Guild Mentor Progress</div>`
      : "";

  root.innerHTML = `
    <div class="celebration-overlay" role="dialog" aria-modal="true" aria-labelledby="celeb-title">
      <div class="celebration-card glass-panel">
        ${buildSparkleBurstHtml(24)}
        <div class="chest-3d-wrap">
          <div id="chest-3d-stage" class="chest-3d-stage"></div>
          <div class="chest-2d-fallback" hidden>
            <div class="celebration-emblem" style="margin:0;" aria-hidden="true">🧰✨🏅</div>
          </div>
        </div>
        <span class="pixel-badge badge-emerald">Quest Complete</span>
        <h2 id="celeb-title" class="celebration-title">${escapeHtml(title)}</h2>
        <div class="celebration-xp">+${xpGained} Progress XP</div>
        ${taughtLine}
        ${badgesHtml}
        <button type="button" class="btn btn-gold btn-sm" id="dismiss-celebration-btn" style="margin-top:16px;">
          Claim Badge &amp; XP
        </button>
      </div>
    </div>
  `;

  const chestStage = document.getElementById("chest-3d-stage");
  const cleanupChest = mountTreasureChest3D(chestStage, { hasNewBadge: newBadges.length > 0 });

  const onEscape = (ev) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      close();
    }
  };
  document.addEventListener("keydown", onEscape);

  const close = () => {
    document.removeEventListener("keydown", onEscape);
    if (cleanupChest) cleanupChest();
    root.innerHTML = "";
    if (previousFocus && document.contains(previousFocus)) {
      previousFocus.focus();
    }
    if (onDone) onDone();
  };

  const btn = document.getElementById("dismiss-celebration-btn");
  if (btn) {
    btn.addEventListener("click", () => {
      playUiSound("click");
      close();
    });
    btn.focus();
  }
  root.querySelector(".celebration-overlay")?.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) close();
  });
}

/**
 * Show dramatic LEVEL UP popup with orbiting sparkles.
 */
export function triggerLevelUpPopup({ heroName, avatar, oldLevel, newLevel, rankTitle, xpGained, reason }) {
  const root = getRoot();
  if (!root) return;

  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  playUiSound("levelup");

  root.innerHTML = `
    <div class="celebration-overlay levelup-backdrop" role="dialog" aria-modal="true" aria-labelledby="levelup-title">
      <div class="celebration-card levelup-card glass-panel">
        ${buildSparkleBurstHtml(28)}
        <div class="levelup-stars" aria-hidden="true">✨ ✦ ✨</div>
        <div class="levelup-avatar">${escapeHtml(avatar || "🧙‍♂️")}</div>
        <span class="pixel-badge badge-gold">LEVEL UP!</span>
        <h2 id="levelup-title" class="levelup-heading">
          Level ${oldLevel} &rarr; Level ${newLevel}
        </h2>
        <p class="levelup-sub">
          ${escapeHtml(heroName || "Hero")} ascended to <strong>${escapeHtml(rankTitle)}</strong>!
        </p>
        <div class="celebration-xp">+${xpGained} XP · ${escapeHtml(reason || "Guild Progress")}</div>
        <p class="muted-meta" style="margin:6px 0 0; font-size:12px;">
          Progress XP marks your mastery across campus and is never spent.
        </p>
        <button type="button" class="btn btn-emerald btn-sm" id="dismiss-levelup-btn" style="margin-top:16px;">
          Continue Adventure
        </button>
      </div>
    </div>
  `;

  const onEscape = (ev) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      close();
    }
  };
  document.addEventListener("keydown", onEscape);

  const close = () => {
    document.removeEventListener("keydown", onEscape);
    root.innerHTML = "";
    if (previousFocus && document.contains(previousFocus)) {
      previousFocus.focus();
    }
  };

  const btn = document.getElementById("dismiss-levelup-btn");
  if (btn) {
    btn.addEventListener("click", () => {
      playUiSound("click");
      close();
    });
    btn.focus();
  }
  root.querySelector(".celebration-overlay")?.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) close();
  });
}
