"use strict";

// ==========================================
// CONFIGURATION
// ==========================================

const API = "/api";

const STATUS = ["Persiapan", "On Progress", "Menunggu BAST", "Selesai", "Hold"];

const STATUS_COLORS = {
  Persiapan: "#e7b93f",
  "On Progress": "#4f8fe9",
  "Menunggu BAST": "#a18af4",
  Selesai: "#20c997",
  Hold: "#ef6a91",
};

let db = {
  projects: [],
  sales: [],
  users: [],
};

let currentUser = null;
let toastTimer = null;
let isLoading = false;

const $ = (id) => document.getElementById(id);

// ==========================================
// HELPER FUNCTIONS
// ==========================================

const money = (value) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

const todayISO = () => {
  const d = new Date();

  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const dateFmt = (value) =>
  value
    ? new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString(
        "id-ID",
        {
          day: "2-digit",
          month: "short",
          year: "numeric",
        },
      )
    : "—";

const esc = (value = "") =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );

const profit = (p) => Number(p.contract || 0) - Number(p.hpp || 0);

const margin = (p) =>
  Number(p.contract) > 0 ? (profit(p) / Number(p.contract)) * 100 : 0;

const isAdmin = () => currentUser?.role === "super_admin";

// ==========================================
// DATA MAPPING
// ==========================================

function toProject(row) {
  return {
    id: String(row.id),
    number: row.spk_number,
    name: row.project_name,
    client: row.client_name || "",
    salesId: row.sales_id == null ? "" : String(row.sales_id),
    salesName: row.sales_name || "",
    contract: Number(row.contract_value) || 0,
    hpp: Number(row.hpp) || 0,
    start: row.start_date ? String(row.start_date).slice(0, 10) : "",
    deadline: row.deadline ? String(row.deadline).slice(0, 10) : "",
    status: row.status,
    notes: row.notes || "",
  };
}

function toSales(row) {
  return {
    id: String(row.id),
    name: row.name,
    phone: row.phone || "",
    email: row.email || "",
    active: Boolean(row.is_active),
  };
}

// ==========================================
// API REQUEST
// ==========================================

async function api(path, options = {}) {
  const config = {
    method: options.method || "GET",
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
    },
  };

  if (options.body !== undefined) {
    config.headers["Content-Type"] = "application/json";
    config.body = JSON.stringify(options.body);
  }

  let response;

  try {
    response = await fetch(`${API}${path}`, config);
  } catch (error) {
    throw new Error(
      "Tidak dapat terhubung ke server. Periksa koneksi dan pastikan backend berjalan.",
    );
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(
      data.message || `Permintaan gagal (${response.status})`,
    );

    error.status = response.status;
    error.data = data;

    throw error;
  }

  return data;
}

// ==========================================
// NOTIFICATION
// ==========================================

function toast(message) {
  const el = $("toast");

  if (!el) {
    console.log(message);
    return;
  }

  el.textContent = message;
  el.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    el.classList.remove("show");
  }, 2800);
}

// ==========================================
// LOGIN UI
// ==========================================

function showLogin() {
  const screen = $("loginScreen");

  if (!screen) return;

  screen.hidden = false;
  screen.style.display = "grid";
}

function hideLogin() {
  const screen = $("loginScreen");

  if (!screen) return;

  screen.hidden = true;
  screen.style.display = "none";
}

function installLoginAndAccountUI() {
  if (!$("loginScreen")) {
    const screen = document.createElement("div");

    screen.id = "loginScreen";

    screen.style.cssText = `
      position:fixed;
      inset:0;
      z-index:10000;
      background:#080d1d;
      display:none;
      place-items:center;
      padding:24px;
      box-sizing:border-box;
    `;

    screen.innerHTML = `
      <form id="loginForm"
        style="
          width:min(420px,100%);
          box-sizing:border-box;
          background:#111a2d;
          border:1px solid #26334d;
          border-radius:18px;
          padding:30px;
          color:#fff;
          font-family:inherit;
        ">

        <div style="
          font-size:12px;
          letter-spacing:2px;
          color:#9b8cff;
          font-weight:700;
          margin-bottom:10px;
        ">
          PROJECTTRACK PRO
        </div>

        <h2 style="margin:0 0 8px;font-size:25px">
          Masuk ke akun
        </h2>

        <p style="margin:0 0 24px;color:#9aa4b8;font-size:13px">
          Login untuk mengakses dashboard dan data proyek.
        </p>

        <label for="loginUsername">Username</label>

        <input
          id="loginUsername"
          name="username"
          autocomplete="username"
          required
          style="
            box-sizing:border-box;
            width:100%;
            padding:12px;
            border-radius:9px;
            border:1px solid #35415c;
            background:#080d1d;
            color:white;
            margin:8px 0 16px;
          "
        >

        <label for="loginPassword">Password</label>

        <input
          id="loginPassword"
          name="password"
          type="password"
          autocomplete="current-password"
          required
          style="
            box-sizing:border-box;
            width:100%;
            padding:12px;
            border-radius:9px;
            border:1px solid #35415c;
            background:#080d1d;
            color:white;
            margin:8px 0 18px;
          "
        >

        <button
          type="submit"
          style="
            width:100%;
            padding:12px;
            border:0;
            border-radius:9px;
            background:#9b8cff;
            color:#111827;
            font-weight:700;
            cursor:pointer;
          "
        >
          Login
        </button>

        <p
          id="loginError"
          role="alert"
          style="color:#ff7b91;font-size:13px;min-height:18px"
        ></p>
      </form>
    `;

    document.body.appendChild(screen);
  }

  const topActions = document.querySelector(".top-actions");

  if (topActions && !$("accountBadge")) {
    const badge = document.createElement("span");

    badge.id = "accountBadge";

    badge.style.cssText =
      "align-self:center;font-size:12px;color:var(--muted,#9aa4b8);margin:0 8px";

    topActions.prepend(badge);

    const logout = document.createElement("button");

    logout.id = "logoutBtn";
    logout.type = "button";
    logout.className = "btn btn-ghost";
    logout.textContent = "Logout";

    topActions.appendChild(logout);
  }

  const loginForm = $("loginForm");

  if (loginForm && !loginForm.dataset.bound) {
    loginForm.dataset.bound = "true";

    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      $("loginError").textContent = "";

      const button = loginForm.querySelector('button[type="submit"]');

      button.disabled = true;
      button.textContent = "Memproses...";

      try {
        await api("/auth/login", {
          method: "POST",
          body: {
            username: $("loginUsername").value.trim(),
            password: $("loginPassword").value,
          },
        });

        await initializeApp();
      } catch (error) {
        $("loginError").textContent = error.message;
      } finally {
        button.disabled = false;
        button.textContent = "Login";
      }
    });
  }
}

