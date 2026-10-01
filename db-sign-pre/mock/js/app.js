// Minimal mock behavior for F2 SIM list
document.addEventListener('DOMContentLoaded', ()=>{
  const selectAll = document.getElementById('selectAll');
  const rowChecks = Array.from(document.querySelectorAll('.rowCheck'));
  const pauseBtn = document.getElementById('pauseBtn');
  const resumeBtn = document.getElementById('resumeBtn');
  const logList = document.getElementById('logList');

  selectAll.addEventListener('change', e=>{
    rowChecks.forEach(ch => ch.checked = e.target.checked);
  });

  function getSelectedRows(){
    return Array.from(document.querySelectorAll('#simTable tbody tr')).filter(r=> r.querySelector('.rowCheck').checked);
  }

  function markProcessing(rows, action){
    rows.forEach(r=>{
      const statusCell = r.querySelector('.status');
      statusCell.classList.add('processing');
      const prev = statusCell.textContent;
      statusCell.textContent = '処理中';
      const id = r.dataset.simid || 'unknown';
      const li = document.createElement('li');
      li.textContent = `${new Date().toLocaleTimeString()} ${id} ${action} を申込`; 
      logList.prepend(li);

      // simulate completion after 1.5s
      setTimeout(()=>{
        statusCell.classList.remove('processing');
        statusCell.textContent = (action === '休止') ? '休止' : '有効';
        const li2 = document.createElement('li');
        li2.textContent = `${new Date().toLocaleTimeString()} ${id} ${action} 完了(ダミー)`;
        logList.prepend(li2);
      },1500);
    });
  }

  pauseBtn.addEventListener('click', ()=>{
    const rows = getSelectedRows();
    if(rows.length===0){ alert('SIMを選択してください'); return; }
    markProcessing(rows,'休止');
  });

  resumeBtn.addEventListener('click', ()=>{
    const rows = getSelectedRows();
    if(rows.length===0){ alert('SIMを選択してください'); return; }
    markProcessing(rows,'解除');
  });

  // single-row buttons
  document.querySelectorAll('.singlePause').forEach(btn=>{
    btn.addEventListener('click', e=>{
      const tr = e.target.closest('tr');
      markProcessing([tr],'休止');
    });
  });
  document.querySelectorAll('.singleResume').forEach(btn=>{
    btn.addEventListener('click', e=>{
      const tr = e.target.closest('tr');
      markProcessing([tr],'解除');
    });
  });
});
"use strict";
/* DB-SIGHN-PRE モック: 外部通信なし。すべてメモリ上のダミーデータで動作する。 */

const state = {
  workspaces: [
    { id: "ws1", name: "ワークスペースA", type: "インターネット接続" },
    { id: "ws2", name: "ワークスペースB", type: "閉域接続" }
  ],
  currentWorkspaceId: "ws1",
  groups: [
    { id: "g1", name: "共有グループ1", plan: "定額", connection: "インターネット接続" },
    { id: "g2", name: "共有グループ2", plan: "定額", connection: "閉域接続" }
  ],
  sims: [
    mkSim("8901000000000001", "回線001", "g1", "ライトプラン", 1024, 612, "通常"),
    mkSim("8901000000000002", "回線002", "g1", "ライトプラン", 1024, 980, "通常"),
    mkSim("8901000000000003", "回線003", "g1", "スタンダードプラン", 5120, 210, "休止"),
    mkSim("8901000000000004", "回線004", "g2", "ライトプラン", 1024, 50, "通常"),
    mkSim("8901000000000005", "回線005", "g2", "スタンダードプラン", 5120, 4890, "通常"),
    mkSim("8901000000000006", "回線006", null, "ライトプラン", 1024, 100, "通常"),
    mkSim("8901000000000007", "回線007", null, "ライトプラン", 1024, 0, "休止")
  ],
  orders: [],
  alertEmails: ["alert-admin@example.com"],
  planCancelRequests: [
    { simId: "8901000000000002", newPlan: "スタンダードプラン", applyDate: "2026-10-01", status: "受付済" },
    { simId: "8901000000000005", newPlan: "ライトプラン", applyDate: "2026-10-01", status: "受付済" }
  ],
  selectedGroupId: null,
  orderSeq: 1
};

