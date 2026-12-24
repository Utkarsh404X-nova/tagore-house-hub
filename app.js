// Tagore House Hub
// Frontend uses only the Supabase publishable key.
// NEVER add a service_role or secret key here.

const SUPABASE_URL = "https://diayywipunanyrwhppxu.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_Tr9NIk2TXIXoMqzr69OxOQ_P515pysI";

const backendReady = Boolean(
  SUPABASE_URL &&
  SUPABASE_ANON_KEY &&
  window.supabase
);

const db = backendReady
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const ROLES = [
  "Girls Vice Captain",
  "Boys Vice Captain",
  "Girls CLA Captain",
  "Boys CLA Captain",
  "Girls House Captain",
  "Boys House Captain",
  "Girls House Publisher",
  "Boys House Publisher"
];

const $ = id => document.getElementById(id);

let cache = {
  students: [],
  leadership: [],
  duties: [],
  events: [],
  announcements: [],
  proposals: []
};

let isAdmin = false;
let currentStudent = null;

const IMAGE_BUCKET = "hub-images";
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

let currentHomepageImagePath = null;
let imageControlsBound = false;

// --------------------------------------------------
// GENERAL HELPERS
// --------------------------------------------------

function esc(v = "") {
  return String(v).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function points(s) {
  return Number(s.participation || 0) * 2 +
    Number(s.wins || 0) * 10 +
    Number(s.achievement_points || 0);
}

function ranked(list) {
  let last = null;
  let rank = 0;

  return [...list]
    .sort((a, b) =>
      points(b) - points(a) ||
      String(a.name).localeCompare(String(b.name))
    )
    .map((s, i) => {
      const p = points(s);
      if (p !== last) rank = i + 1;
      last = p;
      return { ...s, rank, points: p };
    });
}

function setStatus(id, msg) {
  const el = $(id);
  if (el) el.textContent = msg;
}

function ensureMessageElement(parentId, elementId) {
  let el = $(elementId);
  const parent = $(parentId);

  if (!el && parent) {
    el = document.createElement("p");
    el.id = elementId;
    el.setAttribute("role", "status");
    parent.appendChild(el);
  }

  return el;
}

function studentMessage(msg) {
  const el = ensureMessageElement(
    "studentAuthPanel",
    "studentAuthMessage"
  );
  if (el) el.textContent = msg;
}

function chatMessage(msg) {
  const el = ensureMessageElement(
    "studentChatPanel",
    "chatStatusMessage"
  );
  if (el) el.textContent = msg;
}

function emptyCard(msg) {
  return `<article class="info-card"><p>${esc(msg)}</p></article>`;
}

function formatDate(value) {
  if (!value) return "Date to be announced";

  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? esc(value)
    : date.toLocaleDateString();
}

// --------------------------------------------------
// MAIN WEBSITE RENDERING
// --------------------------------------------------

function render() {
  const leadershipGrid = $("leadershipGrid");

  if (leadershipGrid) {
    leadershipGrid.innerHTML = ROLES.map(role => {
      const x = cache.leadership.find(v => v.role === role);

      const image = x?.photo_url
        ? `<img class="avatar" src="${esc(x.photo_url)}" alt="${esc(x?.student_name || role)}" loading="lazy" referrerpolicy="no-referrer">`
        : `<div class="avatar">T</div>`;

      return `
        <article class="leader-card">
          ${image}
          <h3>${esc(role)}</h3>
          <p>${x?.student_name ? esc(x.student_name) : "To be announced"}</p>
          <p>${x?.class_name ? esc(x.class_name) : ""}</p>
        </article>
      `;
    }).join("");
  }

  const list = (items, kind) => items.length
    ? items.map(x => `
        <article class="info-card">
          <span class="tag">
            ${esc(kind === "duty" ? "ASSEMBLY DUTY" : x.status || kind.toUpperCase())}
          </span>
          <h3>${esc(x.title)}</h3>
          <p>${kind === "duty" ? "Assigned to: " + esc(x.assigned_to || "") : ""}</p>
          <p>${formatDate(x.event_date || x.duty_date)}</p>
          <p>${esc(x.details || x.notes || "")}</p>
        </article>
      `).join("")
    : emptyCard("Nothing has been published here yet.");

  if ($("dutiesGrid")) {
    $("dutiesGrid").innerHTML = list(cache.duties, "duty");
  }

  if ($("eventsGrid")) {
    $("eventsGrid").innerHTML = list(cache.events, "event");
  }

  if ($("announcementsGrid")) {
    $("announcementsGrid").innerHTML = cache.announcements.length
      ? cache.announcements.map(x => `
          <article class="info-card">
            <span class="tag">ANNOUNCEMENT</span>
            <h3>${esc(x.title)}</h3>
            <p>${esc(x.body)}</p>
            <p>${formatDate(x.created_at)}</p>
          </article>
        `).join("")
      : emptyCard("No announcements yet.");
  }

  const ranks = ranked(cache.students);

  if ($("leaderboardBody")) {
    $("leaderboardBody").innerHTML = ranks.length
      ? ranks.map(s => `
          <tr>
            <td>${s.rank}</td>
            <td>${esc(s.name)}</td>
            <td>${esc(s.class_name)}</td>
            <td>${Number(s.participation || 0)}</td>
            <td>${Number(s.wins || 0)}</td>
            <td><b>${s.points}</b></td>
          </tr>
        `).join("")
      : `<tr><td colspan="6">No public student profiles have been added.</td></tr>`;
  }

  if ($("statStudents")) {
    $("statStudents").textContent = cache.students.length;
  }

  if ($("statEvents")) {
    $("statEvents").textContent = cache.events.length;
  }

  if ($("statDuties")) {
    $("statDuties").textContent =
      cache.duties.filter(x => x.duty_date).length;
  }

  if ($("statPoints")) {
    $("statPoints").textContent =
      cache.students.reduce((n, student) => n + points(student), 0);
  }

  if (isAdmin) renderAdminLists();
}

async function fetchTable(table, select = "*") {
  const { data, error } = await db.from(table).select(select);
  if (error) throw error;
  return data || [];
}

async function loadAll() {
  if (!db) {
    render();
    return;
  }

  try {
    const [
      students,
      leadership,
      duties,
      events,
      announcements
    ] = await Promise.all([
      fetchTable(isAdmin ? "students" : "students_public"),
      fetchTable("leadership"),
      fetchTable("assembly_duties"),
      fetchTable("events"),
      fetchTable("announcements")
    ]);

    cache = {
      ...cache,
      students,
      leadership,
      duties,
      events,
      announcements
    };

    await loadSiteImages();
    render();

  } catch (e) {
    console.error("Website data loading error:", e);
    setStatus("adminMessage", "Could not load database: " + e.message);
  }
}

// --------------------------------------------------
// ADMIN-MANAGED WEBSITE IMAGES
// --------------------------------------------------

function getHomepageImageElement() {
  return document.querySelector(".hero-image img");
}

async function loadSiteImages() {
  if (!db) return;

  const { data, error } = await db
    .from("site_images")
    .select("image_key, storage_path")
    .eq("image_key", "homepage")
    .maybeSingle();

  if (error) {
    console.warn("Homepage image setting could not be loaded:", error.message);
    return;
  }

  currentHomepageImagePath = data?.storage_path || null;

  if (data?.storage_path) {
    const { data: publicData } = db.storage
      .from(IMAGE_BUCKET)
      .getPublicUrl(data.storage_path);

    const img = getHomepageImageElement();

    if (img && publicData?.publicUrl) {
      img.src = publicData.publicUrl;
      img.style.display = "block";
    }
  }
}

function imageFileIsValid(file) {
  if (!file) return "Please choose an image.";

  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return "Use a JPG, PNG, or WEBP image.";
  }

  if (file.size > MAX_IMAGE_SIZE) {
    return "Image must be 5 MB or smaller.";
  }

  return "";
}

