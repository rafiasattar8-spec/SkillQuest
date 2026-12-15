/**
 * SkillQuest — Unified Shared Exchange & Kanban Dashboard (exchange.js)
 * Renders:
 *  - Top Dashboard Stats (Quests Completed, Heroes Taught, Skills Learned, Current Level) + Animated XP Bar
 *  - 4-Column Kanban Board: Pending | Active | Completed | Declined
 *  - Mode icon (Duo / Party / Guild), participants, skills, Guild Class seats/return rules, message threads
 *  - Progress-only XP rewards for inviting, accepting, completing, and teaching a guild + LEVEL UP & celebratory animations
 */

import { getLevelInfo } from "./data.js";
import {
  addQuest,
  addQuestMessage,
  awardHeroXp,
  awardQuestRewards,
  getCurrentHero,
  getHeroes,
  getQuests,
  updateQuest,
} from "./storage.js";
import { getHeroOfferNames, skillsMatch } from "./matcher.js";
import {
  pulseXpBars,
  triggerLevelUpPopup,
  triggerQuestCelebration,
} from "./celebration.js";
import { playQuestLaunch3D } from "./three-world.js";
import { playUiSound } from "./sound.js";
import {
  cleanText,
  clearFormErrors,
  showFormError,
  validateMessageText,
} from "./validation.js";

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