function mkSim(id, name, groupId, plan, usageLimitMB, usageMB, status) {
  return { id, name, groupId, plan, usageLimitMB, usageMB, status };
}

function nextOrderId() {
  const id = "ORD-" + String(state.orderSeq).padStart(4, "0");
  state.orderSeq += 1;
  return id;
}

function addOrder(type, target, status) {
  // Send order to API if available, otherwise record locally (fallback)
  const payload = { idempotencyKey: `${type}-${Date.now()}-${Math.random().toString(36).slice(2,8)}`, requestedBy: 'local-user', type, target };
  fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    .then((r) => r.json().then((j) => ({ status: r.status, body: j })))
    .then((res) => {
      if (res.status === 201 || res.status === 202) {
        state.orders.unshift({ id: res.body.orderId || nextOrderId(), type, target, status: res.body.status === 'accepted' ? '受付済' : '完了', requestedAt: new Date().toISOString().slice(0, 16).replace("T", " ") });
      } else {
        // fallback local
        state.orders.unshift({ id: nextOrderId(), type, target, status: '受付済', requestedAt: new Date().toISOString().slice(0, 16).replace("T", " ") });
      }
      renderF6();
    })
    .catch(() => {
      state.orders.unshift({ id: nextOrderId(), type, target, status: status, requestedAt: new Date().toISOString().slice(0, 16).replace("T", " ") });
      renderF6();
    });
}

/* ---------- 共通UI ---------- */

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.add("hidden"), 2200);
}

function showModal(bodyHtml, onConfirm) {
  const overlay = document.getElementById("modal-overlay");
  const body = document.getElementById("modal-body");
  body.innerHTML = bodyHtml;
  overlay.classList.remove("hidden");

  const confirmBtn = document.getElementById("modal-confirm");
  const cancelBtn = document.getElementById("modal-cancel");

  const close = () => overlay.classList.add("hidden");
  const confirmHandler = () => {
    const result = onConfirm();
    if (result !== false) close();
  };
  const cancelHandler = () => close();

  confirmBtn.onclick = confirmHandler;
  cancelBtn.onclick = cancelHandler;
}

function statusBadge(status) {
  const map = {
    "通常": "status-normal",
    "休止": "status-paused",
    "処理中": "status-processing",
    "受付済": "status-processing",
    "完了": "status-normal",
    "キャンセル済": "status-cancelled"
  };
  const cls = map[status] || "status-normal";
  return `<span class="status-badge ${cls}">${status}</span>`;
}

/* ---------- ナビゲーション ---------- */

function initNav() {
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".page").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.target).classList.add("active");
    });
  });
}

/* ---------- F1: コンソール切替 ---------- */

function renderF1() {
  const tbody = document.querySelector("#f1-table tbody");
  tbody.innerHTML = state.workspaces
    .map(
      (ws) => `
      <tr>
        <td>${ws.name}${ws.id === state.currentWorkspaceId ? " (選択中)" : ""}</td>
        <td>${ws.type}</td>
        <td><button class="btn" data-ws="${ws.id}">切替</button></td>
      </tr>`
    )
    .join("");

  tbody.querySelectorAll("button[data-ws]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.currentWorkspaceId = btn.dataset.ws;
      const ws = state.workspaces.find((w) => w.id === state.currentWorkspaceId);
      document.getElementById("current-workspace").textContent = ws.name;
      renderF1();
      showToast(`${ws.name} に切り替えました`);
    });
  });
}

/* ---------- F2: SIMステータス変更 ---------- */

function renderF2() {
  const tbody = document.querySelector("#f2-table tbody");
  tbody.innerHTML = state.sims
    .map(
      (s) => `
      <tr>
        <td><input type="checkbox" data-sim="${s.id}"></td>
        <td>${s.id}</td>
        <td>${s.name}</td>
        <td>${groupName(s.groupId)}</td>
        <td>${s.plan}</td>
        <td>${statusBadge(s.status)}</td>
      </tr>`
    )
    .join("");
}