// ==========================================
// SALES HELPER
// ==========================================

function salesName(id) {
  const sales = db.sales.find((s) => s.id === String(id));

  return (
    sales?.name ||
    db.projects.find((p) => p.salesId === String(id))?.salesName ||
    "—"
  );
}

// ==========================================
// DASHBOARD FILTER
// ==========================================

function filteredProjects() {
  const period = $("periodFilter")?.value || "all";
  const now = new Date();

  return db.projects.filter((p) => {
    if (
      period === "year" &&
      p.start &&
      !p.start.startsWith(String(now.getFullYear()))
    ) {
      return false;
    }

    if (
      period === "month" &&
      p.start &&
      !p.start.startsWith(todayISO().slice(0, 7))
    ) {
      return false;
    }

    return true;
  });
}

// ==========================================
// DASHBOARD
// ==========================================

function renderDashboard() {
  if (!$("totalContract")) return;

  const projects = filteredProjects();

  const total = projects.reduce((a, p) => a + Number(p.contract), 0);

  const hpp = projects.reduce((a, p) => a + Number(p.hpp), 0);

  const prof = total - hpp;

  const active = projects.filter(
    (p) => !["Selesai", "Hold"].includes(p.status),
  ).length;

  const near = projects.filter((p) => {
    if (!p.deadline) return false;

    if (["Selesai", "Hold"].includes(p.status)) {
      return false;
    }

    const days =
      (new Date(`${p.deadline}T00:00:00`) -
        new Date(`${todayISO()}T00:00:00`)) /
      86400000;

    return days >= 0 && days <= 7;
  }).length;

  $("totalContract").textContent = money(total);

  if ($("contractSub")) {
    $("contractSub").textContent = `${projects.length} SPK tercatat`;
  }

  if ($("totalHpp")) {
    $("totalHpp").textContent = money(hpp);
  }

  if ($("totalProfit")) {
    $("totalProfit").textContent = money(prof);
  }

  if ($("profitSub")) {
    $("profitSub").textContent =
      `Margin keseluruhan ${total ? ((prof / total) * 100).toFixed(1) : 0}%`;
  }

  if ($("activeProjects")) {
    $("activeProjects").innerHTML = `${active} <small>Aktif</small>`;
  }

  if ($("deadlineSub")) {
    $("deadlineSub").textContent = `${near} mendekati deadline`;
  }

  // Sales composition

  const activeSales = db.sales.filter((s) => s.active);

  const maxComposition = Math.max(
    total,
    ...activeSales.map((s) =>
      projects
        .filter((p) => p.salesId === s.id)
        .reduce((a, p) => a + Number(p.contract), 0),
    ),
    1,
  );

  if ($("salesComposition")) {
    $("salesComposition").innerHTML =
      activeSales
        .map((s) => {
          const ps = projects.filter((p) => p.salesId === s.id);

          const c = ps.reduce((a, p) => a + Number(p.contract), 0);

          const h = ps.reduce((a, p) => a + Number(p.hpp), 0);

          return `
            <div class="composition-row">
              <div class="composition-name">
                ${esc(s.name)}
              </div>

              <div class="composition-track">
                <span class="seg-contract"
                  style="width:${(c / maxComposition) * 100}%">
                </span>

                <span class="seg-hpp"
                  style="width:${(h / maxComposition) * 100}%">
                </span>

                <span class="seg-profit"
                  style="width:${(Math.max(0, c - h) / maxComposition) * 100}%">
                </span>
              </div>

              <div class="composition-value">
                <b>${money(c)}</b>
                ${ps.length} SPK
              </div>
            </div>
          `;
        })
        .join("") || '<p class="muted">Belum ada sales aktif.</p>';
  }

  // Status distribution

  if ($("statusDistribution")) {
    $("statusDistribution").innerHTML = STATUS.map((st) => {
      const count = projects.filter((p) => p.status === st).length;

      const pct = projects.length ? (count / projects.length) * 100 : 0;

      return `
          <div>
            <div class="status-item-top">
              <span>${esc(st)}</span>
              <b>${count} SPK (${pct.toFixed(0)}%)</b>
            </div>

            <div class="progress-track">
              <div
                class="progress-fill"
                style="
                  width:${pct}%;
                  background:${STATUS_COLORS[st] || "#888"}
                "
              ></div>
            </div>
          </div>
        `;
    }).join("");
  }

  // Deadline list

  if ($("deadlineList")) {
    const deadlines = projects
      .filter((p) => p.deadline && !["Selesai", "Hold"].includes(p.status))
      .sort((a, b) => a.deadline.localeCompare(b.deadline))
      .slice(0, 4);

    $("deadlineList").innerHTML =
      deadlines
        .map((p) => {
          const days = Math.ceil(
            (new Date(`${p.deadline}T00:00:00`) -
              new Date(`${todayISO()}T00:00:00`)) /
              86400000,
          );

          const tag =
            days < 0
              ? `Terlambat ${Math.abs(days)} hari`
              : days === 0
                ? "Hari ini"
                : `${days} hari lagi`;

          return `
            <div class="deadline-item">
              <div>
                <div class="deadline-title">
                  ${esc(p.name)}
                </div>

                <div class="deadline-meta">
                  ${esc(p.number)} • ${dateFmt(p.deadline)}
                </div>
              </div>

              <span class="deadline-tag ${
                days < 0 ? "tag-danger" : days <= 7 ? "tag-warn" : ""
              }">
                ${tag}
              </span>
            </div>
          `;
        })
        .join("") ||
      '<p class="muted">Tidak ada deadline yang perlu dipantau.</p>';
  }

  // Top projects

  if ($("topProjects")) {
    $("topProjects").innerHTML =
      [...projects]
        .sort((a, b) => profit(b) - profit(a))
        .slice(0, 4)
        .map(
          (p) => `
            <div class="top-project-item">
              <div>
                <div class="top-title">
                  ${esc(p.name)}
                </div>

                <div class="top-meta">
                  ${esc(salesName(p.salesId))} • ${esc(p.number)}
                </div>
              </div>

              <span class="profit-value">
                ${money(profit(p))}
              </span>
            </div>
          `,
        )
        .join("") || '<p class="muted">Belum ada proyek.</p>';
  }

  // Sales chart

  const maxSales = Math.max(
    ...activeSales.map((s) =>
      projects
        .filter((p) => p.salesId === s.id)
        .reduce((a, p) => a + Number(p.contract), 0),
    ),
    1,
  );

  if ($("salesBars")) {
    $("salesBars").innerHTML =
      activeSales
        .map((s) => {
          const c = projects
            .filter((p) => p.salesId === s.id)
            .reduce((a, p) => a + Number(p.contract), 0);

          return `
            <div class="bar-row">
              <span>${esc(s.name)}</span>

              <div class="bar-track">
                <div
                  class="bar-fill"
                  style="width:${(c / maxSales) * 100}%"
                ></div>
              </div>

              <b>${money(c)}</b>
            </div>
          `;
        })
        .join("") || '<p class="muted">Belum ada data sales.</p>';
  }
}