function createImagePath(file, prefix) {
  const extension = file.type === "image/png"
    ? "png"
    : file.type === "image/webp" ? "webp" : "jpg";

  return `${prefix}/${Date.now()}-${crypto.randomUUID()}.${extension}`;
}

async function uploadImage(file, prefix) {
  const validationError = imageFileIsValid(file);
  if (validationError) throw new Error(validationError);

  const path = createImagePath(file, prefix);

  const { error } = await db.storage
    .from(IMAGE_BUCKET)
    .upload(path, file, {
      cacheControl: "3600",
      contentType: file.type,
      upsert: false
    });

  if (error) throw error;

  const { data } = db.storage
    .from(IMAGE_BUCKET)
    .getPublicUrl(path);

  return {
    path,
    url: data.publicUrl
  };
}

async function removeStoredImage(path) {
  if (!path) return;

  const { error } = await db.storage
    .from(IMAGE_BUCKET)
    .remove([path]);

  if (error) {
    console.warn("Old image could not be removed:", error.message);
  }
}

function renderImageManagement() {
  const host = $("imageManagementPanel");
  if (!host || !isAdmin) return;

  const roleOptions = ROLES.map(role =>
    `<option value="${esc(role)}">${esc(role)}</option>`
  ).join("");

  host.innerHTML = `
    <div class="manage-box">
      <h4>Homepage main photograph</h4>
      <p class="muted">Upload or replace the large Tagore House homepage photograph. JPG, PNG, or WEBP; maximum 5 MB.</p>

      <div class="manage-row">
        <input
          id="homepageImageFile"
          type="file"
          accept="image/jpeg,image/png,image/webp"
        >

        <button
          type="button"
          class="approve-btn"
          id="uploadHomepageImage"
        >Upload / Replace</button>

        <button
          type="button"
          class="delete-btn"
          id="deleteHomepageImage"
        >Remove custom image</button>
      </div>

      <p id="homepageImageStatus" class="muted" role="status"></p>
    </div>

    <div class="manage-box">
      <h4>Student council photographs</h4>
      <p class="muted">Choose a council position, then upload its photograph. The existing position name and class details are preserved.</p>

      <div class="manage-row">
        <select id="councilImageRole">${roleOptions}</select>

        <input
          id="councilImageFile"
          type="file"
          accept="image/jpeg,image/png,image/webp"
        >

        <button
          type="button"
          class="approve-btn"
          id="uploadCouncilImage"
        >Upload / Replace</button>

        <button
          type="button"
          class="delete-btn"
          id="deleteCouncilImage"
        >Remove photo</button>
      </div>

      <p id="councilImageStatus" class="muted" role="status"></p>
    </div>
  `;

  if (imageControlsBound) return;
  imageControlsBound = true;

  const stableAdminHost = $("manageLists");

  stableAdminHost.addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (!button) return;

    // Upload or replace homepage image
    if (button.id === "uploadHomepageImage") {
      const file = $("homepageImageFile")?.files?.[0];
      const status = $("homepageImageStatus");

      if (!file) {
        if (status) status.textContent = "Choose an image first.";
        return;
      }

      button.disabled = true;

      if (status) status.textContent = "Uploading image...";

      try {
        const uploaded = await uploadImage(file, "homepage");

        const { data: { user } } = await db.auth.getUser();

        const { error } = await db.from("site_images").upsert({
          image_key: "homepage",
          storage_path: uploaded.path,
          updated_at: new Date().toISOString(),
          updated_by: user?.id || null
        }, {
          onConflict: "image_key"
        });

        if (error) {
          await removeStoredImage(uploaded.path);
          throw error;
        }

        const oldPath = currentHomepageImagePath;
        currentHomepageImagePath = uploaded.path;

        const img = getHomepageImageElement();

        if (img) {
          img.src = uploaded.url;
          img.style.display = "block";
        }

        if (oldPath && oldPath !== uploaded.path) {
          await removeStoredImage(oldPath);
        }

        if (status) {
          status.textContent = "Homepage photograph updated.";
        }

        $("homepageImageFile").value = "";

      } catch (error) {
        if (status) {
          status.textContent = "Upload failed: " + error.message;
        }

      } finally {
        button.disabled = false;
      }
    }

    // Remove homepage image
    if (button.id === "deleteHomepageImage") {
      if (!confirm("Remove the custom homepage photograph?")) return;

      const status = $("homepageImageStatus");
      button.disabled = true;

      try {
        const { error } = await db
          .from("site_images")
          .delete()
          .eq("image_key", "homepage");

        if (error) throw error;

        await removeStoredImage(currentHomepageImagePath);
        currentHomepageImagePath = null;

        const img = getHomepageImageElement();

        if (img) {
          img.src = "images/tagore-house.jpg";
          img.style.display = "block";
        }

        if (status) {
          status.textContent = "Custom homepage photograph removed. The default image will be used.";
        }

      } catch (error) {
        if (status) {
          status.textContent = "Could not remove image: " + error.message;
        }

      } finally {
        button.disabled = false;
      }
    }

    // Upload or replace council photograph
    if (button.id === "uploadCouncilImage") {
      const role = $("councilImageRole")?.value;
      const file = $("councilImageFile")?.files?.[0];
      const status = $("councilImageStatus");

      if (!file) {
        if (status) status.textContent = "Choose an image first.";
        return;
      }

      button.disabled = true;

      if (status) {
        status.textContent = "Uploading council photograph...";
      }

      try {
        const uploaded = await uploadImage(file, "council");

        const existing = cache.leadership.find(
          item => item.role === role
        ) || {};

        const { error } = await db.from("leadership").upsert({
          role,
          student_name: existing.student_name || null,
          class_name: existing.class_name || null,
          photo_url: uploaded.url
        }, {
          onConflict: "role"
        });

        if (error) {
          await removeStoredImage(uploaded.path);
          throw error;
        }

        await loadAll();

        if (status) {
          status.textContent = `${role} photograph updated.`;
        }

        $("councilImageFile").value = "";

      } catch (error) {
        if (status) {
          status.textContent = "Upload failed: " + error.message;
        }

      } finally {
        button.disabled = false;
      }
    }

    // Remove council photograph
    if (button.id === "deleteCouncilImage") {
      const role = $("councilImageRole")?.value;
      const status = $("councilImageStatus");

      if (!confirm(`Remove the photograph for ${role}?`)) return;

      button.disabled = true;

      try {
        const { error } = await db
          .from("leadership")
          .update({ photo_url: null })
          .eq("role", role);

        if (error) throw error;

        await loadAll();

        if (status) {
          status.textContent = `${role} photograph removed.`;
        }

      } catch (error) {
        if (status) {
          status.textContent = "Could not remove photograph: " + error.message;
        }

      } finally {
        button.disabled = false;
      }
    }
  });
}