function groupName(groupId) {
  if (!groupId) return "-";
  const g = state.groups.find((g) => g.id === groupId);
  return g ? g.name : "-";
}

function initF2() {
  document.getElementById("f2-submit").addEventListener("click", () => {
    const checked = Array.from(document.querySelectorAll('#f2-table input[type="checkbox"]:checked')).map(
      (el) => el.dataset.sim
    );
    if (checked.length === 0) {
      showToast("対象SIMを選択してください");
      return;
    }
    const targets = state.sims.filter((s) => checked.includes(s.id));
    const listHtml = targets.map((s) => `<li>${s.id}(${s.name}) : ${s.status} → ${s.status === "通常" ? "休止" : "通常"}</li>`).join("");
    showModal(
      `<h3>ステータス変更の確認</h3><p>以下のSIMのステータスを変更します。</p><ul>${listHtml}</ul>`,
      () => {
        targets.forEach((s) => {
          const newStatus = s.status === "通常" ? "休止" : "通常";
          s.status = newStatus;
          addOrder("ステータス変更", `${s.id}(${s.name})`, "完了");
        });
        renderF2();
        renderF6();
        showToast("ステータスを変更しました");
      }
    );
  });
}

/* ---------- F3: 容量シェアグループ ---------- */

function renderF3() {
  const tbody = document.querySelector("#f3-table tbody");
  tbody.innerHTML = state.groups
    .map((g) => {
      const memberCount = state.sims.filter((s) => s.groupId === g.id).length;
      return `
      <tr>
        <td><input type="radio" name="f3-select" data-group="${g.id}" ${state.selectedGroupId === g.id ? "checked" : ""}></td>
        <td><a href="#" data-open="${g.id}">${g.name}</a></td>
        <td>${g.plan}</td>
        <td>${g.connection}</td>
        <td>${memberCount}</td>
      </tr>`;
    })
    .join("");

  tbody.querySelectorAll('input[name="f3-select"]').forEach((el) => {
    el.addEventListener("change", () => {
      state.selectedGroupId = el.dataset.group;
    });
  });
  tbody.querySelectorAll("a[data-open]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      openGroupDetail(el.dataset.open);
    });
  });
}

function openGroupDetail(groupId) {
  state.selectedGroupId = groupId;
  renderF3();
  const g = state.groups.find((g) => g.id === groupId);
  document.getElementById("f3-detail-title").textContent = `グループ詳細: ${g.name}`;
  document.getElementById("f3-detail").classList.remove("hidden");
  renderF3Detail();
}

function renderF3Detail() {
  const groupId = state.selectedGroupId;
  const tbody = document.querySelector("#f3-detail-table tbody");
  tbody.innerHTML = state.sims
    .filter((s) => s.groupId === groupId)
    .map((s) => `<tr><td><input type="checkbox" data-sim="${s.id}"></td><td>${s.id}</td><td>${s.name}</td></tr>`)
    .join("");
}

