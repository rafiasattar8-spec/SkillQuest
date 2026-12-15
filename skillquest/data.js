/**
 * SkillQuest — Core Constants, Classes, Skill Categories, Badges, Campus Realms & 18 Pre-Seeded Heroes
 * Note: Strictly non-monetary. XP and levels represent mastery & mentorship progress only.
 */

export const SKILL_CATEGORIES = [
  "Programming",
  "Design",
  "Video Editing",
  "Digital Marketing",
  "Languages",
  "Academics",
  "Other",
];

export const SKILL_LEVELS = ["Novice", "Adept", "Master"];

/**
 * Normalize any category string (trimmed, case-insensitive) to a canonical SKILL_CATEGORIES entry.
 */
export function normalizeSkillCategory(category, fallback = "Other") {
  const cleaned = String(category ?? "").trim().toLowerCase();
  if (!cleaned) return fallback;
  const match = SKILL_CATEGORIES.find((c) => c.toLowerCase() === cleaned);
  return match || fallback;
}

/**
 * Compare two skill categories case-insensitively with trimmed text.
 */
export function categoriesMatch(catA, catB) {
  const a = String(catA ?? "").trim().toLowerCase();
  const b = String(catB ?? "").trim().toLowerCase();
  if (!a || !b) return false;
  return a === b;
}

/**
 * Infer canonical skill category from skill name when migrating legacy localStorage records.
 */
export function inferSkillCategory(skillName, fallback = "Other") {
  const name = String(skillName ?? "").trim().toLowerCase();
  if (!name) return fallback;
  if (/(python|flask|git|algorithm|web dev|mobile app|pandas|coding|javascript|react|node|java|c\+\+|sql|html|css)/.test(name)) {
    return "Programming";
  }
  if (/(graphic|design|ui\/ux|figma|typography|brand|3d model|blender|illustrator|photoshop|poster|color system)/.test(name)) {
    return "Design";
  }
  if (/(video|editing|color grading|motion graphic|premiere|after effects|davinci|reel)/.test(name)) {
    return "Video Editing";
  }
  if (/(marketing|campaign|content strategy|seo|social media|growth|branding|copywriting)/.test(name)) {
    return "Digital Marketing";
  }
  if (/(academic writing|speaking|language|english|urdu|french|german|arabic|rhetoric|writing)/.test(name)) {
    return "Languages";
  }
  if (/(data analysis|essay|excel|financial|research|citation|math|physics|statistics|thesis|calculus)/.test(name)) {
    return "Academics";
  }
  return fallback;
}

export const CATEGORY_META = {
  Programming: { color: "#34d399", glow: "rgba(52, 211, 153, 0.45)", short: "Code" },
  Design: { color: "#fbbf24", glow: "rgba(251, 191, 36, 0.45)", short: "Design" },
  "Video Editing": { color: "#c084fc", glow: "rgba(192, 132, 252, 0.45)", short: "Video" },
  "Digital Marketing": { color: "#fb923c", glow: "rgba(251, 146, 60, 0.45)", short: "Market" },
  Languages: { color: "#38bdf8", glow: "rgba(56, 189, 248, 0.45)", short: "Lang" },
  Academics: { color: "#a78bfa", glow: "rgba(167, 139, 250, 0.45)", short: "Study" },
  Other: { color: "#f472b6", glow: "rgba(244, 114, 182, 0.45)", short: "Craft" },
};