// --------------------------------------------------
// ROLE OPTIONS
// --------------------------------------------------

function fillRoles() {
  const roleSelect = $("leaderRole");
  if (!roleSelect) return;

  roleSelect.innerHTML = ROLES
    .map(r => `<option>${esc(r)}</option>`)
    .join("");
}

// --------------------------------------------------
// ADMIN AUTHENTICATION
// --------------------------------------------------

async function ensureAdmin() {
  const { data: { user } } = await db.auth.getUser();

  if (!user) return false;

  const { data, error } = await db
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) throw error;

  return Boolean(data);
}

async function showAdminPanel() {
  isAdmin = true;

  if ($("adminPanel")) {
    $("adminPanel").hidden = false;
  }

  if ($("adminOpen")) {
    $("adminOpen").textContent = "Admin signed in";
  }

  await loadAll();
}

function hideAdminPanel() {
  isAdmin = false;

  if ($("adminPanel")) {
    $("adminPanel").hidden = true;
  }

  if ($("adminOpen")) {
    $("adminOpen").textContent = "Admin sign in";
  }
}

$("adminOpen").addEventListener("click", () => {
  if (!$("loginDialog").open) {
    $("loginDialog").showModal();
  }
});

$("loginClose").addEventListener("click", () => {
  $("loginDialog").close();
});