function initF3() {
  document.getElementById("f3-add").addEventListener("click", () => {
    showModal(
      `<h3>グループ追加</h3>
       <p><label>グループ名<br><input type="text" id="new-group-name" placeholder="20文字以内"></label></p>
       <p><label>プラン<br>
         <select id="new-group-plan"><option>定額</option></select></label></p>
       <p><label>接続先<br>
         <select id="new-group-connection"><option>インターネット接続</option><option>NTTC閉域接続</option></select></label></p>`,
      () => {
        const name = document.getElementById("new-group-name").value.trim();
        if (!name || name.length > 20) {
          showToast("グループ名は1〜20文字で入力してください");
          return false;
        }
        state.groups.push({
          id: "g" + Date.now(),
          name,
          plan: document.getElementById("new-group-plan").value,
          connection: document.getElementById("new-group-connection").value
        });
        renderF3();
        showToast("グループを追加しました");
      }
    );
  });

  document.getElementById("f3-edit").addEventListener("click", () => {
    const g = state.groups.find((g) => g.id === state.selectedGroupId);
    if (!g) {
      showToast("編集するグループを選択してください");
      return;
    }
    showModal(
      `<h3>グループ名編集</h3><p><label>グループ名<br><input type="text" id="edit-group-name" value="${g.name}"></label></p>`,
      () => {
        const name = document.getElementById("edit-group-name").value.trim();
        if (!name || name.length > 20) {
          showToast("グループ名は1〜20文字で入力してください");
          return false;
        }
        g.name = name;
        renderF3();
        showToast("グループ名を変更しました");
      }
    );
  });

  document.getElementById("f3-delete").addEventListener("click", () => {
    const g = state.groups.find((g) => g.id === state.selectedGroupId);
    if (!g) {
      showToast("削除するグループを選択してください");
      return;
    }
    showModal(`<h3>グループ削除の確認</h3><p>「${g.name}」を削除します。よろしいですか?</p>`, () => {
      state.sims.forEach((s) => {
        if (s.groupId === g.id) s.groupId = null;
      });
      state.groups = state.groups.filter((x) => x.id !== g.id);
      state.selectedGroupId = null;
      document.getElementById("f3-detail").classList.add("hidden");
      renderF3();
      showToast("グループを削除しました");
    });
  });

  document.getElementById("f3-detail-close").addEventListener("click", () => {
    document.getElementById("f3-detail").classList.add("hidden");
  });

  document.getElementById("f3-add-sim").addEventListener("click", () => {
    const groupId = state.selectedGroupId;
    const candidates = state.sims.filter((s) => s.groupId !== groupId);
    if (candidates.length === 0) {
      showToast("追加できるSIMがありません");
      return;
    }
    const rows = candidates
      .map((s) => `<label style="display:block"><input type="checkbox" data-sim="${s.id}"> ${s.id}(${s.name})</label>`)
      .join("");
    showModal(`<h3>シェアグループへのSIM追加</h3>${rows}`, () => {
      const overlay = document.getElementById("modal-body");
      const checked = Array.from(overlay.querySelectorAll("input:checked")).map((el) => el.dataset.sim);
      state.sims.forEach((s) => {
        if (checked.includes(s.id)) s.groupId = groupId;
      });
      renderF3();
      renderF3Detail();
      showToast("SIMを追加しました");
    });
  });

  document.getElementById("f3-remove-sim").addEventListener("click", () => {
    const checked = Array.from(document.querySelectorAll("#f3-detail-table input:checked")).map((el) => el.dataset.sim);
    if (checked.length === 0) {
      showToast("削除するSIMを選択してください");
      return;
    }
    state.sims.forEach((s) => {
      if (checked.includes(s.id)) s.groupId = null;
    });
    renderF3();
    renderF3Detail();
    showToast("SIMをグループから削除しました");
  });
}

/* ---------- F4: 月次容量残量確認 ---------- */

function renderUsageBar(usageMB, limitMB) {
  const pct = Math.min(100, Math.round((usageMB / limitMB) * 100));
  return `<span class="usage-bar"><span class="usage-bar-fill" style="width:${pct}%"></span></span> ${pct}%`;
}

function renderF4() {
  const simTbody = document.querySelector("#f4-sim-table tbody");
  simTbody.innerHTML = state.sims
    .map(
      (s) => `
      <tr data-row-sim="${s.id}">
        <td>${s.id}</td>
        <td>${s.usageLimitMB} MB</td>
        <td>${Math.max(0, s.usageLimitMB - s.usageMB)} MB</td>
        <td>${renderUsageBar(s.usageMB, s.usageLimitMB)}</td>
        <td><button class="btn" data-refresh-sim="${s.id}">最新化</button></td>
      </tr>`
    )
    .join("");

  simTbody.querySelectorAll("button[data-refresh-sim]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const s = state.sims.find((s) => s.id === btn.dataset.refreshSim);
      s.usageMB = Math.min(s.usageLimitMB, s.usageMB + Math.round(Math.random() * 20));
      renderF4();
      showToast("最新のデータ残量に更新しました");
    });
  });

  const groupTbody = document.querySelector("#f4-group-table tbody");
  groupTbody.innerHTML = state.groups
    .map((g) => {
      const members = state.sims.filter((s) => s.groupId === g.id);
      const limit = members.reduce((sum, s) => sum + s.usageLimitMB, 0) || 1;
      const usage = members.reduce((sum, s) => sum + s.usageMB, 0);
      return `
      <tr>
        <td>${g.name}</td>
        <td>${limit} MB</td>
        <td>${Math.max(0, limit - usage)} MB</td>
        <td>${renderUsageBar(usage, limit)}</td>
        <td><button class="btn" data-refresh-group="${g.id}">最新化</button></td>
      </tr>`;
    })
    .join("");

  groupTbody.querySelectorAll("button[data-refresh-group]").forEach((btn) => {
    btn.addEventListener("click", () => {
      showToast("最新のシェア残量に更新しました");
    });
  });
}