export const HERO_CLASSES = {
  Coder: {
    name: "Coder",
    title: "Arcane Architect",
    focus: "Software, Python, Web & Data Systems",
    badgeClass: "badge-emerald",
    iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>`,
  },
  Designer: {
    name: "Designer",
    title: "Illusion Weaver",
    focus: "Graphic Design, UI/UX & 3D Visuals",
    badgeClass: "badge-gold",
    iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19l7-7 3 3-7 7-3-3z"></path><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"></path><path d="M2 2l7.586 7.586"></path></svg>`,
  },
  Editor: {
    name: "Editor",
    title: "Chronicle Cutter",
    focus: "Video Editing, Motion & Storytelling",
    badgeClass: "badge-purple",
    iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"></rect><polygon points="10 9 15 12 10 15 10 9"></polygon></svg>`,
  },
  Marketer: {
    name: "Marketer",
    title: "Guild Herald",
    focus: "Digital Strategy, Branding & Growth",
    badgeClass: "badge-gold",
    iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>`,
  },
  Linguist: {
    name: "Linguist",
    title: "Rune Scribe",
    focus: "Academic Writing, Rhetoric & Research",
    badgeClass: "badge-emerald",
    iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>`,
  },
  Scholar: {
    name: "Scholar",
    title: "Observatory Sage",
    focus: "Data Science, Finance & Public Speaking",
    badgeClass: "badge-purple",
    iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 3"></path></svg>`,
  },
};

export const AVATAR_OPTIONS = [
  { id: "wizard", label: "Mage", glyph: "🧙‍♂️" },
  { id: "technomancer", label: "Coder", glyph: "👩‍💻" },
  { id: "artisan", label: "Artist", glyph: "🎨" },
  { id: "director", label: "Editor", glyph: "🎬" },
  { id: "herald", label: "Herald", glyph: "📣" },
  { id: "scribe", label: "Scribe", glyph: "📚" },
  { id: "owl", label: "Owl", glyph: "🦉" },
  { id: "fox", label: "Fox", glyph: "🦊" },
  { id: "dragon", label: "Drake", glyph: "🐉" },
  { id: "knight", label: "Knight", glyph: "⚔️" },
  { id: "warden", label: "Warden", glyph: "🛡️" },
  { id: "star", label: "Astral", glyph: "🌟" },
];

/**
 * Trophy Shelf Badge Catalog (non-monetary achievement crests).
 */
export const BADGE_CATALOG = [
  {
    id: "First Quest",
    title: "First Quest",
    desc: "Completed your first skill exchange quest.",
    tier: "gold",
    icon: "⚔️",
  },
  {
    id: "Party Player",
    title: "Party Player",
    desc: "Completed a 3-hero circular Party Quest loop.",
    tier: "purple",
    icon: "🔄",
  },
  {
    id: "Guild Master",
    title: "Guild Master",
    desc: "Hosted and completed a campus Guild Class.",
    tier: "gold",
    icon: "🏛️",
  },
  {
    id: "Mentor",
    title: "Mentor",
    desc: "Taught 3+ heroes in Guild Classes.",
    tier: "emerald",
    icon: "🎓",
  },
  {
    id: "Speed Learner",
    title: "Speed Learner",
    desc: "Learned 2+ distinct skills through completed quests.",
    tier: "emerald",
    icon: "⚡",
  },
  {
    id: "Streak",
    title: "Streak",
    desc: "Completed 2+ quests in a winning learning streak.",
    tier: "gold",
    icon: "🔥",
  },
  {
    id: "Guild Initiate",
    title: "Guild Initiate",
    desc: "Joined the SkillQuest campus guild.",
    tier: "emerald",
    icon: "🛡️",
  },
  {
    id: "Pixel Artisan",
    title: "Pixel Artisan",
    desc: "Unlocked Adept or Master craft in Design.",
    tier: "gold",
    icon: "🎨",
  },
  {
    id: "Code Mentor",
    title: "Code Mentor",
    desc: "Unlocked Adept or Master craft in Programming.",
    tier: "emerald",
    icon: "💻",
  },
  {
    id: "Skill Polymath",
    title: "Skill Polymath",
    desc: "Added 3 or more abilities to your Skill Tree.",
    tier: "purple",
    icon: "🌳",
  },
  {
    id: "Quest Veteran",
    title: "Quest Veteran",
    desc: "Earned 500+ total progress XP.",
    tier: "gold",
    icon: "🏅",
  },
  {
    id: "Grand Scholar",
    title: "Grand Scholar",
    desc: "Reached 1,000+ progress XP across campus quests.",
    tier: "gold",
    icon: "👑",
  },
];