// ==========================================
// PROJECT MANAGEMENT
// ==========================================

function renderProjects() {
  if (!$("projectsTable")) return;

  const q = ($("projectSearch")?.value || "").toLowerCase().trim();

  const sid = $("projectSalesFilter")?.value || "";
  const status = $("projectStatusFilter")?.value || "";

  const list = db.projects.filter(
    (p) =>
      (!sid || p.salesId === sid) &&
      (!status || p.status === status) &&
      [p.number, p.name, p.client, salesName(p.salesId)]
        .join(" ")
        .toLowerCase()
        .includes(q),
  );

  $("projectsTable").innerHTML =
    list
      .map(
        (p) => `
          <tr>
            <td>
              <strong>${esc(p.number)}</strong>
              <small>${esc(p.name)}</small>
            </td>

            <td>${esc(p.client || "—")}</td>

            <td>${esc(salesName(p.salesId))}</td>

            <td>${money(p.contract)}</td>

            <td>${money(p.hpp)}</td>

            <td class="profit-value">
              ${money(profit(p))}
            </td>

            <td>${dateFmt(p.deadline)}</td>

            <td>
              <span
                class="status-pill"
                style="color:${STATUS_COLORS[p.status] || "#888"}"
              >
                ${esc(p.status)}
              </span>
            </td>

            <td>
              <div class="table-actions">
                <button
                  class="mini-btn"
                  data-action="edit-project"
                  data-id="${esc(p.id)}"
                >
                  Edit
                </button>

                <button
                  class="mini-btn"
                  data-action="export-spk"
                  data-id="${esc(p.id)}"
                >
                  SPK PDF
                </button>

                ${
                  isAdmin()
                    ? `
                      <button
                        class="mini-btn"
                        data-action="delete-project"
                        data-id="${esc(p.id)}"
                      >
                        Hapus
                      </button>
                    `
                    : ""
                }
              </div>
            </td>
          </tr>
        `,
      )
      .join("") ||
    '<tr><td colspan="9" class="muted">Belum ada data SPK.</td></tr>';

  if ($("projectCount")) {
    $("projectCount").textContent =
      `Menampilkan ${list.length} dari ${db.projects.length} proyek`;
  }
}

// ==========================================
// SALES MANAGEMENT
// ==========================================