function initF4Tabs() {
  document.querySelectorAll("#f4 .tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll("#f4 .tab").forEach((t) => t.classList.remove("active"));
      document.querySelectorAll("#f4 .tab-panel").forEach((p) => p.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById(tab.dataset.tab).classList.add("active");
    });
  });
}

/* ---------- F5: 使用量確認 ---------- */

function generateSeries(period) {
  if (period === "monthly") {
    const months = ["4月", "5月", "6月", "7月", "8月", "9月"];
    return months.map((m) => ({ label: m, value: Math.round(200 + Math.random() * 800) }));
  }
  const days = Array.from({ length: 14 }, (_, i) => `9/${i + 1}`);
  return days.map((d) => ({ label: d, value: Math.round(10 + Math.random() * 60) }));
}

function renderF5() {
  const period = document.getElementById("f5-period").value;
  const view = document.getElementById("f5-view").value;
  const series = generateSeries(period);

  document.getElementById("f5-table-view").classList.toggle("hidden", view !== "table");
  document.getElementById("f5-graph-view").classList.toggle("hidden", view !== "graph");

  if (view === "table") {
    const tbody = document.querySelector("#f5-table tbody");
    tbody.innerHTML = series.map((d) => `<tr><td>${d.label}</td><td>${d.value}</td></tr>`).join("");
  } else {
    drawBarChart(series);
  }
}

function drawBarChart(series) {
  const svg = document.getElementById("f5-chart");
  const width = 640;
  const height = 240;
  const padding = 30;
  const max = Math.max(...series.map((d) => d.value), 1);
  const barWidth = (width - padding * 2) / series.length - 8;

  let bars = "";
  series.forEach((d, i) => {
    const barHeight = ((height - padding * 2) * d.value) / max;
    const x = padding + i * ((width - padding * 2) / series.length);
    const y = height - padding - barHeight;
    bars += `<rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" fill="#2e5ee0"></rect>`;
    bars += `<text x="${x + barWidth / 2}" y="${height - padding + 14}" font-size="10" text-anchor="middle" fill="#5b6675">${d.label}</text>`;
  });
  svg.innerHTML = `<line x1="${padding}" y1="${height - padding}" x2="${width - padding}" y2="${height - padding}" stroke="#cbd3dd"></line>${bars}`;
}

function initF5() {
  document.getElementById("f5-period").addEventListener("change", renderF5);
  document.getElementById("f5-view").addEventListener("change", renderF5);
}

/* ---------- F6: 処理状況表示 ---------- */