$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();

  if (!db) {
    setStatus("loginMessage", "Database is not connected.");
    return;
  }

  const f = new FormData(e.currentTarget);

  const { error } = await db.auth.signInWithPassword({
    email: f.get("email"),
    password: f.get("password")
  });

  if (error) {
    setStatus("loginMessage", error.message);
    return;
  }

  try {
    const allowed = await ensureAdmin();

    if (!allowed) {
      await db.auth.signOut();

      setStatus(
        "loginMessage",
        "This account has not been approved as an administrator."
      );

      return;
    }

    $("loginDialog").close();

    await showAdminPanel();

    $("adminPanel")?.scrollIntoView({
      behavior: "smooth"
    });

  } catch (err) {
    setStatus("loginMessage", err.message);
  }
});

$("logout").addEventListener("click", async () => {
  if (db) await db.auth.signOut();

  hideAdminPanel();
  hideStudentPanels();
});

// --------------------------------------------------
// ADMIN FORMS AND RECORD MANAGEMENT
// --------------------------------------------------

function formRow(form) {
  const obj = Object.fromEntries(
    new FormData(form).entries()
  );

  for (const k of [
    "participation",
    "wins",
    "achievement_points"
  ]) {
    if (k in obj) {
      obj[k] = Number(obj[k] || 0);
    }
  }

  if ("display_public" in obj) {
    obj.display_public = new FormData(form).has("display_public");
  }

  for (const k of ["duty_date", "event_date"]) {
    if (obj[k] === "") {
      obj[k] = null;
    }
  }

  return obj;
}