export const CAMPUS_REALMS = [
  {
    id: "citadel-code",
    name: "Citadel of Code",
    icon: "💻",
    x: 22,
    y: 26,
    departments: ["Computer Science", "Software Engineering", "Artificial Intelligence"],
    lore: "Towering server spires where Coders trade Python algorithms, web architectures, and mobile prototypes.",
  },
  {
    id: "atelier-illusions",
    name: "Atelier of Illusions",
    icon: "🎨",
    x: 75,
    y: 25,
    departments: ["Graphic & Visual Design", "Human-Computer Interaction", "Architecture", "Media Sciences"],
    lore: "Lantern-lit studios of color, vector craft, motion reels, and spatial 3D design.",
  },
  {
    id: "bazaar-voices",
    name: "Bazaar of Voices",
    icon: "📣",
    x: 78,
    y: 72,
    departments: ["Business Administration (BBA)", "Mass Communication", "Business Analytics", "Media & Communication"],
    lore: "A lively hall of campaigns, pitch decks, growth strategy, and digital storytelling.",
  },
  {
    id: "sanctum-scribes",
    name: "Sanctum of Scribes",
    icon: "📜",
    x: 23,
    y: 73,
    departments: ["English & Linguistics", "Psychology"],
    lore: "Quiet vaulted archives dedicated to academic prose, research methodology, and persuasive rhetoric.",
  },
  {
    id: "observatory-scholars",
    name: "Observatory of Scholars",
    icon: "🔭",
    x: 50,
    y: 48,
    departments: ["Data Science", "Electrical Engineering", "Accounting & Finance"],
    lore: "Central brass astrolabes where analysts, engineers, and debaters gather for cross-faculty quests.",
  },
];

export function getLevelInfo(xp) {
  const safeXp = Math.max(0, Number(xp) || 0);
  const xpPerLevel = 200;
  const level = Math.floor(safeXp / xpPerLevel) + 1;
  const currentLevelXp = safeXp % xpPerLevel;
  const progressPct = Math.round((currentLevelXp / xpPerLevel) * 100);

  let rankTitle = "Novice";
  if (level >= 8) rankTitle = "Grandmaster";
  else if (level >= 6) rankTitle = "Master";
  else if (level >= 5) rankTitle = "Vanguard";
  else if (level >= 4) rankTitle = "Adept";
  else if (level >= 3) rankTitle = "Journeyman";
  else if (level >= 2) rankTitle = "Apprentice";

  return {
    level,
    rankTitle,
    currentLevelXp,
    xpPerLevel,
    progressPct,
    totalXp: safeXp,
  };
}

/**
 * Helper to create normalized skill objects for seeded data & migrations.
 */
export function makeSkill(id, name, category = "Other", level = "Adept") {
  return {
    id,
    name: String(name ?? "").trim(),
    category: normalizeSkillCategory(category),
    level: SKILL_LEVELS.includes(level) ? level : "Adept",
  };
}

/**
 * 18 Realistic Pre-Seeded Pakistani University Demo Heroes
 */