function renderF6() {
  const search = document.getElementById("f6-search").value.trim().toLowerCase();
  const statusFilter = document.getElementById("f6-status-filter").value;
  const tbody = document.querySelector("#f6-table tbody");

  const rows = state.orders.filter((o) => {
    const matchesSearch = !search || o.id.toLowerCase().includes(search);
    const matchesStatus = !statusFilter || o.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  tbody.innerHTML =
    rows
      .map(
        (o) => `
      <tr>
        <td>${o.id}</td>
        <td>${o.type}</td>
        <td>${o.target}</td>
        <td>${statusBadge(o.status)}</td>
        <td>${o.requestedAt}</td>
      </tr>`
      )
      .join("") || `<tr><td colspan="5" style="text-align:center;color:#9aa4b2">該当するオーダーがありません</td></tr>`;
}

function initF6() {
  document.getElementById("f6-search").addEventListener("input", renderF6);
  document.getElementById("f6-status-filter").addEventListener("change", renderF6);
}

/* ---------- F7: SIM一覧ダウンロード ---------- */

function initF7() {
  document.getElementById("f7-download").addEventListener("click", () => {
    const header = "SIM ID,回線名,グループ,プラン,状態,利用量上限(MB),使用量(MB)";
    const rows = state.sims.map(
      (s) => `${s.id},${s.name},${groupName(s.groupId)},${s.plan},${s.status},${s.usageLimitMB},${s.usageMB}`
    );
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sim_list.csv";
    a.click();
    URL.revokeObjectURL(url);
    showToast("CSVをダウンロードしました");
  });
}

/* ---------- F8: アラートメール設定 ---------- */

function renderF8() {
  const tbody = document.querySelector("#f8-table tbody");
  tbody.innerHTML = state.alertEmails
    .map(
      (email, i) => `
      <tr>
        <td>${email}</td>
        <td><button class="btn btn-danger" data-idx="${i}">削除</button></td>
      </tr>`
    )
    .join("");

  tbody.querySelectorAll("button[data-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.idx);
      showModal(`<h3>削除確認</h3><p>「${state.alertEmails[idx]}」を削除します。よろしいですか?</p>`, () => {
        state.alertEmails.splice(idx, 1);
        renderF8();
        showToast("メールアドレスを削除しました");
      });
    });
  });
}

function initF8() {
  document.getElementById("f8-add").addEventListener("click", () => {
    const input = document.getElementById("f8-email-input");
    const value = input.value.trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(value)) {
      showToast("メールアドレスの形式が正しくありません");
      return;
    }
    if (state.alertEmails.includes(value)) {
      showToast("すでに登録されています");
      return;
    }
    state.alertEmails.push(value);
    input.value = "";
    renderF8();
    showToast("メールアドレスを登録しました");
  });
}

/* ---------- F9: プラン変更キャンセル ---------- */

function renderF9() {
  const tbody = document.querySelector("#f9-table tbody");
  tbody.innerHTML = state.planCancelRequests
    .map(
      (r, i) => `
      <tr>
        <td>${r.simId}</td>
        <td>${r.newPlan}</td>
        <td>${r.applyDate}</td>
        <td>${statusBadge(r.status)}</td>
        <td>${r.status === "受付済" ? `<button class="btn btn-danger" data-idx="${i}">キャンセル</button>` : "-"}</td>
      </tr>`
    )
    .join("");

  tbody.querySelectorAll("button[data-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.idx);
      const r = state.planCancelRequests[idx];
      showModal(`<h3>プラン変更キャンセルの確認</h3><p>${r.simId} のプラン変更(${r.newPlan})をキャンセルします。よろしいですか?</p>`, () => {
        r.status = "キャンセル済";
        addOrder("プラン変更キャンセル", `${r.simId}(${r.newPlan})`, "完了");
        renderF9();
        renderF6();
        showToast("プラン変更をキャンセルしました");
      });
    });
  });
}

/* ---------- 初期化 (ページごとに安全に初期化) ---------- */