function formatMsgTime(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function getModeMeta(mode) {
  if (mode === "party") {
    return { icon: "🔄", label: "Party", badgeClass: "badge-gold" };
  }
  if (mode === "guild") {
    return { icon: "🏛️", label: "Guild", badgeClass: "badge-purple" };
  }
  return { icon: "⚔️", label: "Duo", badgeClass: "badge-emerald" };
}

/**
 * Compute top dashboard stats for the active hero.
 */
function computeHeroDashboardStats(quests, hero) {
  if (!hero) {
    return {
      questsCompleted: 0,
      heroesTaught: 0,
      skillsLearned: 0,
      levelInfo: getLevelInfo(0),
      xpPct: 0,
    };
  }

  const completedInvolvingMe = quests.filter(
    (q) =>
      q.status === "completed" &&
      (q.participants || []).some((p) => p.heroId === hero.id && p.status === "accepted")
  );

  const distinctSkills = new Set(hero.learnedSkillsHistory || []);
  for (const q of completedInvolvingMe) {
    const me = (q.participants || []).find((p) => p.heroId === hero.id);
    if (me && me.skillLearned && me.skillLearned !== "Mentor Badge") {
      distinctSkills.add(me.skillLearned.toLowerCase());
    }
  }

  return {
    questsCompleted: completedInvolvingMe.length,
    heroesTaught: hero.heroesTaught || 0,
    skillsLearned: distinctSkills.size,
    levelInfo: getLevelInfo(hero.xp),
  };
}

/**
 * Render Top Stats + Animated Progress XP Bar.
 */
function renderDashboardTop(quests, currentHero) {
  const topEl = document.getElementById("quest-dashboard-top");
  if (!topEl) return;

  const stats = computeHeroDashboardStats(quests, currentHero);
  const { levelInfo } = stats;

  topEl.innerHTML = `
    <div class="kanban-stats-grid">
      <div class="glass-panel kanban-stat-card">
        <span class="kanban-stat-label">Quests Completed</span>
        <span class="kanban-stat-value" style="color: var(--emerald-bright);">${stats.questsCompleted}</span>
      </div>
      <div class="glass-panel kanban-stat-card">
        <span class="kanban-stat-label">Heroes Taught</span>
        <span class="kanban-stat-value" style="color: var(--gold);">${stats.heroesTaught}</span>
      </div>
      <div class="glass-panel kanban-stat-card">
        <span class="kanban-stat-label">Skills Learned</span>
        <span class="kanban-stat-value" style="color: var(--violet);">${stats.skillsLearned}</span>
      </div>
      <div class="glass-panel kanban-stat-card">
        <span class="kanban-stat-label">Current Level</span>
        <span class="kanban-stat-value" style="color: var(--gold);">Lv.${levelInfo.level} · ${escapeHtml(levelInfo.rankTitle)}</span>
      </div>
    </div>

    ${
      currentHero
        ? `
          <div class="glass-panel kanban-xp-panel">
            <div class="kanban-xp-head">
              <div>
                <strong style="color: var(--text-primary);">${escapeHtml(currentHero.avatar)} ${escapeHtml(currentHero.name)}</strong>
                <span class="muted-meta"> · Progress XP (never spendable)</span>
              </div>
              <span class="muted-meta" style="font-variant-numeric: tabular-nums;">
                ${levelInfo.currentLevelXp} / ${levelInfo.xpPerLevel} XP to Lv.${levelInfo.level + 1} (${levelInfo.totalXp} Total XP)
              </span>
            </div>
            <div class="xp-track xp-track-lg">
              <div class="xp-fill" style="width: ${levelInfo.progressPct}%"></div>
            </div>
            <div class="kanban-xp-legend muted-meta">
              <span>+15 XP Send Invite</span>
              <span>·</span>
              <span>+25 XP Accept Invite</span>
              <span>·</span>
              <span>+120–180 XP Complete Quest</span>
              <span>·</span>
              <span>+40 XP/learner Teach Guild</span>
            </div>
          </div>
        `
        : ""
    }
  `;
}

/**
 * Render Guild Class seat counter & Join/Leave controls for Kanban cards.
 */
function renderGuildClassCompact(quest, heroes, currentHero) {
  const gc = quest.guildClass || {};
  const maxLearners = Math.min(5, Math.max(1, Number(gc.maxLearners) || 5));
  const learners = (quest.participants || []).filter(
    (p) => p.role === "learner" && p.status !== "rejected"
  );
  const seatsLeft = Math.max(0, maxLearners - learners.length);
  const teacher = getHeroById(heroes, gc.teacherId);
  const isTeacher = currentHero && gc.teacherId === currentHero.id;
  const isJoined = currentHero && learners.some((p) => p.heroId === currentHero.id);

  const returnLabels = [];
  if (gc.returnWantSkill && gc.wantedSkill) {
    returnLabels.push(`Learn ${gc.wantedSkill}`);
  }
  if (gc.returnMentorBadge) {
    returnLabels.push("Mentor Badge");
  }

  let joinBtn = "";
  if (currentHero && !isTeacher && quest.status !== "completed" && quest.status !== "declined") {
    if (isJoined) {
      joinBtn = `<button type="button" class="btn btn-outline btn-xs" data-guild-leave="${escapeHtml(quest.id)}">Leave Class</button>`;
    } else if (seatsLeft > 0) {
      joinBtn = `<button type="button" class="btn btn-emerald btn-xs" data-guild-join="${escapeHtml(quest.id)}">Join (${seatsLeft} left)</button>`;
    } else {
      joinBtn = `<span class="muted-meta" style="color:var(--gold);">Class Full</span>`;
    }
  }

  return `
    <div class="guild-class-box kanban-guild-box">
      <div class="guild-class-meta-row">
        <span style="font-size:12.5px;">
          <strong>Mentor:</strong> ${teacher ? `${escapeHtml(teacher.avatar)} ${escapeHtml(teacher.name.split(" ")[0])}` : "Guild Mentor"}
        </span>
        <span class="seats-left-badge ${seatsLeft === 0 ? "is-full" : ""}">
          ${seatsLeft}/${maxLearners} seats left
        </span>
      </div>
      <div class="muted-meta" style="font-size:11.5px; margin-top:4px;">
        Return: ${escapeHtml(returnLabels.join(" + ") || "Mentor Badge")}
      </div>
      ${joinBtn ? `<div style="margin-top:8px;">${joinBtn}</div>` : ""}
    </div>
  `;
}

/**
 * Render compact participant skills & statuses inside a Kanban card.
 */
function renderKanbanParticipants(quest, heroes, currentHero) {
  const canRespond = quest.status === "pending";

  return `
    <div class="kanban-participants">
      ${(quest.participants || [])
        .map((p) => {
          const hero = getHeroById(heroes, p.heroId);
          const firstName = hero ? hero.name.split(" ")[0] : "Hero";
          const isMe = currentHero && currentHero.id === p.heroId;
          const statusLabel =
            p.status === "accepted"
              ? "Accepted"
              : p.status === "rejected"
                ? "Rejected"
                : "Pending";

          const skillInfo = [
            p.skillTaught ? `Teaches ${p.skillTaught}` : "",
            p.skillLearned ? `Learns ${p.skillLearned}` : "",
          ]
            .filter(Boolean)
            .join(" · ");

          return `
            <div class="kanban-part-row status-${escapeHtml(p.status)} ${isMe ? "is-me" : ""}">
              <div class="kanban-part-main">
                <div class="kanban-part-name">
                  ${hero ? escapeHtml(hero.avatar) : "🛡️"} ${escapeHtml(firstName)}
                  ${isMe ? `<span style="color:var(--gold); font-size:11px;">(You)</span>` : ""}
                </div>
                <div class="kanban-part-skills">${escapeHtml(skillInfo || p.role)}</div>
              </div>
              <div class="kanban-part-status">
                <span class="status-text status-${escapeHtml(p.status)}">${statusLabel}</span>
                ${
                  canRespond && p.status === "pending" && !isMe
                    ? `
                      <button type="button" class="btn btn-outline btn-xs" data-part-respond="${escapeHtml(quest.id)}|${escapeHtml(p.heroId)}|accepted" title="Simulate acceptance by ${escapeHtml(firstName)}">✓</button>
                      <button type="button" class="btn btn-danger btn-xs" data-part-respond="${escapeHtml(quest.id)}|${escapeHtml(p.heroId)}|rejected" title="Simulate rejection by ${escapeHtml(firstName)}">✕</button>
                    `
                    : ""
                }
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

/**
 * Render collapsible short message thread for time & place coordination.
 */
function renderKanbanThread(quest) {
  const messages = quest.messages || [];
  return `
    <details class="kanban-thread-details">
      <summary class="kanban-thread-summary">
        💬 Arrange Time &amp; Place (${messages.length})
      </summary>
      <div class="kanban-thread-body">
        <div class="quest-messages-list">
          ${
            messages.length === 0
              ? `<p class="muted-meta" style="margin:0; font-size:12px;">No messages yet. Suggest a time and spot below.</p>`
              : messages
                  .map(
                    (m) => `
                      <div class="quest-msg-item">
                        <div class="quest-msg-meta">
                          <strong>${escapeHtml(m.senderName)}</strong>
                          <span>${escapeHtml(formatMsgTime(m.createdAt))}</span>
                        </div>
                        <div class="quest-msg-text">${escapeHtml(m.text)}</div>
                      </div>
                    `
                  )
                  .join("")
          }
        </div>
        <form class="quest-msg-form" data-quest-msg-form="${escapeHtml(quest.id)}" novalidate>
          <input
            type="text"
            name="text"
            class="input-control"
            required
            placeholder="Time & spot (e.g. Library Thu 4 PM)..."
            aria-label="Send message to arrange quest time and place"
          />
          <button type="submit" class="btn btn-outline btn-xs">Send</button>
        </form>
      </div>
    </details>
  `;
}

/**
 * Render a single Kanban Card.
 */
function renderKanbanCard(quest, heroes, currentHero) {
  const mode = getModeMeta(quest.mode);
  const myPendingParticipant = currentHero
    ? (quest.participants || []).find(
        (p) => p.heroId === currentHero.id && p.status === "pending"
      )
    : null;
  const fallbackPendingParticipant = (quest.participants || []).find(
    (p) => p.status === "pending"
  );

  let footerButtonsHtml = "";
  if (quest.status === "pending") {
    const targetPart = myPendingParticipant || fallbackPendingParticipant;
    if (targetPart) {
      const targetHero = getHeroById(heroes, targetPart.heroId);
      const labelPrefix = myPendingParticipant ? "" : `${targetHero ? targetHero.name.split(" ")[0] : "Hero"}: `;
      footerButtonsHtml = `
        <div class="kanban-card-actions">
          <button
            type="button"
            class="btn btn-emerald btn-xs"
            data-part-respond="${escapeHtml(quest.id)}|${escapeHtml(targetPart.heroId)}|accepted"
          >
            ${escapeHtml(labelPrefix)}Accept (+25 XP)
          </button>
          <button
            type="button"
            class="btn btn-danger btn-xs"
            data-part-respond="${escapeHtml(quest.id)}|${escapeHtml(targetPart.heroId)}|rejected"
          >
            Reject
          </button>
        </div>
      `;
    }
  } else if (quest.status === "active") {
    footerButtonsHtml = `
      <div class="kanban-card-actions">
        <button type="button" class="btn btn-outline btn-xs" data-quest-session="${escapeHtml(quest.id)}">
          + Session (${quest.sessionsLogged || 0})
        </button>
        <button type="button" class="btn btn-gold btn-xs" data-quest-complete="${escapeHtml(quest.id)}">
          Complete Quest (+${quest.xpReward} XP)
        </button>
      </div>
    `;
  } else if (quest.status === "completed") {
    footerButtonsHtml = `<div class="muted-meta" style="font-size:12px; color:var(--emerald-bright);">✓ Completed · Progress XP Awarded</div>`;
  } else if (quest.status === "declined") {
    footerButtonsHtml = `<div class="muted-meta" style="font-size:12px; color:#fda4af;">✕ Declined by participant</div>`;
  }

  return `
    <article class="glass-panel kanban-card ${myPendingParticipant ? "is-incoming-invite" : ""}">
      <div class="kanban-card-top">
        <span class="kanban-mode-tag ${mode.badgeClass}">
          <span aria-hidden="true">${mode.icon}</span> ${escapeHtml(mode.label)}
        </span>
        <span class="kanban-xp-chip">+${quest.xpReward} XP</span>
      </div>

      ${
        myPendingParticipant
          ? `<div class="incoming-invite-kicker">Incoming Invite for You</div>`
          : ""
      }

      <h3 class="kanban-card-title">${escapeHtml(quest.title)}</h3>

      ${quest.mode === "guild" ? renderGuildClassCompact(quest, heroes, currentHero) : ""}

      ${renderKanbanParticipants(quest, heroes, currentHero)}

      ${renderKanbanThread(quest)}

      ${footerButtonsHtml}
    </article>
  `;
}

/**
 * Main render for Quest Log Kanban Dashboard.
 */
export function renderQuestLogPage() {
  const quests = getQuests();
  const heroes = getHeroes();
  const currentHero = getCurrentHero();
  const boardEl = document.getElementById("quest-kanban-board");

  if (!currentHero) {
    renderDashboardTop([], null);
    if (!boardEl) return;
    boardEl.innerHTML = `
      <div class="glass-panel friendly-empty-state" style="grid-column: 1 / -1;">
        <div class="empty-lantern" aria-hidden="true">📜</div>
        <h3>Create Your Hero or Log In to Open Your Quest Log</h3>
        <p>
          Your personal Quest Log tracks incoming invites, active skill swaps, completed quests, and progress XP.
          Create a hero or log in to get started.
        </p>
        <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center;">
          <button type="button" class="btn btn-gold btn-sm" data-nav="hero">Create Your Hero / Log In</button>
          <button type="button" class="btn btn-outline btn-sm" data-nav="guild">Browse Guild Board</button>
        </div>
      </div>
    `;
    return;
  }

  const myQuests = quests.filter((q) =>
    (q.participants || []).some((p) => p.heroId === currentHero.id)
  );

  renderDashboardTop(myQuests, currentHero);

  if (!boardEl) return;

  const columns = [
    { key: "pending", title: "Pending", icon: "⏳", emptyText: "No pending invites." },
    { key: "active", title: "Active", icon: "⚡", emptyText: "No active quests right now." },
    { key: "completed", title: "Completed", icon: "🏆", emptyText: "No completed quests yet." },
    { key: "declined", title: "Declined", icon: "✖️", emptyText: "No declined quests." },
  ];

  const openCampusGuildClasses = quests.filter((q) => {
    if (q.mode !== "guild" || q.status === "completed" || q.status === "declined") return false;
    const isMine = (q.participants || []).some((p) => p.heroId === currentHero.id);
    if (isMine) return false;
    const gc = q.guildClass || {};
    const maxLearners = Math.min(5, Math.max(1, Number(gc.maxLearners) || 5));
    const learners = (q.participants || []).filter(
      (p) => p.role === "learner" && p.status !== "rejected"
    );
    return learners.length < maxLearners;
  });

  boardEl.innerHTML = `
    ${columns
      .map((col) => {
        const colQuests = myQuests.filter((q) => q.status === col.key);
        return `
          <section class="kanban-column col-${col.key}" aria-label="${col.title} Quests">
            <header class="kanban-col-header">
              <div class="kanban-col-title">
                <span aria-hidden="true">${col.icon}</span>
                <span>${col.title}</span>
              </div>
              <span class="kanban-col-count">${colQuests.length}</span>
            </header>
            <div class="kanban-cards">
              ${
                colQuests.length === 0
                  ? `<div class="kanban-empty-col">${escapeHtml(col.emptyText)}</div>`
                  : colQuests.map((q) => renderKanbanCard(q, heroes, currentHero)).join("")
              }
            </div>
          </section>
        `;
      })
      .join("")}
    ${
      openCampusGuildClasses.length > 0
        ? `
          <section class="glass-panel" style="grid-column: 1 / -1; padding: 20px; margin-top: 8px;">
            <div class="section-head section-head-split" style="margin-bottom: 14px;">
              <div>
                <span class="pixel-badge badge-purple">Campus Workshops</span>
                <h2 style="margin: 8px 0 4px; font-size: 16px;">Open Campus Guild Classes</h2>
                <p class="muted-meta" style="margin:0;">Join an open group class hosted by a campus mentor.</p>
              </div>
            </div>
            <div class="match-grid-2">
              ${openCampusGuildClasses.map((q) => renderKanbanCard(q, heroes, currentHero)).join("")}
            </div>
          </section>
        `
        : ""
    }
  `;
}

/**
 * Award XP to a hero and trigger animated XP bar pulse + LEVEL UP popup if leveled up.
 */
export function grantXpWithFeedback(heroId, amount, reason, showToast) {
  const activeHero = getCurrentHero();
  const res = awardHeroXp(heroId, amount);
  if (!res) return;

  const isMe = activeHero && activeHero.id === heroId;
  if (isMe) {
    pulseXpBars();
    if (res.leveledUp) {
      triggerLevelUpPopup({
        heroName: res.hero.name,
        avatar: res.hero.avatar,
        oldLevel: res.levelBefore,
        newLevel: res.levelAfter,
        rankTitle: res.rankTitle,
        xpGained: res.xpAdded,
        reason,
      });
    } else {
      showToast(`+${res.xpAdded} Progress XP (${reason})!`);
    }
  }
}

/**
 * Open the unified "Create Quest" modal where the user manually picks mode (duo / party / guild).
 */
export function openCreateQuestModal(openModal, showToast, initialMode = "duo", navigateTo = null) {
  const current = getCurrentHero();
  if (!current) {
    playUiSound("error");
    showToast("Please create your hero or log in first to create a quest.", "gold");
    if (navigateTo) navigateTo("hero");
    return;
  }

  const heroes = getHeroes().filter((h) => h.id !== current.id);
  const heroOptions = heroes
    .map(
      (h) =>
        `<option value="${escapeHtml(h.id)}">${escapeHtml(h.avatar)} ${escapeHtml(h.name)} (${escapeHtml(h.offers)} → ${escapeHtml(h.wants)})</option>`
    )
    .join("");

  const myOfferOptions = (current.offeredSkills || [])
    .map((s) => `<option value="${escapeHtml(s.name)}">${escapeHtml(s.name)} (${escapeHtml(s.level)})</option>`)
    .join("");

  openModal(
    "Create Quest",
    `
      <form id="unified-create-quest-form" class="form-grid" style="margin-top:0;" novalidate>
        <div class="form-field full-span">
          <span class="form-label">Select Quest Mode</span>
          <div class="segmented-bar" style="margin-bottom:0;" id="create-quest-mode-bar" role="tablist" aria-label="Quest mode">
            <button type="button" role="tab" aria-selected="${initialMode === "duo" ? "true" : "false"}" class="segmented-btn ${initialMode === "duo" ? "is-active" : ""}" data-cq-mode="duo">Duo (1v1)</button>
            <button type="button" role="tab" aria-selected="${initialMode === "party" ? "true" : "false"}" class="segmented-btn ${initialMode === "party" ? "is-active" : ""}" data-cq-mode="party">Party (3-Hero Loop)</button>
            <button type="button" role="tab" aria-selected="${initialMode === "guild" ? "true" : "false"}" class="segmented-btn ${initialMode === "guild" ? "is-active" : ""}" data-cq-mode="guild">Guild Class (1 Teacher + Learners)</button>
          </div>
          <input type="hidden" id="cq-mode-input" name="mode" value="${escapeHtml(initialMode)}" />
        </div>

        <div class="form-field full-span">
          <label class="form-label" for="cq-title">Quest Title</label>
          <input id="cq-title" name="title" class="input-control" required placeholder="e.g. Python & Design Exchange" />
        </div>

        <!-- DUO FIELDS -->
        <div class="form-field full-span cq-mode-fields" data-cq-panel="duo" ${initialMode === "duo" ? "" : "hidden"}>
          <div class="form-grid" style="margin-top:0;">
            <div class="form-field full-span">
              <label class="form-label" for="cq-duo-partner">Partner Hero</label>
              <select id="cq-duo-partner" name="duoPartnerId" class="input-control">${heroOptions}</select>
            </div>
            <div class="form-field">
              <label class="form-label" for="cq-duo-teach">Skill You Teach</label>
              <input id="cq-duo-teach" name="duoTeach" class="input-control" value="${escapeHtml(current.offers)}" />
            </div>
            <div class="form-field">
              <label class="form-label" for="cq-duo-learn">Skill You Learn</label>
              <input id="cq-duo-learn" name="duoLearn" class="input-control" value="${escapeHtml(current.wants)}" />
            </div>
          </div>
        </div>

        <!-- PARTY FIELDS -->
        <div class="form-field full-span cq-mode-fields" data-cq-panel="party" ${initialMode === "party" ? "" : "hidden"}>
          <div class="form-grid" style="margin-top:0;">
            <div class="form-field">
              <label class="form-label" for="cq-party-b">Hero B (Learns from You)</label>
              <select id="cq-party-b" name="partyBId" class="input-control">${heroOptions}</select>
            </div>
            <div class="form-field">
              <label class="form-label" for="cq-party-c">Hero C (Teaches You)</label>
              <select id="cq-party-c" name="partyCId" class="input-control">${heroOptions}</select>
            </div>
            <div class="form-field">
              <label class="form-label" for="cq-party-sab">You Teach B</label>
              <input id="cq-party-sab" name="partySAB" class="input-control" value="${escapeHtml(current.offers)}" />
            </div>
            <div class="form-field">
              <label class="form-label" for="cq-party-sbc">B Teaches C</label>
              <input id="cq-party-sbc" name="partySBC" class="input-control" value="Python Programming" />
            </div>
            <div class="form-field full-span">
              <label class="form-label" for="cq-party-sca">C Teaches You</label>
              <input id="cq-party-sca" name="partySCA" class="input-control" value="${escapeHtml(current.wants)}" />
            </div>
          </div>
        </div>

        <!-- GUILD CLASS FIELDS -->
        <div class="form-field full-span cq-mode-fields" data-cq-panel="guild" ${initialMode === "guild" ? "" : "hidden"}>
          <div class="form-grid" style="margin-top:0;">
            <div class="form-field">
              <label class="form-label" for="cq-guild-skill">Skill You Teach</label>
              <select id="cq-guild-skill" name="guildSkill" class="input-control">
                ${
                  myOfferOptions ||
                  `<option value="${escapeHtml(current.offers || "")}">${escapeHtml(current.offers || "Add a skill in My Hero first")}</option>`
                }
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="cq-guild-max">Max Learners (1–5)</label>
              <select id="cq-guild-max" name="guildMaxLearners" class="input-control">
                <option value="2">2 Learners</option>
                <option value="3">3 Learners</option>
                <option value="4">4 Learners</option>
                <option value="5" selected>5 Learners</option>
              </select>
            </div>
            <div class="form-field full-span">
              <span class="form-label">What Do You Want in Return? (Choose one or both)</span>
              <label class="checkbox-row">
                <input type="checkbox" name="returnWantSkill" id="cq-ret-skill" checked />
                <span>(a) Learn a skill from the guild (learners offering this skill can join)</span>
              </label>
              <input
                name="guildWantedSkill"
                id="cq-guild-wanted"
                class="input-control"
                style="margin-top:6px;"
                value="${escapeHtml(current.wants)}"
                placeholder="Skill you want in return (e.g. Python Programming)"
              />
              <label class="checkbox-row" style="margin-top:10px;">
                <input type="checkbox" name="returnMentorBadge" id="cq-ret-badge" checked />
                <span>(b) Mentor Badge (earn Mentor badge &amp; Heroes Taught counter)</span>
              </label>
            </div>
          </div>
        </div>

        <div class="form-field full-span">
          <label class="form-label" for="cq-message">Initial Time &amp; Place Message</label>
          <input
            id="cq-message"
            name="initialMessage"
            class="input-control"
            placeholder="e.g. Let's meet Friday 4 PM at the Main Library!"
          />
        </div>

        <div class="form-field full-span" style="flex-direction:row; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-outline btn-sm" id="modal-cancel-btn">Cancel</button>
          <button type="submit" class="btn btn-gold btn-sm">Launch Quest (+15 XP)</button>
        </div>
      </form>
    `
  );
}

/**
 * Handle delegated clicks for Quest Log Kanban & Create Quest Modal.
 */
export function handleExchangeClick(
  target,
  { showToast, openModal, navigateTo, renderCurrentView }
) {
  const openCreateBtn = target.closest("[data-open-create-quest], #open-create-quest-btn");
  if (openCreateBtn) {
    const mode = openCreateBtn.getAttribute("data-open-create-quest") || "duo";
    openCreateQuestModal(openModal, showToast, mode, navigateTo);
    return true;
  }

  const cqModeBtn = target.closest("[data-cq-mode]");
  if (cqModeBtn) {
    const mode = cqModeBtn.getAttribute("data-cq-mode") || "duo";
    const modeInput = document.getElementById("cq-mode-input");
    if (modeInput instanceof HTMLInputElement) modeInput.value = mode;

    document.querySelectorAll("[data-cq-mode]").forEach((btn) => {
      const active = btn.getAttribute("data-cq-mode") === mode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll("[data-cq-panel]").forEach((panel) => {
      panel.hidden = panel.getAttribute("data-cq-panel") !== mode;
    });
    return true;
  }

  // Participant Accept / Reject (awards +25 XP on acceptance!)
  const respondBtn = target.closest("[data-part-respond]");
  if (respondBtn) {
    const [questId, heroId, decision] = (respondBtn.getAttribute("data-part-respond") || "").split("|");
    const quest = getQuests().find((q) => q.id === questId);
    if (!quest) return true;

    const updatedParts = (quest.participants || []).map((p) =>
      p.heroId === heroId ? { ...p, status: decision } : p
    );

    const updated = updateQuest(questId, { participants: updatedParts });
    if (updated) {
      if (decision === "accepted") {
        grantXpWithFeedback(heroId, 25, "Accepted Quest", showToast);
      }
      if (updated.status === "active") {
        showToast(`All participants accepted! "${updated.title}" moved to Active.`, "gold");
      } else if (updated.status === "declined") {
        showToast(`"${updated.title}" moved to Declined.`, "gold");
      } else {
        showToast(`Participant accepted! Waiting for remaining members.`);
      }
      renderCurrentView();
    }
    return true;
  }

  // Guild Class: Join (+25 XP for accepting/joining!)
  const joinBtn = target.closest("[data-guild-join]");
  if (joinBtn) {
    const questId = joinBtn.getAttribute("data-guild-join");
    const currentHero = getCurrentHero();
    if (!currentHero) {
      playUiSound("error");
      showToast("Please create your hero or log in first to join a Guild Class.", "gold");
      if (navigateTo) navigateTo("hero");
      return true;
    }

    const quest = getQuests().find((q) => q.id === questId);
    if (!quest || quest.mode !== "guild") return true;

    const gc = quest.guildClass || {};
    const maxLearners = Math.min(5, Math.max(1, Number(gc.maxLearners) || 5));
    const activeLearners = (quest.participants || []).filter(
      (p) => p.role === "learner" && p.status !== "rejected"
    );

    if (activeLearners.length >= maxLearners) {
      showToast("This Guild Class is already full!", "gold");
      return true;
    }

    if (activeLearners.some((p) => p.heroId === currentHero.id)) {
      showToast("You are already enrolled in this Guild Class.");
      return true;
    }

    const myOffers = getHeroOfferNames(currentHero);
    const offersRequested =
      gc.wantedSkill && myOffers.some((o) => skillsMatch(o, gc.wantedSkill));

    if (gc.returnWantSkill && !gc.returnMentorBadge && gc.wantedSkill && !offersRequested) {
      showToast(`This class requires learners who offer "${gc.wantedSkill}".`, "gold");
      return true;
    }

    const nextParticipants = [
      ...(quest.participants || []),
      {
        heroId: currentHero.id,
        role: "learner",
        skillTaught: offersRequested ? gc.wantedSkill : currentHero.offers,
        skillLearned: gc.skillTaught || quest.title,
        status: "accepted",
      },
    ];

    updateQuest(quest.id, { participants: nextParticipants });
    grantXpWithFeedback(currentHero.id, 25, "Joined Guild Class", showToast);
    showToast(`${currentHero.name} joined "${quest.title}"!`);
    renderCurrentView();
    return true;
  }

  // Guild Class: Leave
  const leaveBtn = target.closest("[data-guild-leave]");
  if (leaveBtn) {
    const questId = leaveBtn.getAttribute("data-guild-leave");
    const currentHero = getCurrentHero();
    const quest = getQuests().find((q) => q.id === questId);
    if (!quest || !currentHero) return true;

    const nextParticipants = (quest.participants || []).filter(
      (p) => !(p.heroId === currentHero.id && p.role === "learner")
    );
    updateQuest(quest.id, { participants: nextParticipants });
    showToast(`${currentHero.name} left "${quest.title}".`, "gold");
    renderCurrentView();
    return true;
  }

  // Complete Quest -> celebratory animation + XP + Guild teaching bonus + badges + LEVEL UP popup!
  const completeBtn = target.closest("[data-quest-complete]");
  if (completeBtn) {
    const id = completeBtn.getAttribute("data-quest-complete");
    const quest = getQuests().find((q) => q.id === id);
    if (quest && quest.status === "active") {
      const completedQuest = updateQuest(id, { status: "completed" });
      if (completedQuest) {
        const reward = awardQuestRewards(completedQuest);
        renderCurrentView();
        pulseXpBars();

        triggerQuestCelebration({
          title: completedQuest.title,
          xpGained: reward.xpAdded,
          newBadges: reward.newBadges,
          heroesTaughtDelta: reward.heroesTaughtDelta,
          onDone: () => {
            if (reward.leveledUp && reward.hero) {
              triggerLevelUpPopup({
                heroName: reward.hero.name,
                avatar: reward.hero.avatar,
                oldLevel: reward.levelBefore,
                newLevel: reward.levelAfter,
                rankTitle: reward.rankTitle,
                xpGained: reward.xpAdded,
                reason: "Quest Completed",
              });
            }
          },
        });
      }
    }
    return true;
  }

  return false;
}

/**
 * Handle Create Quest form (+15 XP for sending invite) & Quest Message Thread submissions.
 */
export function handleExchangeSubmit(
  form,
  { showToast, closeModal, navigateTo, renderCurrentView }
) {
  const msgQuestId = form.getAttribute("data-quest-msg-form");
  if (msgQuestId) {
    clearFormErrors(form);
    const data = new FormData(form);
    const check = validateMessageText(data.get("text"));
    if (!check.ok) {
      playUiSound("error");
      showToast(check.error, "gold");
      return true;
    }
    const sender = getCurrentHero();
    addQuestMessage(msgQuestId, sender, check.text);
    playUiSound("success");
    showToast("Message posted to quest thread!");
    renderCurrentView();
    return true;
  }

  if (form.id === "unified-create-quest-form") {
    const current = getCurrentHero();
    if (!current) return true;

    clearFormErrors(form);
    const data = new FormData(form);
    const mode = String(data.get("mode") || "duo");
    const title = cleanText(data.get("title"), 80);
    const initialMsg = cleanText(data.get("initialMessage"), 240);
    const heroes = getHeroes();

    if (title.length < 3) {
      playUiSound("error");
      showFormError(form, "Please enter a Quest Title (at least 3 characters).", "title");
      return true;
    }

    const messages = initialMsg
      ? [
          {
            id: `msg-${Date.now()}`,
            senderId: current.id,
            senderName: current.name,
            text: initialMsg,
            createdAt: new Date().toISOString(),
          },
        ]
      : [];

    if (mode === "duo") {
      const partnerId = String(data.get("duoPartnerId") || "");
      const partner = getHeroById(heroes, partnerId);
      const teach = cleanText(data.get("duoTeach") || current.offers, 50);
      const learn = cleanText(data.get("duoLearn") || current.wants, 50);
      if (!partner) {
        playUiSound("error");
        showFormError(form, "Please select a partner hero.", "duoPartnerId");
        return true;
      }
      if (teach.length < 2 || learn.length < 2) {
        playUiSound("error");
        showFormError(form, "Both taught and learned skills must be at least 2 characters.", "duoTeach");
        return true;
      }

      const questTitle = title || `${teach} ↔ ${learn}`;
      addQuest({
        mode: "duo",
        title: questTitle,
        participants: [
          { heroId: current.id, role: "both", skillTaught: teach, skillLearned: learn, status: "accepted" },
          { heroId: partner.id, role: "both", skillTaught: learn, skillLearned: teach, status: "pending" },
        ],
        xpReward: 120,
        notes: `Waiting for ${partner.name} to accept.`,
        messages,
      });

      closeModal();
      navigateTo("log");
      playUiSound("quest");
      playQuestLaunch3D({
        mode: "duo",
        title: questTitle,
        participants: [current, partner],
        onDone: () => grantXpWithFeedback(current.id, 15, "Sent Quest Invite", showToast),
      });
      return true;
    }

    if (mode === "party") {
      const bId = String(data.get("partyBId") || "");
      const cId = String(data.get("partyCId") || "");
      if (!bId || !cId || bId === cId) {
        playUiSound("error");
        showFormError(form, "Please pick two distinct heroes for Hero B and Hero C.", "partyCId");
        return true;
      }
      const bHero = getHeroById(heroes, bId);
      const cHero = getHeroById(heroes, cId);
      const sAB = cleanText(data.get("partySAB") || current.offers, 50);
      const sBC = cleanText(data.get("partySBC") || "", 50);
      const sCA = cleanText(data.get("partySCA") || current.wants, 50);
      if (sAB.length < 2 || sBC.length < 2 || sCA.length < 2) {
        playUiSound("error");
        showFormError(form, "All three loop skills must be at least 2 characters.", "partySBC");
        return true;
      }
      const questTitle = title || `Party Loop: ${sAB} → ${sBC} → ${sCA}`;

      addQuest({
        mode: "party",
        title: questTitle,
        participants: [
          { heroId: current.id, role: "both", skillTaught: sAB, skillLearned: sCA, status: "accepted" },
          { heroId: bId, role: "both", skillTaught: sBC, skillLearned: sAB, status: "pending" },
          { heroId: cId, role: "both", skillTaught: sCA, skillLearned: sBC, status: "pending" },
        ],
        xpReward: 180,
        notes: "Pending until every party member accepts.",
        messages,
      });

      closeModal();
      navigateTo("log");
      playUiSound("quest");
      playQuestLaunch3D({
        mode: "party",
        title: questTitle,
        participants: [current, bHero, cHero].filter(Boolean),
        onDone: () => grantXpWithFeedback(current.id, 15, "Sent Party Invite", showToast),
      });
      return true;
    }

    const skillTaught = cleanText(data.get("guildSkill") || current.offers, 50);
    const maxLearners = Math.min(5, Math.max(1, Number(data.get("guildMaxLearners") || 5)));
    const returnWantSkill = data.get("returnWantSkill") === "on";
    const returnMentorBadge = data.get("returnMentorBadge") === "on";
    const wantedSkill = cleanText(data.get("guildWantedSkill") || "", 50);

    if (!returnWantSkill && !returnMentorBadge) {
      playUiSound("error");
      showFormError(form, "Choose at least one return option: Learn a skill and/or Mentor Badge.");
      return true;
    }
    if (returnWantSkill && wantedSkill.length < 2) {
      playUiSound("error");
      showFormError(form, "Enter the skill you want to learn in return (at least 2 characters).", "guildWantedSkill");
      return true;
    }

    const questTitle = title || `Guild Class: ${skillTaught}`;
    addQuest({
      mode: "guild",
      title: questTitle,
      participants: [
        {
          heroId: current.id,
          role: "teacher",
          skillTaught,
          skillLearned: returnWantSkill ? wantedSkill : "Mentor Badge",
          status: "accepted",
        },
      ],
      guildClass: {
        teacherId: current.id,
        skillTaught,
        maxLearners,
        returnWantSkill,
        wantedSkill: returnWantSkill ? wantedSkill : "",
        returnMentorBadge,
      },
      xpReward: 150,
      notes: `Open Guild Class (${maxLearners} seats). Learners can join until full.`,
      messages,
    });

    closeModal();
    navigateTo("log");
    playUiSound("quest");
    playQuestLaunch3D({
      mode: "guild",
      title: questTitle,
      participants: [current],
      onDone: () => grantXpWithFeedback(current.id, 15, "Opened Guild Class", showToast),
    });
    return true;
  }

  return false;
}