async function saveForm(formId, table, success) {
  const form = $(formId);
  const row = formRow(form);

  const { error } = await db
    .from(table)
    .insert(row);

  if (error) throw error;

  form.reset();

  setStatus("adminMessage", success);

  await loadAll();
}

async function deleteRecord(table, id) {
  if (!confirm("Delete this record? This cannot be undone.")) {
    return;
  }

  const { error } = await db
    .from(table)
    .delete()
    .eq("id", id);

  if (error) {
    setStatus("adminMessage", error.message);
    return;
  }

  setStatus("adminMessage", "Record deleted.");

  await loadAll();
}

function renderAdminLists() {
  const groups = [
    ["Students", "students", "name"],
    ["Assembly duties", "assembly_duties", "title"],
    ["Events", "events", "title"],
    ["Announcements", "announcements", "title"]
  ];

  const normalLists = groups.map(([label, table, key]) => {
    const rows = cache[
      table === "assembly_duties" ? "duties" : table
    ] || [];

    return `
      <div class="manage-box">
        <h4>${label}</h4>

        ${
          rows.length
            ? rows.map(x => `
                <div class="manage-row">
                  <span>${esc(x[key])}</span>

                  <button
                    class="delete-btn"
                    data-table="${table}"
                    data-id="${esc(x.id)}"
                  >Delete</button>
                </div>
              `).join("")
            : `<span class="muted">No records</span>`
        }
      </div>
    `;
  }).join("");

  $("manageLists").innerHTML = `
    ${normalLists}

    <div class="manage-box">
      <h4>Website image management</h4>
      <div id="imageManagementPanel">Loading image controls...</div>
    </div>

    <div class="manage-box">
      <h4>Student registration approvals</h4>
      <div id="studentApprovalList">Loading student requests...</div>
    </div>

    <div class="manage-box">
      <h4>Student chat moderation</h4>
      <div id="adminChatList">Loading chat messages...</div>
    </div>
  `;

  renderImageManagement();

  $("manageLists")
    .querySelectorAll("[data-table]")
    .forEach(b => {
      b.addEventListener("click", () =>
        deleteRecord(b.dataset.table, b.dataset.id)
      );
    });

  loadProposals();
  loadStudentApprovals();
  loadAdminChat();
}

// --------------------------------------------------
// IDEA / PROPOSAL MODERATION
// --------------------------------------------------

async function loadProposals() {
  if (!db || !isAdmin) return;

  const { data, error } = await db
    .from("proposals")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    $("proposalAdminList").textContent = error.message;
    return;
  }

  cache.proposals = data || [];

  $("proposalAdminList").innerHTML = cache.proposals.length
    ? cache.proposals.map(p => `
        <div class="manage-row">
          <span>
            <b>${esc(p.title)}</b> —
            ${esc(p.display_name || "Anonymous")}
            <small>(${esc(p.status)})</small>
          </span>

          <span>
            ${
              p.status === "pending"
                ? `<button class="approve-btn" data-approve="${esc(p.id)}">Approve</button>`
                : ""
            }

            <button
              class="delete-btn"
              data-proposal-delete="${esc(p.id)}"
            >Delete</button>
          </span>
        </div>

        <p class="muted">${esc(p.description)}</p>
      `).join("")
    : "No idea submissions yet.";

  $("proposalAdminList")
    .querySelectorAll("[data-approve]")
    .forEach(b => {
      b.addEventListener("click", async () => {
        const { error } = await db
          .from("proposals")
          .update({ status: "approved" })
          .eq("id", b.dataset.approve);

        if (error) {
          setStatus("adminMessage", error.message);
        } else {
          setStatus("adminMessage", "Idea approved.");
          await loadProposals();
        }
      });
    });

  $("proposalAdminList")
    .querySelectorAll("[data-proposal-delete]")
    .forEach(b => {
      b.addEventListener("click", async () => {
        if (!confirm("Delete this suggestion?")) return;

        const { error } = await db
          .from("proposals")
          .delete()
          .eq("id", b.dataset.proposalDelete);

        if (error) {
          setStatus("adminMessage", error.message);
        } else {
          await loadProposals();
        }
      });
    });
}