function renderSales() {
  if (!$("salesTable")) return;

  const active = db.sales.filter((s) => s.active);

  const totalProfit = db.projects.reduce((a, p) => a + profit(p), 0);

  if ($("salesCards")) {
    $("salesCards").innerHTML = `
      <div class="sales-summary">
        <span>SALES AKTIF</span>
        <strong>${active.length}</strong>
        <small>Dari ${db.sales.length} sales terdaftar</small>
      </div>

      <div class="sales-summary">
        <span>TOTAL PROYEK</span>
        <strong>${db.projects.length}</strong>
        <small>Seluruh SPK tersimpan</small>
      </div>

      <div class="sales-summary">
        <span>TOTAL PROFIT</span>
        <strong>${money(totalProfit)}</strong>
        <small>Akumulasi profit seluruh proyek</small>
      </div>
    `;
  }

  $("salesTable").innerHTML =
    db.sales
      .map((s) => {
        const projects = db.projects.filter((p) => p.salesId === s.id);

        const contract = projects.reduce((a, p) => a + Number(p.contract), 0);

        const prof = projects.reduce((a, p) => a + profit(p), 0);

        return `
          <tr>
            <td><strong>${esc(s.name)}</strong></td>

            <td>${projects.length}</td>

            <td>${money(contract)}</td>

            <td class="profit-value">
              ${money(prof)}
            </td>

            <td>
              <span class="status-pill ${
                s.active ? "sales-active" : "sales-inactive"
              }">
                ${s.active ? "Aktif" : "Nonaktif"}
              </span>
            </td>

            <td>
              <div class="table-actions">
                ${
                  isAdmin()
                    ? `
                      <button
                        class="mini-btn"
                        data-action="edit-sales"
                        data-id="${esc(s.id)}"
                      >
                        Edit
                      </button>

                      <button
                        class="mini-btn"
                        data-action="toggle-sales"
                        data-id="${esc(s.id)}"
                      >
                        ${s.active ? "Nonaktifkan" : "Aktifkan"}
                      </button>

                      <button
                        class="mini-btn"
                        data-action="delete-sales"
                        data-id="${esc(s.id)}"
                      >
                        Hapus
                      </button>
                    `
                    : "—"
                }
              </div>
            </td>
          </tr>
        `;
      })
      .join("") ||
    '<tr><td colspan="6" class="muted">Belum ada data sales.</td></tr>';
}

// ==========================================
// USER MANAGEMENT
// ==========================================

function renderUsers() {
  if (!isAdmin() || !$("usersTable")) return;

  $("usersTable").innerHTML =
    db.users
      .map(
        (u) => `
          <tr>
            <td><strong>${esc(u.name)}</strong></td>

            <td>${esc(u.username)}</td>

            <td>
              ${u.role === "super_admin" ? "Super Admin" : "User"}
            </td>

            <td>
              <span class="status-pill ${
                u.is_active ? "sales-active" : "sales-inactive"
              }">
                ${u.is_active ? "Aktif" : "Nonaktif"}
              </span>
            </td>

            <td>
              <div class="table-actions">
                <button
                  class="mini-btn"
                  data-action="edit-user"
                  data-id="${esc(u.id)}"
                >
                  Edit
                </button>

                <button
                  class="mini-btn"
                  data-action="reset-user-password"
                  data-id="${esc(u.id)}"
                >
                  Reset Password
                </button>

                <button
                  class="mini-btn"
                  data-action="toggle-user"
                  data-id="${esc(u.id)}"
                >
                  ${u.is_active ? "Nonaktifkan" : "Aktifkan"}
                </button>
              </div>
            </td>
          </tr>
        `,
      )
      .join("") ||
    '<tr><td colspan="5" class="muted">Belum ada pengguna.</td></tr>';
}

// ==========================================
// SELECT OPTIONS
// ==========================================

function refreshSalesOptions() {
  if ($("spkSales")) {
    const active = db.sales.filter((s) => s.active);

    $("spkSales").innerHTML = active.length
      ? '<option value="">Pilih Sales</option>' +
        active
          .map(
            (s) => `
              <option value="${esc(s.id)}">
                ${esc(s.name)}
              </option>
            `,
          )
          .join("")
      : '<option value="">Belum ada sales aktif</option>';
  }

  if ($("projectSalesFilter")) {
    const previousValue = $("projectSalesFilter").value;

    $("projectSalesFilter").innerHTML =
      '<option value="">Semua Sales</option>' +
      db.sales
        .map(
          (s) => `
            <option value="${esc(s.id)}">
              ${esc(s.name)}${s.active ? "" : " (Nonaktif)"}
            </option>
          `,
        )
        .join("");

    $("projectSalesFilter").value = previousValue;
  }
}

// ==========================================
// ROLE PERMISSIONS
// ==========================================

function applyPermissions() {
  const admin = isAdmin();

  ["addSalesBtn", "usersNav"].forEach((id) => {
    if ($(id)) {
      $(id).hidden = !admin;
    }
  });

  ["addSpkBtn", "addSpkBtn2"].forEach((id) => {
    if ($(id)) {
      $(id).hidden = !currentUser;
    }
  });

  if ($("accountBadge")) {
    $("accountBadge").textContent = currentUser
      ? `${currentUser.name} · ${admin ? "Super Admin" : "User"}`
      : "";
  }

  if ($("logoutBtn")) {
    $("logoutBtn").hidden = !currentUser;
  }

  // Hapus tombol demo karena data berasal dari database.

  if ($("resetDemoBtn")) {
    $("resetDemoBtn").remove();
  }

  const footer = document.querySelector(".footer");

  if (footer) {
    footer.innerHTML =
      "ProjectTrack Pro <span>•</span> Data tersimpan di database server";
  }
}

// ==========================================
// RENDER ALL
// ==========================================

function renderAll() {
  refreshSalesOptions();
  renderDashboard();
  renderProjects();
  renderSales();
  renderUsers();
  applyPermissions();
}

// ==========================================
// PROJECT MODAL
// ==========================================

function openSpk(id = "") {
  if (!currentUser) return;

  const p = db.projects.find((x) => x.id === String(id));

  if (!p && !db.sales.some((sales) => sales.active)) {
    toast("Belum ada Sales aktif. Tambahkan Sales terlebih dahulu.");

    if (isAdmin()) {
      switchPage("sales");
    }

    return;
  }

  $("spkForm").reset();

  $("spkId").value = p?.id || "";

  $("spkModalTitle").textContent = p ? "Edit SPK" : "Tambah SPK";

  if (p) {
    Object.entries({
      spkNumber: p.number,
      spkName: p.name,
      spkClient: p.client,
      spkSales: p.salesId,
      spkContract: p.contract,
      spkHpp: p.hpp,
      spkStart: p.start,
      spkDeadline: p.deadline,
      spkStatus: p.status,
      spkNotes: p.notes,
    }).forEach(([id, value]) => {
      if ($(id)) {
        $(id).value = value ?? "";
      }
    });
  }

  updatePreview();
  showModal("spkModal");
}

