# SkillQuest

**Trade skills, not money. Level up together.**

SkillQuest is a non-monetary university skill-exchange marketplace presented as a dark-fantasy RPG. Students create heroes, showcase skills they can teach as glowing abilities on a skill tree, discover mutual swaps and multi-hero loops, coordinate study sessions, and earn progress-only XP and achievement badges—with zero money, zero prices, and zero spendable currency.

---

## The Problem

University students often need practical help outside their own major—a Computer Science student wants UI/UX or Graphic Design feedback, while a Media or Design student wants to learn Python Programming or Video Editing. Paid tutoring platforms add financial barriers, while informal group chats make it hard to find balanced peer exchanges, especially when a simple two-way trade isn't available.

SkillQuest solves this by turning campus peer learning into a structured, non-monetary RPG guild where abilities are traded directly across 1-on-1 swaps, 3-person circular loops, and mentor-led group classes.

---

## Key Features

- **Dark-Fantasy RPG Interface**: Deep purple/indigo glassmorphic panels, gold and emerald accents, *Press Start 2P* + *Poppins* typography, animated ambient sparks, and crisp page transitions.
- **Create Your Hero & Visual Skill Tree (`My Hero`)**:
  - Pick an avatar, hero class (`Coder`, `Designer`, `Editor`, `Marketer`, `Linguist`, `Scholar`), department, and semester.
  - Manage **Skills I Offer** (Abilities) and **Skills I Want** (Quests to learn) with categories and mastery levels (`Novice`, `Adept`, `Master`).
  - Interactive connected Skill Tree with animated node unlocks and a **Trophy Shelf** for achievement badges (`First Quest`, `Party Player`, `Guild Master`, `Mentor`, `Speed Learner`, `Streak`).
- **Guild Directory (`Guild Board`)**:
  - Pre-seeded with 18 realistic Pakistani university heroes across varied departments and rarity tiers (`Common`, `Rare`, `Epic`, `Legendary`).
  - Live search by hero name, skill, or department; category filter pills; sort by `Best match`, `Highest level`, or `Newest`; Grid/List layout toggle; and subtle 3D hover tilt.
- **Automated Matchmaking (`Quest Finder` + Home `Recommended Quests`)**:
  - Discovers Duo Quests, 3-Hero Party Loops, and Guild Classes with an **Auto-suggested best quest** highlight.
- **Unified Quest & Exchange System (`Quest Log` Kanban)**:
  - Shared quest lifecycle across **Pending**, **Active**, **Completed**, and **Declined** columns—a quest moves from Pending to Active only after **every** participant accepts.
  - Built-in per-quest **message thread** to coordinate meeting times and campus locations, plus session logging and a notification bell for incoming invites.
  - Progress-only **XP & Level** tracker with animated XP bar and celebratory **LEVEL UP** sparkle popups.
- **Interactive 3D Experiences (`Three.js r128` via cdnjs + 2D Fallbacks)**:
  - **Home Hero 3D Island**: Floating fantasy island with a glowing crystal, drifting low-poly clouds, particles, and pointer parallax.
  - **3D World Map**: Skill-category islands populated with clickable hero pillars, orbit/zoom controls (mouse, touch, or keyboard Arrow/`+`/`-`), hover tooltips, and quick Quest Invite actions.
  - **Quest Launch & Completion Animations**: Mode-specific 3D launch scenes for Duo, Party, and Guild quests, plus a 3D treasure chest opening animation on quest completion revealing unlocked badges.
  - Includes a **Reduce effects** toggle for slower laptops.
- **Accessibility, Sounds & Controls**:
  - Game-styled boot loading screen (`"Loading world..."`), 4-step first-time hero onboarding tutorial (replayable anytime), inline form validation, optional subtle Web Audio UI sounds (**default OFF**), keyboard modal focus trapping and tablist navigation, and a **Reset demo data** button.

---

## How Matching Works