export const SEED_HEROES = [
  {
    id: "hero-a",
    name: "Ayesha Tariq",
    email: "ayesha.tariq@campus.edu.pk",
    university: "NUST Islamabad",
    department: "Graphic & Visual Design",
    semester: 5,
    heroClass: "Designer",
    avatar: "🎨",
    xp: 680,
    offers: "Graphic Designing",
    wants: "Python Programming",
    offeredSkills: [
      makeSkill("sk-a1", "Graphic Designing", "Design", "Master"),
      makeSkill("sk-a2", "Brand Identity", "Design", "Adept"),
      makeSkill("sk-a3", "Typography Layout", "Design", "Novice"),
    ],
    wantedSkills: [
      makeSkill("wk-a1", "Python Programming", "Programming", "Novice"),
      makeSkill("wk-a2", "Creative Coding", "Programming", "Novice"),
    ],
    bio: "Brand identity and poster designer from SADA looking to automate creative workflows with Python.",
    badges: ["Guild Initiate", "Pixel Artisan", "First Quest", "Skill Polymath", "Quest Veteran"],
  },
  {
    id: "hero-b",
    name: "Bilal Siddiqui",
    email: "bilal.siddiqui@campus.edu.pk",
    university: "FAST-NUCES Lahore",
    department: "Computer Science",
    semester: 4,
    heroClass: "Coder",
    avatar: "👩‍💻",
    xp: 740,
    offers: "Python Programming",
    wants: "Graphic Designing",
    offeredSkills: [
      makeSkill("sk-b1", "Python Programming", "Programming", "Master"),
      makeSkill("sk-b2", "Flask APIs", "Programming", "Adept"),
      makeSkill("sk-b3", "Git Workflows", "Programming", "Adept"),
    ],
    wantedSkills: [
      makeSkill("wk-b1", "Graphic Designing", "Design", "Novice"),
      makeSkill("wk-b2", "UI Color Systems", "Design", "Adept"),
    ],
    bio: "CS sophomore building CLI tools and Flask apps; eager to learn clean typography and visual branding.",
    badges: ["Guild Initiate", "Code Mentor", "Party Player", "Skill Polymath", "Quest Veteran"],
  },
  {
    id: "hero-3",
    name: "Hamza Raza",
    email: "hamza.raza@campus.edu.pk",
    university: "COMSATS Islamabad",
    department: "Media & Communication",
    semester: 6,
    heroClass: "Editor",
    avatar: "🎬",
    xp: 520,
    offers: "Video Editing",
    wants: "Python Programming",
    offeredSkills: [
      makeSkill("sk-3a", "Video Editing", "Video Editing", "Master"),
      makeSkill("sk-3b", "Color Grading", "Video Editing", "Adept"),
    ],
    wantedSkills: [
      makeSkill("wk-3a", "Python Programming", "Programming", "Novice"),
    ],
    bio: "Premiere Pro and DaVinci Resolve editor crafting campus documentaries; wants to learn Python scripting.",
    badges: ["Guild Initiate", "Party Player", "Quest Veteran"],
  },
  {
    id: "hero-4",
    name: "Zainab Fatima",
    email: "zainab.fatima@campus.edu.pk",
    university: "UET Lahore",
    department: "Software Engineering",
    semester: 7,
    heroClass: "Coder",
    avatar: "🦉",
    xp: 920,
    offers: "Python Programming",
    wants: "Digital Marketing",
    offeredSkills: [
      makeSkill("sk-4a", "Python Programming", "Programming", "Master"),
      makeSkill("sk-4b", "Algorithm Design", "Programming", "Adept"),
    ],
    wantedSkills: [
      makeSkill("wk-4a", "Digital Marketing", "Digital Marketing", "Novice"),
    ],
    bio: "Final-year SE lead who loves mentoring beginners in Python while learning product launch storytelling.",
    badges: ["Guild Initiate", "Code Mentor", "Quest Veteran"],
  },
  {
    id: "hero-5",
    name: "Usman Farooq",
    email: "usman.farooq@campus.edu.pk",
    university: "IBA Karachi",
    department: "Business Administration (BBA)",
    semester: 6,
    heroClass: "Marketer",
    avatar: "📣",
    xp: 610,
    offers: "Digital Marketing",
    wants: "Video Editing",
    offeredSkills: [
      makeSkill("sk-5a", "Digital Marketing", "Digital Marketing", "Master"),
      makeSkill("sk-5b", "Social Campaign Growth", "Digital Marketing", "Adept"),
    ],
    wantedSkills: [
      makeSkill("wk-5a", "Video Editing", "Video Editing", "Adept"),
    ],
    bio: "Leads social campaigns for campus societies; seeking crisp short-form video editing techniques.",
    badges: ["Guild Initiate", "Party Player", "Quest Veteran"],
  },
  {
    id: "hero-6",
    name: "Maham Qureshi",
    email: "maham.qureshi@campus.edu.pk",
    university: "LUMS Lahore",
    department: "English & Linguistics",
    semester: 4,
    heroClass: "Linguist",
    avatar: "📚",
    xp: 470,
    offers: "Academic Writing",
    wants: "UI/UX Design",
    offeredSkills: [
      makeSkill("sk-6a", "Academic Writing", "Languages", "Master"),
      makeSkill("sk-6b", "Essay Structure", "Academics", "Adept"),
    ],
    wantedSkills: [
      makeSkill("wk-6a", "UI/UX Design", "Design", "Novice"),
    ],
    bio: "Peer writing fellow helping students polish research papers while exploring Figma wireframing.",
    badges: ["Guild Initiate", "First Quest"],
  },
  {
    id: "hero-7",
    name: "Saad Mahmood",
    email: "saad.mahmood@campus.edu.pk",
    university: "GIKI Topi",
    department: "Human-Computer Interaction",
    semester: 5,
    heroClass: "Designer",
    avatar: "🦊",
    xp: 830,
    offers: "UI/UX Design",
    wants: "Data Analysis",
    offeredSkills: [
      makeSkill("sk-7a", "UI/UX Design", "Design", "Master"),
      makeSkill("sk-7b", "Figma Prototyping", "Design", "Adept"),
    ],
    wantedSkills: [
      makeSkill("wk-7a", "Data Analysis", "Academics", "Adept"),
    ],
    bio: "Designs accessible student portals and design systems; wants to back usability studies with data.",
    badges: ["Guild Initiate", "Pixel Artisan", "Quest Veteran"],
  },
  {
    id: "hero-8",
    name: "Hira Nawaz",
    email: "hira.nawaz@campus.edu.pk",
    university: "NUST Islamabad",
    department: "Data Science",
    semester: 7,
    heroClass: "Scholar",
    avatar: "🌟",
    xp: 1040,
    offers: "Data Analysis",
    wants: "Academic Writing",
    offeredSkills: [
      makeSkill("sk-8a", "Data Analysis", "Academics", "Master"),
      makeSkill("sk-8b", "Pandas & Visualization", "Programming", "Adept"),
    ],
    wantedSkills: [
      makeSkill("wk-8a", "Academic Writing", "Languages", "Adept"),
    ],
    bio: "Works on pandas and visualization dashboards; preparing thesis manuscripts and seeking academic clarity.",
    badges: ["Guild Initiate", "Quest Veteran", "Grand Scholar"],
  },
  {
    id: "hero-9",
    name: "Daniyal Sheikh",
    email: "daniyal.sheikh@campus.edu.pk",
    university: "NED Karachi",
    department: "Electrical Engineering",
    semester: 6,
    heroClass: "Scholar",
    avatar: "🛡️",
    xp: 560,
    offers: "Public Speaking",
    wants: "Python Programming",
    offeredSkills: [
      makeSkill("sk-9a", "Public Speaking", "Languages", "Master"),
    ],
    wantedSkills: [
      makeSkill("wk-9a", "Python Programming", "Programming", "Novice"),
    ],
    bio: "Inter-university parliamentary debater coaching pitch confidence; learning Python for embedded telemetry.",
    badges: ["Guild Initiate", "Quest Veteran"],
  },
  {
    id: "hero-10",
    name: "Amna Javed",
    email: "amna.javed@campus.edu.pk",
    university: "FAST-NUCES Islamabad",
    department: "Computer Science",
    semester: 3,
    heroClass: "Coder",
    avatar: "🐉",
    xp: 310,
    offers: "Web Development",
    wants: "Graphic Designing",
    offeredSkills: [
      makeSkill("sk-10a", "Web Development", "Programming", "Adept"),
    ],
    wantedSkills: [
      makeSkill("wk-10a", "Graphic Designing", "Design", "Novice"),
    ],
    bio: "Builds responsive HTML/CSS/JS micro-sites and wants to sharpen poster and asset design skills.",
    badges: ["Guild Initiate"],
  },
  {
    id: "hero-11",
    name: "Fawad Hussain",
    email: "fawad.hussain@campus.edu.pk",
    university: "LUMS Lahore",
    department: "Accounting & Finance",
    semester: 5,
    heroClass: "Scholar",
    avatar: "🧙‍♂️",
    xp: 440,
    offers: "Excel & Financial Modeling",
    wants: "Python Programming",
    offeredSkills: [
      makeSkill("sk-11a", "Excel & Financial Modeling", "Academics", "Master"),
    ],
    wantedSkills: [
      makeSkill("wk-11a", "Python Programming", "Programming", "Novice"),
    ],
    bio: "Spreadsheet tactician automating valuation sheets and stepping into Python data pipelines.",
    badges: ["Guild Initiate"],
  },
  {
    id: "hero-12",
    name: "Sanaullah Baig",
    email: "sanaullah.baig@campus.edu.pk",
    university: "SZABIST Karachi",
    department: "Media Sciences",
    semester: 4,
    heroClass: "Editor",
    avatar: "⚔️",
    xp: 390,
    offers: "Motion Graphics",
    wants: "Web Development",
    offeredSkills: [
      makeSkill("sk-12a", "Motion Graphics", "Video Editing", "Adept"),
    ],
    wantedSkills: [
      makeSkill("wk-12a", "Web Development", "Programming", "Novice"),
    ],
    bio: "After Effects animator crafting title sequences who wants to publish interactive portfolio sites.",
    badges: ["Guild Initiate"],
  },
  {
    id: "hero-13",
    name: "Laiba Akhtar",
    email: "laiba.akhtar@campus.edu.pk",
    university: "Quaid-i-Azam University",
    department: "Psychology",
    semester: 6,
    heroClass: "Linguist",
    avatar: "🦉",
    xp: 510,
    offers: "Research & Citations",
    wants: "Video Editing",
    offeredSkills: [
      makeSkill("sk-13a", "Research & Citations", "Academics", "Adept"),
    ],
    wantedSkills: [
      makeSkill("wk-13a", "Video Editing", "Video Editing", "Novice"),
    ],
    bio: "Helps peers structure APA literature reviews while building educational YouTube explainers.",
    badges: ["Guild Initiate", "Quest Veteran"],
  },
  {
    id: "hero-14",
    name: "Taimoor Aslam",
    email: "taimoor.aslam@campus.edu.pk",
    university: "COMSATS Lahore",
    department: "Software Engineering",
    semester: 8,
    heroClass: "Coder",
    avatar: "🧙‍♂️",
    xp: 1180,
    offers: "Mobile App Dev",
    wants: "Public Speaking",
    offeredSkills: [
      makeSkill("sk-14a", "Mobile App Dev", "Programming", "Master"),
    ],
    wantedSkills: [
      makeSkill("wk-14a", "Public Speaking", "Languages", "Adept"),
    ],
    bio: "Final-year capstone lead building cross-platform apps; sharpening keynote presentation skills.",
    badges: ["Guild Initiate", "Code Mentor", "Quest Veteran", "Grand Scholar"],
  },
  {
    id: "hero-15",
    name: "Noor-ul-Ain Mirza",
    email: "noor.mirza@campus.edu.pk",
    university: "NCA Lahore",
    department: "Architecture",
    semester: 5,
    heroClass: "Designer",
    avatar: "🎨",
    xp: 640,
    offers: "3D Modeling",
    wants: "UI/UX Design",
    offeredSkills: [
      makeSkill("sk-15a", "3D Modeling", "Design", "Master"),
    ],
    wantedSkills: [
      makeSkill("wk-15a", "UI/UX Design", "Design", "Novice"),
    ],
    bio: "Blender and Rhino modeler curious about digital interface prototyping and spatial web design.",
    badges: ["Guild Initiate", "Pixel Artisan", "Quest Veteran"],
  },
  {
    id: "hero-16",
    name: "Kamran Haider",
    email: "kamran.haider@campus.edu.pk",
    university: "Bahria University",
    department: "Mass Communication",
    semester: 7,
    heroClass: "Marketer",
    avatar: "📣",
    xp: 770,
    offers: "Content Strategy",
    wants: "Graphic Designing",
    offeredSkills: [
      makeSkill("sk-16a", "Content Strategy", "Digital Marketing", "Master"),
    ],
    wantedSkills: [
      makeSkill("wk-16a", "Graphic Designing", "Design", "Novice"),
    ],
    bio: "Writes newsletters and community playbooks for student startups; learning visual layout design.",
    badges: ["Guild Initiate", "Quest Veteran"],
  },
  {
    id: "hero-17",
    name: "Eman Yousuf",
    email: "eman.yousuf@campus.edu.pk",
    university: "FAST-NUCES Karachi",
    department: "Artificial Intelligence",
    semester: 6,
    heroClass: "Scholar",
    avatar: "🌟",
    xp: 890,
    offers: "Data Analysis",
    wants: "UI/UX Design",
    offeredSkills: [
      makeSkill("sk-17a", "Data Analysis", "Academics", "Master"),
    ],
    wantedSkills: [
      makeSkill("wk-17a", "UI/UX Design", "Design", "Novice"),
    ],
    bio: "Explores ML evaluation metrics and wants to turn model outputs into intuitive student dashboards.",
    badges: ["Guild Initiate", "Quest Veteran"],
  },
  {
    id: "hero-18",
    name: "Zohaib Malik",
    email: "zohaib.malik@campus.edu.pk",
    university: "IBA Karachi",
    department: "Business Analytics",
    semester: 4,
    heroClass: "Marketer",
    avatar: "🦊",
    xp: 350,
    offers: "Presentation Design",
    wants: "Video Editing",
    offeredSkills: [
      makeSkill("sk-18a", "Presentation Design", "Other", "Adept"),
    ],
    wantedSkills: [
      makeSkill("wk-18a", "Video Editing", "Video Editing", "Novice"),
    ],
    bio: "Turns dense case competition decks into clear stories; learning pacing and cuts for pitch reels.",
    badges: ["Guild Initiate"],
  },
];