function init() {
  // If legacy simple F2 page (simTable) is present, do not run full app init
  if (document.getElementById("simTable")) {
    // F2 simple behavior is already wired in the top-level DOMContentLoaded handler
    return;
  }

  // F1 simple page: workspace selector
  const wsSelect = document.getElementById("wsSelect");
  if (wsSelect) {
    const goBtn = document.getElementById("goBtn");
    const wsResult = document.getElementById("wsResult");
    goBtn.addEventListener("click", () => {
      wsResult.textContent = `選択: ${wsSelect.value} に移動しました (ダミー)`;
    });
  }

  // F3 simple handlers
  const createGroupForm = document.getElementById("createGroup");
  if (createGroupForm) {
    const groupList = document.getElementById("groupList");
    const gLog = document.getElementById("gLog");
    createGroupForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("groupName").value.trim();
      if (!name) return alert("グループ名を入力してください");
      const li = document.createElement("li");
      li.textContent = name + " ";
      const btn = document.createElement("button");
      btn.textContent = "SIM追加";
      li.appendChild(btn);
      groupList.appendChild(li);
      const liLog = document.createElement("li"); liLog.textContent = `${new Date().toLocaleTimeString()} グループ ${name} を作成`; gLog.prepend(liLog);
      createGroupForm.reset();
    });
  }

  // F4: monthly usage refresh
  const refreshBtn = document.getElementById("refreshUsage");
  if (refreshBtn) {
    refreshBtn.addEventListener("click", () => {
      document.querySelectorAll(".usage").forEach((el) => {
        const newVal = Math.max(0, Math.round(Math.random() * 1024));
        el.textContent = `${newVal}MB`;
      });
      const uLog = document.getElementById("uLog");
      const li = document.createElement("li"); li.textContent = `${new Date().toLocaleTimeString()} 最新値を再取得(ダミー)`; uLog.prepend(li);
    });
  }

  // F5: usage detail simple
  const period = document.getElementById("period");
  if (period) {
    period.addEventListener("change", () => {
      document.getElementById("chart").textContent = `${period.value} のグラフ(ダミー)`;
    });
  }

  // F6: order search
  const orderSearch = document.getElementById("orderSearch");
  if (orderSearch) {
    document.getElementById("searchBtn").addEventListener("click", () => {
      const q = orderSearch.value.trim().toLowerCase();
      document.querySelectorAll("#orderTable tbody tr").forEach((tr) => {
        tr.style.display = tr.textContent.toLowerCase().includes(q) ? "" : "none";
      });
    });
  }

  // F7: CSV download (simple)
  const downloadCsv = document.getElementById("downloadCsv");
  if (downloadCsv) {
    downloadCsv.addEventListener("click", () => {
      const header = "SIM ID,回線名,グループ,プラン,状態,利用量上限(MB),使用量(MB)";
      const rows = (state.sims || []).map(
        (s) => `${s.id},${s.name},${groupName(s.groupId)},${s.plan},${s.status},${s.usageLimitMB},${s.usageMB}`
      );
      const csv = [header, ...rows].join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = "sim_list.csv"; a.click(); URL.revokeObjectURL(url);
      const log = document.getElementById("csvLogList"); const li = document.createElement("li"); li.textContent = `${new Date().toLocaleTimeString()} ダウンロード`; log.prepend(li);
    });
  }

  // F8: alert mail simple
  const mailForm = document.getElementById("mailForm");
  if (mailForm) {
    mailForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const addr = document.getElementById("mailAddr").value.trim();
      const thr = document.getElementById("threshold").value;
      const mList = document.getElementById("mList");
      if (!addr) return alert("メールアドレスを入力してください(ダミー)");
      const li = document.createElement("li"); li.textContent = `${addr} (閾値:${thr})`; mList.prepend(li);
      showToast("メールアドレスをダミー登録しました");
      mailForm.reset();
    });
  }

  // F9: plan cancel simple
  if (document.getElementById("planTable")) {
    document.querySelectorAll(".cancelBtn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const tr = e.target.closest("tr");
        const id = tr.children[0].textContent;
        const pcList = document.getElementById("pcList");
        const li = document.createElement("li"); li.textContent = `${new Date().toLocaleTimeString()} ${id} のキャンセルを申込(ダミー)`; pcList.prepend(li);
        tr.querySelector("button").disabled = true; e.target.textContent = "キャンセル済";
      });
    });
  }

  // If a fuller single-page app structure exists, initialize it
  if (document.getElementById("f2-table") || document.getElementById("f3-table") || document.getElementById("f4-sim-table")) {
    try {
      initNav();
      renderF1();
      initF2();
      renderF2();
      initF3();
      renderF3();
      initF4Tabs();
      renderF4();
      initF5();
      renderF5();
      initF6();
      renderF6();
      initF7();
      initF8();
      renderF8();
      renderF9();
    } catch (e) {
      console.warn("部分的な初期化でエラーが発生しました", e);
    }
  }
}

document.addEventListener("DOMContentLoaded", init);