// --------------------------------------------------
// STUDENT APPROVAL MANAGEMENT
// --------------------------------------------------

async function loadStudentApprovals() {
  if (!db || !isAdmin || !$("studentApprovalList")) return;

  const { data, error } = await db
    .from("student_profiles")
    .select("user_id, full_name, class_name, status, created_at")
    .eq("status", "pending")
    .order("created_at", { ascending: true });

  if (error) {
    $("studentApprovalList").textContent = error.message;
    return;
  }

  if (!data || !data.length) {
    $("studentApprovalList").textContent =
      "There are no pending student registrations.";

    return;
  }

  $("studentApprovalList").innerHTML = data.map(p => `
    <div class="manage-row">
      <span>
        <b>${esc(p.full_name)}</b>
        — Class ${esc(p.class_name)}
        <small>(${formatDate(p.created_at)})</small>
      </span>

      <span>
        <button
          class="approve-btn"
          data-student-approve="${esc(p.user_id)}"
        >Approve</button>

        <button
          class="delete-btn"
          data-student-reject="${esc(p.user_id)}"
        >Reject</button>
      </span>
    </div>
  `).join("");

  $("studentApprovalList")
    .querySelectorAll("[data-student-approve]")
    .forEach(b => {
      b.addEventListener("click", () =>
        reviewStudent(b.dataset.studentApprove, "approved")
      );
    });

  $("studentApprovalList")
    .querySelectorAll("[data-student-reject]")
    .forEach(b => {
      b.addEventListener("click", () =>
        reviewStudent(b.dataset.studentReject, "rejected")
      );
    });
}

async function reviewStudent(userId, status) {
  const action = status === "approved" ? "approve" : "reject";

  if (!confirm(`Are you sure you want to ${action} this student?`)) {
    return;
  }

  const { data: { user } } = await db.auth.getUser();

  if (!user) {
    setStatus("adminMessage", "Admin session expired. Please sign in again.");
    return;
  }

  const { error } = await db
    .from("student_profiles")
    .update({
      status,
      reviewed_at: new Date().toISOString(),
      reviewed_by: user.id
    })
    .eq("user_id", userId);

  if (error) {
    setStatus("adminMessage", error.message);
    return;
  }

  setStatus("adminMessage", `Student ${status}.`);

  await loadStudentApprovals();
}

// --------------------------------------------------
// ADMIN CHAT MODERATION
// --------------------------------------------------

async function loadAdminChat() {
  if (!db || !isAdmin || !$("adminChatList")) return;

  const { data: messages, error } = await db
    .from("chat_messages")
    .select("id, user_id, message, created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    $("adminChatList").textContent = error.message;
    return;
  }

  if (!messages || !messages.length) {
    $("adminChatList").textContent = "No chat messages yet.";
    return;
  }

  const userIds = [...new Set(messages.map(m => m.user_id))];

  const { data: profiles, error: profileError } = await db
    .from("student_profiles")
    .select("user_id, full_name")
    .in("user_id", userIds);

  if (profileError) {
    $("adminChatList").textContent = profileError.message;
    return;
  }

  const names = new Map(
    (profiles || []).map(p => [p.user_id, p.full_name])
  );

  $("adminChatList").innerHTML = messages.map(m => `
    <div class="manage-box">
      <div class="manage-row">
        <b>${esc(names.get(m.user_id) || "Student")}</b>
        <small>${formatDate(m.created_at)}</small>

        <button
          class="delete-btn"
          data-chat-delete="${esc(m.id)}"
        >Delete message</button>
      </div>

      <p>${esc(m.message)}</p>
    </div>
  `).join("");

  $("adminChatList")
    .querySelectorAll("[data-chat-delete]")
    .forEach(b => {
      b.addEventListener("click", async () => {
        if (!confirm("Delete this chat message?")) return;

        const { error } = await db
          .from("chat_messages")
          .delete()
          .eq("id", b.dataset.chatDelete);

        if (error) {
          setStatus("adminMessage", error.message);
        } else {
          setStatus("adminMessage", "Chat message deleted.");
          await loadAdminChat();
        }
      });
    });
}