function updatePreview() {
  if (!$("spkContract") || !$("spkHpp")) return;

  const contract = Number($("spkContract").value) || 0;

  const hpp = Number($("spkHpp").value) || 0;

  if ($("previewProfit")) {
    $("previewProfit").textContent = money(contract - hpp);
  }

  if ($("previewMargin")) {
    $("previewMargin").textContent = `${(contract
      ? ((contract - hpp) / contract) * 100
      : 0
    ).toFixed(1)}%`;
  }
}

// ==========================================
// SALES MODAL
// ==========================================

function openSales(id = "") {
  if (!isAdmin()) return;

  const s = db.sales.find((x) => x.id === String(id));

  $("salesForm").reset();

  $("salesId").value = s?.id || "";
  $("salesName").value = s?.name || "";

  $("salesModalTitle").textContent = s ? "Edit Sales" : "Tambah Sales";

  showModal("salesModal");
}

// ==========================================
// USER MODAL
// ==========================================

function openUser(id = "") {
  if (!isAdmin()) return;

  const u = db.users.find((x) => String(x.id) === String(id));

  $("userForm").reset();

  $("userId").value = u?.id || "";

  $("userModalTitle").textContent = u ? "Edit User" : "Tambah User";

  $("userPassword").required = !u;

  $("newUserPasswordLabel").hidden = Boolean(u);

  $("userName").value = u?.name || "";
  $("userUsername").value = u?.username || "";
  $("userRole").value = u?.role || "user";

  showModal("userModal");
}

function openPasswordReset(id) {
  if (!isAdmin()) return;

  $("passwordForm").reset();
  $("passwordUserId").value = id;

  showModal("passwordModal");
}

// ==========================================
// LOAD DATABASE
// ==========================================

async function loadData() {
  const [projectsResult, salesResult] = await Promise.all([
    api("/projects"),
    api("/sales"),
  ]);

  db.projects = (projectsResult.projects || []).map(toProject);

  db.sales = (salesResult.sales || []).map(toSales);

  if (isAdmin()) {
    const usersResult = await api("/users");

    db.users = usersResult.users || [];
  } else {
    db.users = [];
  }

  renderAll();
}

// ==========================================
// INITIALIZE APPLICATION
// ==========================================

async function initializeApp() {
  if (isLoading) return;

  isLoading = true;

  try {
    const result = await api("/auth/me");

    currentUser = result.user;

    if (!currentUser) {
      throw new Error("Sesi login tidak valid.");
    }

    await loadData();

    hideLogin();
  } catch (error) {
    if (error.status === 401) {
      currentUser = null;

      db = {
        projects: [],
        sales: [],
        users: [],
      };

      renderAll();
      showLogin();
    } else {
      toast(error.message || "Gagal memuat aplikasi.");
      console.error("Initialization error:", error);
    }
  } finally {
    isLoading = false;
  }
}

// ==========================================
// LOGOUT
// ==========================================

async function logoutUser() {
  try {
    await api("/auth/logout", {
      method: "POST",
      body: {},
    });
  } catch (error) {
    console.error("Logout error:", error);
  } finally {
    currentUser = null;

    db = {
      projects: [],
      sales: [],
      users: [],
    };

    renderAll();
    showLogin();
  }
}

// ==========================================
// SAVE PROJECT
// ==========================================

async function saveProject(event) {
  event.preventDefault();

  if (!currentUser) return;

  const id = $("spkId").value;

  const contract = Number($("spkContract").value);

  const hpp = Number($("spkHpp").value);

  if (
    hpp > contract &&
    !confirm("HPP lebih besar dari nilai kontrak. Tetap simpan?")
  ) {
    return;
  }

  const payload = {
    spk_number: $("spkNumber").value.trim(),
    project_name: $("spkName").value.trim(),
    client_name: $("spkClient").value.trim(),

    sales_id: $("spkSales").value ? Number($("spkSales").value) : null,

    contract_value: contract,
    hpp,

    start_date: $("spkStart").value || null,
    deadline: $("spkDeadline").value || null,

    status: $("spkStatus").value,
    notes: $("spkNotes").value.trim(),
  };

  try {
    await api(id ? `/projects/${id}` : "/projects", {
      method: id ? "PUT" : "POST",
      body: payload,
    });

    closeModal("spkModal");

    await loadData();

    toast(id ? "SPK berhasil diperbarui." : "SPK berhasil ditambahkan.");
  } catch (error) {
    toast(error.message);
  }
}

// ==========================================
// DELETE PROJECT
// ==========================================

async function deleteProject(id) {
  if (!isAdmin()) return;

  if (!confirm("Hapus SPK ini? Tindakan ini tidak dapat dibatalkan.")) {
    return;
  }

  try {
    await api(`/projects/${id}`, {
      method: "DELETE",
    });

    await loadData();

    toast("SPK berhasil dihapus.");
  } catch (error) {
    toast(error.message);
  }
}

// ==========================================
// SAVE SALES
// ==========================================

async function saveSales(event) {
  event.preventDefault();

  if (!isAdmin()) return;

  const id = $("salesId").value;
  const name = $("salesName").value.trim();

  if (!name) {
    toast("Nama Sales wajib diisi.");
    return;
  }

  try {
    await api(id ? `/sales/${id}` : "/sales", {
      method: id ? "PUT" : "POST",
      body: { name },
    });

    closeModal("salesModal");

    await loadData();

    toast(id ? "Nama sales diperbarui." : "Sales berhasil ditambahkan.");
  } catch (error) {
    toast(error.message);
  }
}