SkillQuest's matchmaking engine (`matcher.js` & `matching.js`) evaluates offered and wanted skill lists across three exchange modes:

1. **Duo Quests (1v1 Direct Swaps)**
   - Finds pairs where **Hero A offers what Hero B wants** *and* **Hero B offers what Hero A wants**.
   - Scores compatibility out of **100** using mastery fit (`Novice`/`Adept`/`Master`), university/semester proximity, and multi-skill overlap.
2. **Party Quests (3-Hero Circular Loops: `A → B → C → A`)**
   - When no 1v1 swap exists, finds 3-hero cycles where **A teaches B**, **B teaches C**, and **C teaches A**, ensuring everyone teaches one skill and learns another.
   - Displayed with an interactive ring diagram showing directional arrows and skill labels.
3. **Guild Classes (1-to-Many Group Mentorship)**
   - Detects abilities a hero offers that **2 or more** campus peers want to learn and suggests opening a **Guild Class** (up to 5 seats with live **seats left** tracking).
   - Teachers can choose to earn a **Mentor Badge** (incrementing their *Heroes Taught* counter), request a wanted skill in return so matching learners can join, or both.

---

## Tech Stack

- **Markup & Styling**: Semantic HTML5, modular CSS3 (`style.css`) with CSS custom properties and responsive breakpoints
- **Logic & State**: Vanilla JavaScript ES Modules (`app.js`, `data.js`, `storage.js`, `matcher.js`, `matching.js`, `exchange.js`, `guild-board.js`, `hero-view.js`, `celebration.js`, `sound.js`, `validation.js`, `tutorial.js`)
- **3D Graphics**: [Three.js `r128`](https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js) loaded via cdnjs (no build step required, with automatic 2D fallbacks if WebGL is unavailable)
- **Audio**: Pure Web Audio API synthesis (`sound.js`)
- **Persistence**: Browser `localStorage` (no backend, no user accounts/passwords, no API keys)

---

## Setup & Running Locally

Because SkillQuest uses ES modules (`<script type="module" src="/app.js">`), serve the project directory over a local HTTP server (recommended) or via the workspace dev server:

### Option 1: Using a Simple Local Static Server
From the project root directory, run any static server:

```bash
# Python 3
python3 -m http.server 3000
```

Or with Node.js:

```bash
npx serve -p 3000 .
```

Then open `http://localhost:3000` in your browser.

### Option 2: Direct `index.html` Preview
If your editor/IDE provides a live preview server (such as VS Code Live Server), right-click `index.html` and select **Open with Live Server**. *(Note: Opening `index.html` directly via `file://` may be blocked by browser CORS rules for ES modules; a local HTTP server avoids this.)*

### Option 3: Project Workspace Scripts
If running inside the preconfigured Node/Vite workspace:

```bash
npm install
npm run dev
```

---

## Screenshots

> Replace these placeholders with actual captures from your local session before publishing.

| Home & 3D Floating Island | Guild Board & Rarity Cards |
| :---: | :---: |
| ![Home Hero Placeholder](docs/screenshots/home-hero.png) | ![Guild Board Placeholder](docs/screenshots/guild-board.png) |

| Quest Finder (Duo / Party Ring / Guild) | 3D World Map & Quest Log Kanban |
| :---: | :---: |
| ![Quest Finder Placeholder](docs/screenshots/quest-finder.png) | ![World Map & Quest Log Placeholder](docs/screenshots/world-map-kanban.png) |

---

## Privacy & Non-Monetary Guarantee

- **100% Client-Side**: All heroes, skills, quests, messages, and preferences live solely in your browser's `localStorage`. Use **Reset demo data** anytime to restore the initial 18 seeded heroes.
- **No Secrets**: Zero passwords, API keys, or external database credentials are used or stored anywhere in this repository.
- **Zero Currency**: XP and Hero Levels track learning progress and mentorship only—they can never be bought, traded, or spent.