// --------------------------------------------------
// STUDENT REGISTRATION AND LOGIN
// --------------------------------------------------

function hideStudentPanels() {
  currentStudent = null;

  if ($("studentChatPanel")) {
    $("studentChatPanel").hidden = true;
  }

  if ($("studentAuthPanel")) {
    $("studentAuthPanel").hidden = false;
  }
}

async function showStudentAccount(user) {
  if (!db || !user) return;

  const { data: profile, error } = await db
    .from("student_profiles")
    .select("user_id, full_name, class_name, status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    studentMessage("Could not check student approval: " + error.message);
    return;
  }

  if (!profile) {
    studentMessage(
      "This account does not have a student registration. Use the student registration form or the admin login if you are an administrator."
    );

    return;
  }

  currentStudent = profile;

  if (profile.status === "pending") {
    $("studentChatPanel").hidden = true;
    $("studentAuthPanel").hidden = false;

    studentMessage(
      "Your registration is waiting for admin approval. Chat access will open after approval."
    );

    return;
  }

  if (profile.status === "rejected") {
    $("studentChatPanel").hidden = true;
    $("studentAuthPanel").hidden = false;

    studentMessage(
      "Your registration was not approved. Please contact your House administrator."
    );

    return;
  }

  if (profile.status !== "approved") {
    studentMessage("Your account status could not be verified.");
    return;
  }

  $("studentAuthPanel").hidden = true;
  $("studentChatPanel").hidden = false;

  chatMessage(
    `Signed in as ${profile.full_name} — Class ${profile.class_name}.`
  );

  await loadStudentChat();
}

$("studentSignupForm").addEventListener("submit", async e => {
  e.preventDefault();

  if (!db) {
    studentMessage("Database is not connected.");
    return;
  }

  const form = e.currentTarget;
  const f = new FormData(form);

  const fullName = String(f.get("full_name") || "").trim();
  const className = String(f.get("class_name") || "").trim();
  const email = String(f.get("email") || "").trim();
  const password = String(f.get("password") || "");
  const confirmPassword = String(f.get("confirm_password") || "");

  if (password !== confirmPassword) {
    studentMessage("The passwords do not match.");
    return;
  }

  if (password.length < 6) {
    studentMessage("Password must contain at least 6 characters.");
    return;
  }

  studentMessage("Creating your student registration...");

  const { data, error } = await db.auth.signUp({
    email,
    password,
    options: {
      data: {
        account_type: "student",
        full_name: fullName,
        class_name: className
      }
    }
  });

  if (error) {
    studentMessage(error.message);
    return;
  }

  form.reset();

  if (data.session && data.user) {
    studentMessage("Registration created. Checking approval status...");
    await showStudentAccount(data.user);
  } else {
    studentMessage(
      "Registration submitted. Check your email for the confirmation link if email confirmation is enabled. Your chat access will remain locked until an administrator approves your registration."
    );
  }
});

$("studentLoginForm").addEventListener("submit", async e => {
  e.preventDefault();

  if (!db) {
    studentMessage("Database is not connected.");
    return;
  }

  const f = new FormData(e.currentTarget);

  const { data, error } = await db.auth.signInWithPassword({
    email: String(f.get("email") || "").trim(),
    password: String(f.get("password") || "")
  });

  if (error) {
    studentMessage(error.message);
    return;
  }

  if (!data.user) {
    studentMessage("Could not verify this account.");
    return;
  }

  await showStudentAccount(data.user);
});

// --------------------------------------------------
// STUDENT CHAT
// --------------------------------------------------

async function loadStudentChat() {
  if (!db || !currentStudent || currentStudent.status !== "approved") {
    return;
  }

  const { data: messages, error } = await db
    .from("chat_messages")
    .select("id, user_id, message, created_at")
    .order("created_at", { ascending: true })
    .limit(100);

  if (error) {
    chatMessage("Could not load chat: " + error.message);
    return;
  }

  const box = $("chatMessages");

  if (!messages || !messages.length) {
    box.innerHTML = `<p class="muted">No messages yet. Start the conversation respectfully.</p>`;
    return;
  }

  box.innerHTML = messages.map(m => {
    const own = m.user_id === currentStudent.user_id;
    const sender = own ? "You" : "Student";

    return `
      <article class="chat-bubble ${own ? "own-message" : ""}">
        <b>${sender}</b>
        <p>${esc(m.message)}</p>
        <small>${formatDate(m.created_at)}</small>
      </article>
    `;
  }).join("");

  box.scrollTop = box.scrollHeight;
}