// ==========================================
// TOGGLE SALES STATUS
// ==========================================

async function toggleSales(id) {
  if (!isAdmin()) return;

  const s = db.sales.find((x) => x.id === String(id));

  if (!s) return;

  try {
    await api(`/sales/${id}/status`, {
      method: "PATCH",
      body: {
        is_active: !s.active,
      },
    });

    await loadData();

    toast(`Sales ${s.active ? "dinonaktifkan" : "diaktifkan"}.`);
  } catch (error) {
    toast(error.message);
  }
}

// ==========================================
// DELETE SALES
// ==========================================

async function deleteSales(id) {
  if (!isAdmin()) return;

  if (!confirm("Hapus sales ini?")) return;

  try {
    await api(`/sales/${id}`, {
      method: "DELETE",
    });

    await loadData();

    toast("Sales berhasil dihapus.");
  } catch (error) {
    toast(error.message);
  }
}

// ==========================================
// SAVE USER
// ==========================================

async function saveUser(event) {
  event.preventDefault();

  if (!isAdmin()) return;

  const id = $("userId").value;
  const name = $("userName").value.trim();
  const username = $("userUsername").value.trim();
  const role = $("userRole").value;

  try {
    if (id) {
      const existing = db.users.find((u) => String(u.id) === String(id));

      if (!existing) {
        throw new Error("Data pengguna tidak ditemukan.");
      }

      await api(`/users/${id}`, {
        method: "PUT",
        body: {
          name,
          username,
          role,
          is_active: existing.is_active,
        },
      });
    } else {
      await api("/users", {
        method: "POST",
        body: {
          name,
          username,
          password: $("userPassword").value,
          role,
        },
      });
    }

    closeModal("userModal");

    await loadData();

    toast(id ? "Data pengguna diperbarui." : "Pengguna berhasil dibuat.");
  } catch (error) {
    toast(error.message);
  }
}

// ==========================================
// TOGGLE USER STATUS
// ==========================================

async function toggleUser(id) {
  if (!isAdmin()) return;

  const u = db.users.find((x) => String(x.id) === String(id));

  if (!u) return;

  if (Number(id) === Number(currentUser.id) && u.is_active) {
    toast("Anda tidak dapat menonaktifkan akun sendiri.");
    return;
  }

  try {
    await api(`/users/${id}`, {
      method: "PUT",
      body: {
        name: u.name,
        username: u.username,
        role: u.role,
        is_active: !u.is_active,
      },
    });

    await loadData();

    toast(`Akun ${u.is_active ? "dinonaktifkan" : "diaktifkan"}.`);
  } catch (error) {
    toast(error.message);
  }
}

// ==========================================
// RESET USER PASSWORD
// ==========================================

async function resetUserPassword(event) {
  event.preventDefault();

  if (!isAdmin()) return;

  const id = $("passwordUserId").value;
  const password = $("newPassword").value;

  try {
    await api(`/users/${id}/password`, {
      method: "PATCH",
      body: { password },
    });

    closeModal("passwordModal");

    toast("Password pengguna berhasil diubah.");
  } catch (error) {
    toast(error.message);
  }
}

// ==========================================
// MODAL HELPERS
// ==========================================

function showModal(id) {
  const modal = $(id);

  if (!modal) return;

  // FIX: CSS menggunakan class .open, bukan .show.

  modal.classList.add("open");

  modal.setAttribute("aria-hidden", "false");

  document.body.classList.add("modal-open");
}

function closeModal(id) {
  const modal = $(id);

  if (!modal) return;

  modal.classList.remove("open");

  modal.setAttribute("aria-hidden", "true");

  if (!document.querySelector(".modal-backdrop.open")) {
    document.body.classList.remove("modal-open");
  }
}

// ==========================================
// USER MANAGEMENT PAGE
// ==========================================

