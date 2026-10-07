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

/* (truncated: rest of mock logic preserved in old location) */
