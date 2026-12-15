/**
 * SkillQuest — First-Time Hero Onboarding Tutorial (tutorial.js)
 * Displays a concise 4-step RPG walkthrough on first visit (persisted in localStorage)
 * and allows re-opening anytime from the Home / My Hero view.
 */

import { playUiSound } from "./sound.js";

const TUTORIAL_STORAGE_KEY = "skillquest_tutorial_done_v1";

const STEPS = [
  {
    badge: "Step 1 of 4 · Zero Money Guild",
    icon: "🛡️",
    title: "Trade Skills, Not Money",
    body: "In SkillQuest, university students swap abilities directly—never money, coins, or fees. Progress XP and levels only measure your learning and mentorship.",
  },
  {
    badge: "Step 2 of 4 · My Hero & Skill Tree",
    icon: "🌳",
    title: "Forge Your Hero & Abilities",
    body: "Customize your hero avatar and class in My Hero, add skills you can teach to light up your glowing Skill Tree, and list the skills you want to unlock.",
  },
  {
    badge: "Step 3 of 4 · Smart Quest Finder",
    icon: "🔄",
    title: "Duo Swaps, 3-Hero Loops & Classes",
    body: "Quest Finder discovers 1v1 Duo swaps, 3-person circular Party loops (A → B → C → A), and popular Guild Classes you can teach to up to 5 peers.",
  },
  {
    badge: "Step 4 of 4 · 3D World & Chests",
    icon: "🧰",
    title: "Explore 3D Realms & Claim Badges",
    body: "Orbit the 3D World Map to inspect heroes by skill island, track exchanges in the Quest Log Kanban, and open 3D treasure chests to reveal earned badges!",
  },
];

export function shouldShowOnboardingTutorial() {
  try {
    return localStorage.getItem(TUTORIAL_STORAGE_KEY) !== "true";
  } catch {
    return false;
  }
}

export function markOnboardingTutorialDone() {
  try {
    localStorage.setItem(TUTORIAL_STORAGE_KEY, "true");
  } catch {
    // ignore
  }
}

export function resetOnboardingTutorial() {
  try {
    localStorage.removeItem(TUTORIAL_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function openOnboardingTutorial({ onComplete } = {}) {
  const root = document.getElementById("tutorial-root");
  if (!root) return;

  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  let stepIdx = 0;

  function close() {
    markOnboardingTutorialDone();
    document.removeEventListener("keydown", onKeyDown);
    root.innerHTML = "";
    if (previousFocus && document.contains(previousFocus)) {
      previousFocus.focus();
    }
    if (onComplete) onComplete();
  }

  function render() {
    const step = STEPS[stepIdx];
    const isLast = stepIdx === STEPS.length - 1;
    const dotsHtml = STEPS.map(
      (_, idx) =>
        `<span class="tutorial-dot ${idx === stepIdx ? "is-active" : ""}" aria-hidden="true"></span>`
    ).join("");

    root.innerHTML = `
      <div class="celebration-overlay tutorial-backdrop" role="dialog" aria-modal="true" aria-labelledby="tutorial-title">
        <div class="celebration-card tutorial-card glass-panel">
          <div class="tutorial-top-row">
            <span class="pixel-badge badge-emerald">${step.badge}</span>
            <button type="button" class="modal-close-btn" id="tutorial-close-btn" aria-label="Skip tutorial">✕</button>
          </div>
          <div class="tutorial-emblem" aria-hidden="true">${step.icon}</div>
          <h2 id="tutorial-title" class="tutorial-title">${step.title}</h2>
          <p class="tutorial-body">${step.body}</p>
          <div class="tutorial-dots">${dotsHtml}</div>
          <div class="tutorial-actions">
            <button type="button" class="btn btn-outline btn-sm" id="tutorial-skip-btn">Skip</button>
            <div style="display:flex; gap:8px;">
              ${
                stepIdx > 0
                  ? `<button type="button" class="btn btn-outline btn-sm" id="tutorial-prev-btn">Back</button>`
                  : ""
              }
              <button type="button" class="btn btn-gold btn-sm" id="tutorial-next-btn">
                ${isLast ? "Enter the Guild" : "Next"}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    const nextBtn = document.getElementById("tutorial-next-btn");
    nextBtn?.focus();

    document.getElementById("tutorial-close-btn")?.addEventListener("click", () => {
      playUiSound("click");
      close();
    });
    document.getElementById("tutorial-skip-btn")?.addEventListener("click", () => {
      playUiSound("click");
      close();
    });
    document.getElementById("tutorial-prev-btn")?.addEventListener("click", () => {
      playUiSound("click");
      if (stepIdx > 0) {
        stepIdx--;
        render();
      }
    });
    nextBtn?.addEventListener("click", () => {
      playUiSound(isLast ? "quest" : "click");
      if (isLast) {
        close();
      } else {
        stepIdx++;
        render();
      }
    });
    root.querySelector(".tutorial-backdrop")?.addEventListener("click", (e) => {
      if (e.target === e.currentTarget) close();
    });
  }

  function onKeyDown(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowRight") {
      if (stepIdx < STEPS.length - 1) {
        stepIdx++;
        render();
      }
    } else if (e.key === "ArrowLeft") {
      if (stepIdx > 0) {
        stepIdx--;
        render();
      }
    }
  }

  document.addEventListener("keydown", onKeyDown);
  render();
}
