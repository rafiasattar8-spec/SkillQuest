/**
 * SkillQuest — Input Validation & Inline Form Feedback (validation.js)
 * Enforces clean, accessible client-side validation across hero creation,
 * profile editing, skill management, quest proposals, and message threads.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function cleanText(value, maxLen = 300) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function clearFormErrors(form) {
  if (!(form instanceof HTMLFormElement)) return;
  form.querySelectorAll(".form-error-banner").forEach((el) => el.remove());
  form.querySelectorAll(".is-invalid").forEach((el) => {
    el.classList.remove("is-invalid");
    el.removeAttribute("aria-invalid");
  });
}

export function showFormError(form, message, fieldName = "") {
  if (!(form instanceof HTMLFormElement)) return;
  clearFormErrors(form);

  const banner = document.createElement("div");
  banner.className = "form-error-banner";
  banner.setAttribute("role", "alert");
  banner.textContent = message;
  form.prepend(banner);

  if (fieldName) {
    const field = form.elements.namedItem(fieldName);
    if (
      field instanceof HTMLInputElement ||
      field instanceof HTMLTextAreaElement ||
      field instanceof HTMLSelectElement
    ) {
      field.classList.add("is-invalid");
      field.setAttribute("aria-invalid", "true");
      field.focus();
    }
  }
}

export function validateHeroProfileInput(data, { requireSkills = false } = {}) {
  const name = cleanText(data.name, 60);
  const email = cleanText(data.email, 100).toLowerCase();
  const department = cleanText(data.department, 80);
  const university = cleanText(data.university || "Campus Guild", 80);
  const semester = Number(data.semester);
  const bio = cleanText(data.bio, 280);

  if (name.length < 2) {
    return { ok: false, field: "name", error: "Hero Name must be at least 2 characters." };
  }
  if (!EMAIL_RE.test(email)) {
    return { ok: false, field: "email", error: "Please enter a valid university email address." };
  }
  if (department.length < 2) {
    return { ok: false, field: "department", error: "Please enter your academic department." };
  }
  if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
    return { ok: false, field: "semester", error: "Semester must be between 1 and 8." };
  }
  if (bio.length < 8) {
    return { ok: false, field: "bio", error: "Short bio must be at least 8 characters." };
  }

  if (requireSkills) {
    const offers = cleanText(data.offers, 50);
    const wants = cleanText(data.wants, 50);
    if (offers.length < 2) {
      return { ok: false, field: "offers", error: "First Ability Offered must be at least 2 characters." };
    }
    if (wants.length < 2) {
      return { ok: false, field: "wants", error: "First Skill Wanted must be at least 2 characters." };
    }
    if (offers.toLowerCase() === wants.toLowerCase()) {
      return {
        ok: false,
        field: "wants",
        error: "Your wanted skill should be different from the ability you offer.",
      };
    }
    return {
      ok: true,
      values: { name, email, department, university, semester, bio, offers, wants },
    };
  }

  return {
    ok: true,
    values: { name, email, department, university, semester, bio },
  };
}

export function validateSkillEntry(nameRaw, existingSkills = [], ignoreSkillId = "") {
  const name = cleanText(nameRaw, 50);
  if (name.length < 2) {
    return { ok: false, error: "Skill name must be at least 2 characters." };
  }
  const duplicate = existingSkills.some(
    (s) => s.id !== ignoreSkillId && String(s.name || "").trim().toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    return { ok: false, error: `"${name}" is already in this skill list.` };
  }
  return { ok: true, name };
}

export function validateMessageText(raw) {
  const text = cleanText(raw, 280);
  if (text.length < 2) {
    return { ok: false, error: "Please enter a short message (at least 2 characters)." };
  }
  return { ok: true, text };
}