$("chatForm").addEventListener("submit", async e => {
  e.preventDefault();

  if (!db || !currentStudent || currentStudent.status !== "approved") {
    chatMessage("Only approved student accounts can send messages.");
    return;
  }

  const form = e.currentTarget;
  const f = new FormData(form);
  const message = String(f.get("message") || "").trim();

  if (!message) {
    chatMessage("Please type a message first.");
    return;
  }

  if (message.length > 1000) {
    chatMessage("Messages must be 1000 characters or fewer.");
    return;
  }

  const { error } = await db
    .from("chat_messages")
    .insert({
      user_id: currentStudent.user_id,
      message
    });

  if (error) {
    chatMessage("Could not send message: " + error.message);
    return;
  }

  form.reset();

  chatMessage("Message sent.");

  await loadStudentChat();
});

$("studentLogout").addEventListener("click", async () => {
  if (db) await db.auth.signOut();

  hideStudentPanels();
  hideAdminPanel();

  studentMessage("You have signed out.");
});

// --------------------------------------------------
// EXISTING ADMIN FORM EVENTS
// --------------------------------------------------

$("studentForm").addEventListener("submit", async e => {
  e.preventDefault();

  try {
    await saveForm(
      "studentForm",
      "students",
      "Student profile saved."
    );

  } catch (x) {
    setStatus("adminMessage", x.message);
  }
});

$("dutyForm").addEventListener("submit", async e => {
  e.preventDefault();

  try {
    await saveForm(
      "dutyForm",
      "assembly_duties",
      "Assembly duty added."
    );

  } catch (x) {
    setStatus("adminMessage", x.message);
  }
});

$("eventForm").addEventListener("submit", async e => {
  e.preventDefault();

  try {
    await saveForm(
      "eventForm",
      "events",
      "Event added."
    );

  } catch (x) {
    setStatus("adminMessage", x.message);
  }
});

$("announcementForm").addEventListener("submit", async e => {
  e.preventDefault();

  try {
    await saveForm(
      "announcementForm",
      "announcements",
      "Announcement published."
    );

  } catch (x) {
    setStatus("adminMessage", x.message);
  }
});

$("leaderForm").addEventListener("submit", async e => {
  e.preventDefault();

  const row = Object.fromEntries(
    new FormData(e.currentTarget).entries()
  );

  const existingLeader = cache.leadership.find(
    item => item.role === row.role
  );

  if (!row.photo_url && existingLeader?.photo_url) {
    row.photo_url = existingLeader.photo_url;
  }

  try {
    const { error } = await db
      .from("leadership")
      .upsert(row, {
        onConflict: "role"
      });

    if (error) throw error;

    e.currentTarget.reset();

    setStatus("adminMessage", "Leadership position updated.");

    await loadAll();

  } catch (x) {
    setStatus("adminMessage", x.message);
  }
});

$("proposalForm").addEventListener("submit", async e => {
  e.preventDefault();

  if (!db) {
    setStatus(
      "proposalMessage",
      "Ideas can be submitted after the site database is connected."
    );

    return;
  }

  const row = Object.fromEntries(
    new FormData(e.currentTarget).entries()
  );

  try {
    const { error } = await db
      .from("proposals")
      .insert(row);

    if (error) throw error;

    e.currentTarget.reset();

    setStatus(
      "proposalMessage",
      "Thanks! Your idea has been submitted for admin review."
    );

  } catch (x) {
    setStatus("proposalMessage", "Could not submit: " + x.message);
  }
});

// --------------------------------------------------
// RESTORE EXISTING LOGIN SESSION AFTER PAGE REFRESH
// --------------------------------------------------

async function restoreSession() {
  if (!db) {
    render();
    return;
  }

  try {
    const { data: { user } } = await db.auth.getUser();

    if (!user) {
      await loadAll();
      return;
    }

    const admin = await ensureAdmin();

    if (admin) {
      await showAdminPanel();
      return;
    }

    await loadAll();
    await showStudentAccount(user);

  } catch (error) {
    console.error("Session restore error:", error);
    render();
  }
}

// --------------------------------------------------
// START WEBSITE
// --------------------------------------------------

fillRoles();
restoreSession();