function installUsersPage() {
  if ($("usersPage")) return;

  const nav = document.querySelector(".main-nav");
  const main = document.querySelector("main");

  if (nav && !$("usersNav")) {
    const link = document.createElement("a");

    link.id = "usersNav";
    link.className = "nav-link";
    link.href = "#users";
    link.dataset.page = "users";
    link.textContent = "Pengguna";
    link.hidden = true;

    nav.appendChild(link);
  }

  if (!main) return;

  const page = document.createElement("section");

  page.id = "usersPage";
  page.className = "page";
  page.dataset.page = "users";

  page.innerHTML = `
    <div class="page-heading">
      <div>
        <h2>Manajemen Pengguna</h2>
        <p>
          Kelola akun dan hak akses pengguna ProjectTrack Pro.
        </p>
      </div>

      <button class="btn btn-primary" id="addUserBtn">
        + Tambah Pengguna
      </button>
    </div>

    <div class="panel">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nama</th>
              <th>Username</th>
              <th>Role</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>

          <tbody id="usersTable">
            <tr>
              <td colspan="5">Belum ada pengguna.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  main.appendChild(page);

  const modals = document.createElement("div");

  modals.innerHTML = `
    <div
      class="modal-backdrop"
      id="userModal"
      aria-hidden="true"
    >
      <section class="modal modal-small">

        <div class="modal-head">
          <h3 id="userModalTitle">
            Tambah Pengguna
          </h3>

          <button
            type="button"
            class="icon-button"
            data-close="userModal"
          >
            ×
          </button>
        </div>

        <form id="userForm">

          <input type="hidden" id="userId">

          <label for="userName">
            Nama lengkap
          </label>

          <input
            id="userName"
            type="text"
            required
            maxlength="100"
          >

          <label for="userUsername">
            Username
          </label>

          <input
            id="userUsername"
            type="text"
            required
            minlength="3"
            maxlength="50"
          >

          <label for="userRole">
            Role
          </label>

          <select id="userRole" required>
            <option value="user">User</option>
            <option value="super_admin">Super Admin</option>
          </select>

          <div id="newUserPasswordLabel">

            <label for="userPassword">
              Password awal
            </label>

            <input
              id="userPassword"
              type="password"
              minlength="8"
              autocomplete="new-password"
            >

          </div>

          <div class="modal-actions">

            <button
              type="button"
              class="btn btn-ghost"
              data-close="userModal"
            >
              Batal
            </button>

            <button
              type="submit"
              class="btn btn-primary"
            >
              Simpan
            </button>

          </div>
        </form>
      </section>
    </div>

    <div
      class="modal-backdrop"
      id="passwordModal"
      aria-hidden="true"
    >
      <section class="modal modal-small">

        <div class="modal-head">
          <h3>Reset Password</h3>

          <button
            type="button"
            class="icon-button"
            data-close="passwordModal"
          >
            ×
          </button>
        </div>

        <form id="passwordForm">

          <input
            type="hidden"
            id="passwordUserId"
          >

          <label for="newPassword">
            Password baru
          </label>

          <input
            id="newPassword"
            type="password"
            required
            minlength="8"
            autocomplete="new-password"
          >

          <div class="modal-actions">

            <button
              type="button"
              class="btn btn-ghost"
              data-close="passwordModal"
            >
              Batal
            </button>

            <button
              type="submit"
              class="btn btn-primary"
            >
              Ubah Password
            </button>

          </div>
        </form>
      </section>
    </div>
  `;

  document.body.appendChild(modals);
}

// ==========================================
// EXPORT HELPER
// ==========================================

function downloadBlob(content, filename, type) {
  const blob = new Blob([content], { type });

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);

  link.click();
  link.remove();

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

// ==========================================
// EXPORT CSV
// ==========================================

function exportCSV() {
  const rows = [
    [
      "Nomor SPK",
      "Nama Proyek",
      "Klien",
      "Sales",
      "Nilai Kontrak",
      "HPP",
      "Profit",
      "Tanggal Mulai",
      "Deadline",
      "Status",
      "Catatan",
    ],

    ...db.projects.map((p) => [
      p.number,
      p.name,
      p.client,
      salesName(p.salesId),
      p.contract,
      p.hpp,
      profit(p),
      p.start,
      p.deadline,
      p.status,
      p.notes,
    ]),
  ];

  const csv =
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`)
          .join(","),
      )
      .join("\r\n");

  downloadBlob(
    csv,
    `ProjectTrack-SPK-${todayISO()}.csv`,
    "text/csv;charset=utf-8;",
  );

  toast("Export CSV berhasil.");
}

// ==========================================
// EXPORT EXCEL
// ==========================================

function exportExcel() {
  const rows = [
    [
      "Nomor SPK",
      "Nama Proyek",
      "Klien",
      "Sales",
      "Nilai Kontrak",
      "HPP",
      "Profit",
      "Tanggal Mulai",
      "Deadline",
      "Status",
    ],

    ...db.projects.map((p) => [
      p.number,
      p.name,
      p.client,
      salesName(p.salesId),
      p.contract,
      p.hpp,
      profit(p),
      p.start,
      p.deadline,
      p.status,
    ]),
  ];

  const table = `
    <html>
    <head>
      <meta charset="UTF-8">
    </head>
    <body>
      <table border="1">
        ${rows
          .map(
            (row, index) => `
              <tr>
                ${row
                  .map(
                    (cell) =>
                      `<${index === 0 ? "th" : "td"}>${esc(cell)}</${index === 0 ? "th" : "td"}>`,
                  )
                  .join("")}
              </tr>
            `,
          )
          .join("")}
      </table>
    </body>
    </html>
  `;

  downloadBlob(
    "\uFEFF" + table,
    `ProjectTrack-Dashboard-${todayISO()}.xls`,
    "application/vnd.ms-excel;charset=utf-8;",
  );

  toast("Export Excel berhasil.");
}

// ==========================================
// SPK DOCUMENT
// ==========================================

function openSpkDocument(id) {
  const p = db.projects.find((x) => x.id === String(id));

  if (!p) return;

  $("spkDocument").innerHTML = `
    <div class="spk-document-content">

      <h2>PROJECTTRACK PRO</h2>

      <h3>DOKUMEN DATA PROYEK</h3>

      <hr>

      <table>
        <tr>
          <th>Nomor SPK</th>
          <td>${esc(p.number)}</td>
        </tr>

        <tr>
          <th>Nama Proyek</th>
          <td>${esc(p.name)}</td>
        </tr>

        <tr>
          <th>Klien</th>
          <td>${esc(p.client)}</td>
        </tr>

        <tr>
          <th>Sales</th>
          <td>${esc(salesName(p.salesId))}</td>
        </tr>

        <tr>
          <th>Nilai Kontrak</th>
          <td>${money(p.contract)}</td>
        </tr>

        <tr>
          <th>HPP</th>
          <td>${money(p.hpp)}</td>
        </tr>

        <tr>
          <th>Profit</th>
          <td>${money(profit(p))}</td>
        </tr>

        <tr>
          <th>Tanggal Mulai</th>
          <td>${dateFmt(p.start)}</td>
        </tr>

        <tr>
          <th>Deadline</th>
          <td>${dateFmt(p.deadline)}</td>
        </tr>

        <tr>
          <th>Status</th>
          <td>${esc(p.status)}</td>
        </tr>
      </table>

      <h4>Catatan</h4>

      <p>${esc(p.notes || "Tidak ada catatan.")}</p>

      <div class="document-signatures">

        <div>
          <p>Dibuat oleh,</p>
          <br><br><br>
          <strong>${esc(currentUser?.name || "")}</strong>
        </div>

        <div>
          <p>Disetujui oleh,</p>
          <br><br><br>
          <strong>____________________</strong>
        </div>

      </div>
    </div>
  `;

  showModal("spkDetailModal");
}