export const SEED_QUESTS = [
  {
    id: "quest-seed-1",
    mode: "duo",
    title: "Visual Craft x Python Foundations",
    status: "active",
    participants: [
      {
        heroId: "hero-a",
        role: "both",
        skillTaught: "Graphic Designing",
        skillLearned: "Python Programming",
        status: "accepted",
      },
      {
        heroId: "hero-b",
        role: "both",
        skillTaught: "Python Programming",
        skillLearned: "Graphic Designing",
        status: "accepted",
      },
    ],
    xpReward: 120,
    sessionsLogged: 1,
    notes: "Session 1 complete: covered grid layouts and Python functions.",
    messages: [
      {
        id: "msg-seed-1",
        senderId: "hero-a",
        senderName: "Ayesha Tariq",
        text: "Let's meet at the SADA design lab on Thursday at 3:30 PM!",
        createdAt: "2026-12-10T10:15:00Z",
      },
      {
        id: "msg-seed-2",
        senderId: "hero-b",
        senderName: "Bilal Siddiqui",
        text: "Sounds great, bringing my laptop with Python exercises ready.",
        createdAt: "2026-12-10T11:02:00Z",
      },
    ],
    createdAt: "2026-12-10T10:00:00Z",
  },
  {
    id: "quest-seed-2",
    mode: "party",
    title: "Party Loop: Video Editing → Python → Digital Marketing",
    status: "pending",
    participants: [
      {
        heroId: "hero-3",
        role: "both",
        skillTaught: "Video Editing",
        skillLearned: "Python Programming",
        status: "accepted",
      },
      {
        heroId: "hero-4",
        role: "both",
        skillTaught: "Python Programming",
        skillLearned: "Digital Marketing",
        status: "pending",
      },
      {
        heroId: "hero-5",
        role: "both",
        skillTaught: "Digital Marketing",
        skillLearned: "Video Editing",
        status: "pending",
      },
    ],
    xpReward: 180,
    sessionsLogged: 0,
    notes: "Waiting for Zainab and Usman to accept the Party Quest loop.",
    messages: [
      {
        id: "msg-seed-3",
        senderId: "hero-3",
        senderName: "Hamza Raza",
        text: "Can we kick off our 3-way session Saturday at 2 PM in the Student Center?",
        createdAt: "2026-12-12T14:35:00Z",
      },
    ],
    createdAt: "2026-12-12T14:30:00Z",
  },
  {
    id: "quest-seed-3",
    mode: "guild",
    title: "Guild Class: Graphic Designing Workshop",
    status: "active",
    participants: [
      {
        heroId: "hero-a",
        role: "teacher",
        skillTaught: "Graphic Designing",
        skillLearned: "Python Programming",
        status: "accepted",
      },
      {
        heroId: "hero-b",
        role: "learner",
        skillTaught: "Python Programming",
        skillLearned: "Graphic Designing",
        status: "accepted",
      },
      {
        heroId: "hero-10",
        role: "learner",
        skillTaught: "Web Development",
        skillLearned: "Graphic Designing",
        status: "accepted",
      },
    ],
    guildClass: {
      teacherId: "hero-a",
      skillTaught: "Graphic Designing",
      maxLearners: 5,
      returnWantSkill: true,
      wantedSkill: "Python Programming",
      returnMentorBadge: true,
    },
    xpReward: 150,
    sessionsLogged: 0,
    notes: "Open Guild Class: 3 seats left! Join if you offer Python Programming or want to learn layout basics.",
    messages: [
      {
        id: "msg-seed-4",
        senderId: "hero-a",
        senderName: "Ayesha Tariq",
        text: "Hosting a small Figma & poster design jam this Friday at 4 PM, Central Library Annex.",
        createdAt: "2026-12-13T09:00:00Z",
      },
    ],
    createdAt: "2026-12-13T08:50:00Z",
  },
  {
    id: "quest-seed-4",
    mode: "guild",
    title: "Guild Class: UI/UX Wireframing Basics",
    status: "completed",
    participants: [
      {
        heroId: "hero-7",
        role: "teacher",
        skillTaught: "UI/UX Design",
        skillLearned: "Mentor Badge",
        status: "accepted",
      },
      {
        heroId: "hero-6",
        role: "learner",
        skillTaught: "",
        skillLearned: "UI/UX Design",
        status: "accepted",
      },
      {
        heroId: "hero-15",
        role: "learner",
        skillTaught: "",
        skillLearned: "UI/UX Design",
        status: "accepted",
      },
      {
        heroId: "hero-17",
        role: "learner",
        skillTaught: "",
        skillLearned: "UI/UX Design",
        status: "accepted",
      },
    ],
    guildClass: {
      teacherId: "hero-7",
      skillTaught: "UI/UX Design",
      maxLearners: 4,
      returnWantSkill: false,
      wantedSkill: "",
      returnMentorBadge: true,
    },
    xpReward: 150,
    sessionsLogged: 2,
    notes: "All 3 learners shipped a clickable Figma prototype for their campus clubs.",
    messages: [],
    createdAt: "2026-12-04T16:00:00Z",
  },
  {
    id: "quest-seed-5",
    mode: "duo",
    title: "Web Dev x Graphic Design Sprint",
    status: "pending",
    participants: [
      {
        heroId: "hero-10",
        role: "both",
        skillTaught: "Web Development",
        skillLearned: "Graphic Designing",
        status: "accepted",
      },
      {
        heroId: "hero-a",
        role: "both",
        skillTaught: "Graphic Designing",
        skillLearned: "Web Development",
        status: "pending",
      },
    ],
    xpReward: 120,
    sessionsLogged: 0,
    notes: "Incoming Duo Quest invite from Amna Javed.",
    messages: [
      {
        id: "msg-seed-5",
        senderId: "hero-10",
        senderName: "Amna Javed",
        text: "Salam Ayesha! Want to trade responsive CSS layouts for poster typography this week?",
        createdAt: "2026-12-14T15:20:00Z",
      },
    ],
    createdAt: "2026-12-14T15:18:00Z",
  },
];