// ==========================================
// PRINT SPK
// ==========================================

function printSpk() {
  const content = $("spkDocument")?.innerHTML;

  if (!content) return;

  const printWindow = window.open("", "_blank");

  if (!printWindow) {
    toast("Izinkan pop-up browser untuk mencetak dokumen.");
    return;
  }

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Dokumen SPK</title>
      <meta charset="UTF-8">

      <style>
        body {
          font-family: Arial, sans-serif;
          color: #222;
          padding: 30px;
        }

        h2, h3 {
          text-align: center;
        }

        table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 25px;
        }

        th, td {
          border: 1px solid #ccc;
          padding: 10px;
          text-align: left;
        }

        th {
          width: 30%;
          background: #f2f2f2;
        }

        .document-signatures {
          display: flex;
          justify-content: space-between;
          margin-top: 60px;
        }

        @media print {
          body {
            padding: 0;
          }
        }
      </style>
    </head>

    <body>
      ${content}
    </body>
    </html>
  `);

  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}

// ==========================================
// PAGE NAVIGATION
// ==========================================

function switchPage(pageName) {
  if (!currentUser) return;

  if (pageName === "users" && !isAdmin()) {
    toast("Anda tidak memiliki akses ke halaman pengguna.");
    return;
  }

  document.querySelectorAll(".page").forEach((page) => {
    page.classList.toggle(
      "active",
      page.dataset.page === pageName || page.id === `${pageName}Page`,
    );
  });

  document.querySelectorAll(".main-nav [data-page]").forEach((link) => {
    link.classList.toggle("active", link.dataset.page === pageName);
  });

  if (pageName === "dashboard") {
    renderDashboard();
  }

  if (pageName === "projects") {
    renderProjects();
  }

  if (pageName === "sales") {
    renderSales();
  }

  if (pageName === "users") {
    renderUsers();
  }

  // Tutup menu mobile setelah navigasi.

  const nav = document.querySelector(".main-nav");

  if (nav) {
    nav.classList.remove("open");
  }
}

// ==========================================
// MOBILE MENU
// ==========================================

function toggleMobileMenu() {
  const nav = document.querySelector(".main-nav");

  if (!nav) return;

  nav.classList.toggle("open");
}

// ==========================================
// EVENT HANDLERS
// ==========================================

function bindEvents() {
  // Navigation

  document.querySelectorAll("[data-page]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();

      switchPage(link.dataset.page);
    });
  });

  // Add data

  $("addSpkBtn")?.addEventListener("click", () => openSpk());

  $("addSpkBtn2")?.addEventListener("click", () => openSpk());

  $("addSalesBtn")?.addEventListener("click", () => openSales());

  $("addUserBtn")?.addEventListener("click", () => openUser());

  // Forms

  $("spkForm")?.addEventListener("submit", saveProject);

  $("salesForm")?.addEventListener("submit", saveSales);

  $("userForm")?.addEventListener("submit", saveUser);

  $("passwordForm")?.addEventListener("submit", resetUserPassword);

  // Profit preview

  ["spkContract", "spkHpp"].forEach((id) => {
    $(id)?.addEventListener("input", updatePreview);
  });

  // Project filters

  $("projectSearch")?.addEventListener("input", renderProjects);

  $("projectSalesFilter")?.addEventListener("change", renderProjects);

  $("projectStatusFilter")?.addEventListener("change", renderProjects);

  // Dashboard period filter

  $("periodFilter")?.addEventListener("change", renderDashboard);

  // Export

  $("exportExcelBtn")?.addEventListener("click", exportExcel);

  $("exportCsvBtn")?.addEventListener("click", exportCSV);

  // Print

  $("printSpkBtn")?.addEventListener("click", printSpk);

  // Logout

  $("logoutBtn")?.addEventListener("click", logoutUser);

  // Mobile menu

  $("mobileMenuBtn")?.addEventListener("click", toggleMobileMenu);

  // Table actions and modal close

  document.addEventListener("click", (event) => {
    const actionButton = event.target.closest("[data-action]");

    if (actionButton) {
      const action = actionButton.dataset.action;
      const id = actionButton.dataset.id;

      switch (action) {
        case "edit-project":
          openSpk(id);
          break;

        case "delete-project":
          deleteProject(id);
          break;

        case "edit-sales":
          openSales(id);
          break;

        case "toggle-sales":
          toggleSales(id);
          break;

        case "delete-sales":
          deleteSales(id);
          break;

        case "edit-user":
          openUser(id);
          break;

        case "toggle-user":
          toggleUser(id);
          break;

        case "reset-user-password":
          openPasswordReset(id);
          break;

        case "export-spk":
          openSpkDocument(id);
          break;
      }

      return;
    }

    const closeButton = event.target.closest("[data-close]");

    if (closeButton) {
      closeModal(closeButton.dataset.close);
      return;
    }

    if (event.target.classList.contains("modal-backdrop")) {
      closeModal(event.target.id);
    }
  });

  // Close modal using Escape

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;

    document.querySelectorAll(".modal-backdrop.open").forEach((modal) => {
      closeModal(modal.id);
    });
  });
}

// ==========================================
// APPLICATION START
// ==========================================

document.addEventListener("DOMContentLoaded", async () => {
  installUsersPage();

  installLoginAndAccountUI();

  bindEvents();

  await initializeApp();
});
