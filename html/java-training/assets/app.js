/* AI開発研修 共通スクリプト */
(function () {
  "use strict";
  var PAGE = document.body.dataset.page || location.pathname;

  function store(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode等 */ }
  }
  function load(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) { return fallback; }
  }
  function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function copyText(text, onSuccess, onFailure) {
    function fallbackCopy() {
      var active = document.activeElement;
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.focus();
      area.select();
      var copied = false;
      try { copied = document.execCommand("copy"); } catch (e) { copied = false; }
      document.body.removeChild(area);
      if (active && typeof active.focus === "function") { active.focus(); }
      if (copied) { onSuccess(); }
      else { onFailure(); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(onSuccess).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  }

  function addSkipLink() {
    var main = document.querySelector("main.page");
    if (!main) { return; }
    if (!main.id) { main.id = "main-content"; }
    main.tabIndex = -1;
    var link = document.createElement("a");
    link.className = "skip-link";
    link.href = "#" + main.id;
    link.textContent = "本文へ移動";
    link.addEventListener("click", function () { main.focus(); });
    document.body.insertBefore(link, document.body.firstChild);
  }
  addSkipLink();

  /* ---------- サイドバー(モバイル) ---------- */
  var toggle = document.getElementById("navToggle");
  var sidebar = document.getElementById("sidebar");
  if (toggle && sidebar) {
    toggle.type = "button";
    toggle.setAttribute("aria-controls", sidebar.id);
    toggle.setAttribute("aria-expanded", "false");

    var savedSidebarScroll = load("ait.sidebar.scrollTop", 0);
    if (typeof savedSidebarScroll === "number" && isFinite(savedSidebarScroll)) {
      sidebar.scrollTop = savedSidebarScroll;
    }
    var sidebarScrollFrame = 0;
    function saveSidebarScroll() {
      store("ait.sidebar.scrollTop", sidebar.scrollTop);
    }
    sidebar.addEventListener("scroll", function () {
      if (sidebarScrollFrame) { return; }
      sidebarScrollFrame = requestAnimationFrame(function () {
        saveSidebarScroll();
        sidebarScrollFrame = 0;
      });
    });
    window.addEventListener("pagehide", saveSidebarScroll);

    function setSidebarOpen(open, restoreFocus) {
      sidebar.classList.toggle("open", open);
      document.body.classList.toggle("nav-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "メニューを閉じる" : "メニューを開く");
      if (!open && restoreFocus) { toggle.focus(); }
    }

    toggle.addEventListener("click", function () {
      setSidebarOpen(!sidebar.classList.contains("open"), false);
    });
    document.addEventListener("click", function (e) {
      if (sidebar.classList.contains("open") && !sidebar.contains(e.target) && e.target !== toggle) {
        setSidebarOpen(false, false);
      }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && sidebar.classList.contains("open")) {
        setSidebarOpen(false, true);
      }
    });
  }

  /* ---------- 訪問済みページのマーク ---------- */
  var visited = load("ait.visited", []);
  if (!Array.isArray(visited)) { visited = []; }
  if (visited.indexOf(PAGE) < 0) { visited.push(PAGE); store("ait.visited", visited); }
  document.querySelectorAll("a.nav-link[data-page]").forEach(function (a) {
    if (visited.indexOf(a.dataset.page) >= 0) { a.classList.add("visited"); }
    if (a.classList.contains("current")) { a.setAttribute("aria-current", "page"); }
  });
  var resetVisitedButton = document.getElementById("resetVisited");
  var resetVisitedStatus = document.getElementById("resetVisitedStatus");
  if (resetVisitedButton) {
    resetVisitedButton.addEventListener("click", function () {
      try {
        localStorage.removeItem("ait.visited");
        visited = [];
        document.querySelectorAll("a.nav-link.visited").forEach(function (a) {
          a.classList.remove("visited");
        });
        resetVisitedButton.disabled = true;
        if (resetVisitedStatus) { resetVisitedStatus.textContent = "訪問マークをリセットしました。"; }
      } catch (e) {
        if (resetVisitedStatus) { resetVisitedStatus.textContent = "訪問マークをリセットできませんでした。"; }
      }
    });
  }

  /* ---------- 総合理解度確認:初回と再挑戦後を分けて保存 ---------- */
  var writtenRubrics = {
    "2": [
      "依頼範囲外の変更をいったん除外する",
      "必要性、ライセンス、保守性、影響範囲を裏取りする",
      "変更権限を持つチームまたは有識者へ確認する",
      "再発防止ルールをconstitution等へ残す"
    ],
    "6": [
      "そのまま採用しないと判断する",
      "テスト成功だけでは仕様外機能の正しさを保証できないと説明する",
      "貸出予約は過剰実装であり、リファクタリングではないと指摘する",
      "範囲外変更を除外して再依頼する"
    ],
    "9": [
      "確認なしの本番DELETEを止める",
      "同じ条件のSELECTで対象件数と内容を確認する",
      "バックアップまたはロールバック手段を確保する",
      "組織の承認・作業・ダブルチェック手順に従う"
    ],
    "11": [
      "要件定義から基本設計で業務フローと画面遷移を合意すべきだったと示す",
      "発注者または業務利用者が判断主体だと示す",
      "プロトタイプを早期に見せて確認する方法を挙げる"
    ],
    "12": [
      "テスト観点と期待値は仕様から導く必要があると説明する",
      "AIが実装に合わせた甘いテストを作る可能性を挙げる",
      "AIのテストを検証する人にテスト設計の知識が必要だと説明する"
    ],
    "14": [
      "AIは作る速度を高めるが、何を作るかは人が決めると説明する",
      "正しさの基準となる仕様・受け入れ条件・テストは人が確認すると説明する",
      "上流の誤りも高速に実装されるため、影響が増幅すると説明する"
    ]
  };
  /* 各観点は必須概念のAND、各必須概念内の語句は言い換え候補のORとして判定する。 */
  var writtenKeywords = {
    "2": [
      [["範囲外", "対象外"], ["除外", "採用しない"]],
      [["ライセンス", "保守性", "影響範囲"], ["確認", "裏取り", "調査"]],
      [["権限", "有識者", "チーム"], ["確認", "相談", "承認"]],
      [["再発防止", "constitution", "ルール"], ["残す", "明文化", "記録"]]
    ],
    "6": [
      [["採用しない", "却下", "破棄", "拒否"]],
      [["テスト"], ["仕様外", "保証できない", "保証しない"]],
      [["過剰実装"], ["リファクタリング"]],
      [["範囲外", "対象外"], ["除外", "再依頼"]]
    ],
    "9": [
      [["DELETE"], ["本番"], ["止め", "停止", "実行しない"]],
      [["SELECT"], ["件数", "対象"]],
      [["バックアップ", "ロールバック"]],
      [["承認", "ダブルチェック"], ["手順", "従う"]]
    ],
    "11": [
      [["要件定義", "基本設計"], ["業務フロー", "画面遷移"], ["合意", "確認"]],
      [["発注者", "業務利用者"], ["判断", "決定"]],
      [["プロトタイプ"], ["早期", "先に"]]
    ],
    "12": [
      [["テスト観点", "期待値"], ["仕様"], ["導く", "基づ"]],
      [["甘いテスト", "実装に合わせ"]],
      [["テスト設計"], ["知識", "検証"]]
    ],
    "14": [
      [["速度", "高速"], ["人が決め", "何を作るか"]],
      [["受け入れ条件", "仕様"], ["人が確認"]],
      [["上流"], ["増幅", "高速"]]
    ]
  };
  var assessmentCards = Array.prototype.slice.call(document.querySelectorAll(".q-card"));
  var assessmentKey = "ait.assessment." + PAGE;
  var assessmentState = load(assessmentKey, {});
  if (!isRecord(assessmentState)) { assessmentState = {}; }
  ["initial", "review", "attempts", "drafts"].forEach(function (key) {
    if (!isRecord(assessmentState[key])) { assessmentState[key] = {}; }
  });

  function questionId(card) {
    var number = card.querySelector(".q-num");
    var match = number ? number.textContent.match(/\d+/) : null;
    return match ? match[0] : "";
  }

  function hasOwn(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }

  function currentAssessmentResult(id) {
    if (hasOwn(assessmentState.review, id)) { return assessmentState.review[id]; }
    return assessmentState.initial[id];
  }

  function resetChoiceCard(card) {
    card.classList.remove("answered");
    card.querySelectorAll("button.q-choice").forEach(function (button) {
      button.disabled = false;
      button.classList.remove("is-correct", "is-wrong");
      button.removeAttribute("aria-pressed");
    });
    var feedback = card.querySelector(".q-feedback");
    if (feedback) {
      feedback.textContent = "";
      feedback.className = "q-feedback";
    }
    var firstChoice = card.querySelector("button.q-choice");
    if (firstChoice) { firstChoice.focus(); }
    updateAssessmentUi();
  }

  function renderWrittenControls(card, id) {
    var actions = card.querySelector(".written-assessment-actions");
    if (!actions) { return; }
    actions.textContent = "";
    var initial = assessmentState.initial[id];
    var phase = initial ? "再挑戦" : "初回";
    var textarea = card.querySelector(".written-response textarea");
    var rubric = card.querySelector("details.self-rubric");
    var answer = textarea ? textarea.value.trim() : "";
    var answerUpdated = !initial || typeof initial.answer !== "string" || initial.answer !== answer;
    var ready = Boolean(answer && rubric && rubric.open && answerUpdated);
    var prompt = document.createElement("p");
    prompt.className = "written-assessment-prompt";
    prompt.textContent = phase + (initial ? "の回答を更新し、" : "の回答を記入し、") +
      "到達ルーブリックを開くと自己判定できます(キーワード候補確認は参考情報で、意味や因果関係の最終判定はご自身で行ってください)。";
    actions.appendChild(prompt);

    [["met", "到達"], ["review", "要復習"]].forEach(function (option) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "assessment-mark assessment-mark-" + option[0];
      button.textContent = option[1];
      button.disabled = !ready;
      button.addEventListener("click", function () {
        recordAssessment(card, option[0] === "met", "written");
      });
      actions.appendChild(button);
    });
  }

  function updateAssessmentUi() {
    var initialMet = 0;
    var currentMet = 0;
    var recorded = 0;

    assessmentCards.forEach(function (card) {
      var id = questionId(card);
      var initial = assessmentState.initial[id];
      var review = assessmentState.review[id];
      var current = currentAssessmentResult(id);
      if (initial) {
        recorded++;
        if (initial.status === "met") { initialMet++; }
      }
      if (current && current.status === "met") { currentMet++; }

      var status = card.querySelector(".q-assessment-status");
      if (status) {
        status.textContent = "";
        var text = document.createElement("span");
        text.textContent = "初回: " + (initial ? (initial.status === "met" ? "クリア" : "要復習") : "未記録") +
          " / 再挑戦後: " + (review ? (review.status === "met" ? "クリア" : "要復習") : "未記録");
        status.appendChild(text);

        if (card.dataset.assessment !== "written" && card.classList.contains("answered") && current && current.status !== "met") {
          var retry = document.createElement("button");
          retry.type = "button";
          retry.className = "assessment-retry";
          retry.textContent = "この問を再挑戦";
          retry.addEventListener("click", function () { resetChoiceCard(card); });
          status.appendChild(retry);
        }
      }
      if (card.dataset.assessment === "written") { renderWrittenControls(card, id); }
    });

    var summary = document.querySelector(".assessment-summary");
    if (summary) {
      summary.textContent = "初回クリア " + initialMet + " / " + assessmentCards.length +
        "、初回記録済み " + recorded + " / " + assessmentCards.length +
        "、現在のクリア " + currentMet + " / " + assessmentCards.length;
    }
  }

  function recordAssessment(card, met, source) {
    var id = questionId(card);
    if (!id) { return; }
    var result = { status: met ? "met" : "review", source: source, at: new Date().toISOString() };
    if (source === "written") {
      var textarea = card.querySelector(".written-response textarea");
      var rubric = card.querySelector("details.self-rubric");
      var answer = textarea ? textarea.value.trim() : "";
      var initial = assessmentState.initial[id];
      if (!answer || !rubric || !rubric.open || (initial && initial.answer === answer)) { return; }
      result.answer = answer;
    }
    var phase = hasOwn(assessmentState.initial, id) ? "review" : "initial";
    assessmentState[phase][id] = result;
    if (!Array.isArray(assessmentState.attempts[id])) { assessmentState.attempts[id] = []; }
    assessmentState.attempts[id].push(result);
    store(assessmentKey, assessmentState);
    updateAssessmentUi();
  }

  function updateKeywordCheck(card, id) {
    var groups = writtenKeywords[id];
    if (!groups) { return; }
    var textarea = card.querySelector(".written-response textarea");
    var answer = textarea ? textarea.value : "";
    var normalizedAnswer = answer.toLocaleLowerCase();
    var items = Array.prototype.slice.call(card.querySelectorAll(".self-rubric li.rubric-point"));
    var hits = 0;
    items.forEach(function (item, index) {
      var requirements = groups[index] || [];
      var hit = answer.trim() !== "" && requirements.every(function (alternatives) {
        return alternatives.some(function (keyword) {
          return keyword && normalizedAnswer.indexOf(keyword.toLocaleLowerCase()) >= 0;
        });
      });
      item.classList.toggle("kw-hit", hit);
      item.classList.toggle("kw-pending", !hit);
      var status = item.querySelector(".kw-status");
      if (status) { status.textContent = hit ? "\u25b3 \u5019\u88dc\u3042\u308a" : "\u25cb \u5019\u88dc\u306a\u3057"; }
      if (hit) { hits++; }
    });
    var summary = card.querySelector(".kw-summary");
    if (summary) {
      summary.textContent = answer.trim()
        ? "\u30ad\u30fc\u30ef\u30fc\u30c9\u5019\u88dc\u78ba\u8a8d(\u53c2\u8003):" + hits + " / " + items.length +
          " \u89b3\u70b9\u306b\u95a2\u9023\u3059\u308b\u8a9e\u53e5\u306e\u7d44\u307f\u5408\u308f\u305b\u304c\u3042\u308a\u307e\u3059\u3002\u610f\u5473\u3084\u56e0\u679c\u95a2\u4fc2\u306f\u5224\u5b9a\u3057\u306a\u3044\u305f\u3081\u3001\u30eb\u30fc\u30d6\u30ea\u30c3\u30af\u3068\u7167\u5408\u3057\u3066\u81ea\u5206\u3067\u5224\u65ad\u3057\u3066\u304f\u3060\u3055\u3044\u3002"
        : "\u30ad\u30fc\u30ef\u30fc\u30c9\u5019\u88dc\u78ba\u8a8d(\u53c2\u8003):\u56de\u7b54\u3092\u5165\u529b\u3059\u308b\u3068\u8868\u793a\u3055\u308c\u307e\u3059\u3002";
    }
  }

  function setupAssessment() {
    if (PAGE !== "docs/10_final_assessment.html" || !assessmentCards.length) { return; }
    var firstCard = assessmentCards[0];
    var writtenIds = assessmentCards.map(questionId).filter(function (id) { return Boolean(writtenRubrics[id]); });
    var automaticCount = assessmentCards.length - writtenIds.length;
    var guide = document.createElement("div");
    guide.className = "assessment-guide";
    guide.innerHTML = "<h3>" + assessmentCards.length + "問の記録方法</h3><p><strong>自動判定" + automaticCount + "問</strong>は正答するとクリアです。<strong>記述式" + writtenIds.length + "問</strong>(問" + writtenIds.join("・") + ")は、解説を見る前に回答し、ルーブリックの必須観点をすべて説明できた場合にクリアと記録します。初回結果は再挑戦後も残ります。</p>";
    firstCard.parentNode.insertBefore(guide, firstCard);

    var summary = document.createElement("div");
    summary.className = "assessment-summary";
    summary.setAttribute("role", "status");
    summary.setAttribute("aria-live", "polite");
    firstCard.parentNode.insertBefore(summary, firstCard);

    assessmentCards.forEach(function (card) {
      var id = questionId(card);
      card.dataset.questionId = id;
      var choices = card.querySelector(".q-choices");
      if (choices) {
        Array.prototype.slice.call(choices.querySelectorAll("button.q-choice"))
          .sort(function (left, right) { return left.dataset.key.localeCompare(right.dataset.key); })
          .forEach(function (button) { choices.appendChild(button); });
      }
      var head = card.querySelector(".q-head");
      if (head) {
        var difficulty = document.createElement("span");
        difficulty.className = "q-level";
        difficulty.textContent = "問題 " + id + " / " + assessmentCards.length;
        head.appendChild(difficulty);
      }
      var answerBody = card.querySelector(".q-answer-body");
      if (answerBody && card.dataset.related) {
        var reference = document.createElement("p");
        reference.className = "q-reference";
        reference.textContent = "関連章: " + card.dataset.related;
        answerBody.appendChild(reference);
      }
      var status = document.createElement("div");
      status.className = "q-assessment-status";
      status.setAttribute("aria-live", "polite");
      card.appendChild(status);

      if (!writtenRubrics[id]) { return; }
      card.dataset.assessment = "written";
      var tag = card.querySelector(".q-tag");
      if (tag) { tag.textContent = "記述+キーワード確認"; }

      var block = document.createElement("div");
      block.className = "written-response";
      var label = document.createElement("label");
      label.htmlFor = "written-answer-" + id;
      label.textContent = "解説を見る前に、自分の言葉で回答する";
      var textarea = document.createElement("textarea");
      textarea.id = label.htmlFor;
      textarea.rows = 5;
      textarea.placeholder = "ここに回答を記録します";
      textarea.value = typeof assessmentState.drafts[id] === "string" ? assessmentState.drafts[id] : "";
      textarea.addEventListener("input", function () {
        assessmentState.drafts[id] = textarea.value;
        store(assessmentKey, assessmentState);
        renderWrittenControls(card, id);
        updateKeywordCheck(card, id);
      });
      block.appendChild(label);
      block.appendChild(textarea);

      var rubric = document.createElement("details");
      rubric.className = "self-rubric";
      var rubricSummary = document.createElement("summary");
      rubricSummary.textContent = "記述後に開く:到達ルーブリック";
      rubric.appendChild(rubricSummary);
      var rubricBody = document.createElement("div");
      var rubricLead = document.createElement("p");
      rubricLead.textContent = "次の必須観点をすべて、自分の回答で具体的に説明できれば「到達」です。欠ける場合は「要復習」とします。";
      rubricBody.appendChild(rubricLead);
      var list = document.createElement("ul");
      writtenRubrics[id].forEach(function (point) {
        var item = document.createElement("li");
        item.className = "rubric-point";
        var text = document.createElement("span");
        text.className = "rubric-point-text";
        text.textContent = point;
        item.appendChild(text);
        if (writtenKeywords[id]) {
          var status = document.createElement("span");
          status.className = "kw-status";
          status.textContent = "\u25cb \u5019\u88dc\u306a\u3057";
          item.appendChild(status);
        }
        list.appendChild(item);
      });
      rubricBody.appendChild(list);
      if (writtenKeywords[id]) {
        var kwSummary = document.createElement("p");
        kwSummary.className = "kw-summary";
        kwSummary.setAttribute("role", "status");
        kwSummary.setAttribute("aria-live", "polite");
        kwSummary.textContent = "\u30ad\u30fc\u30ef\u30fc\u30c9\u5019\u88dc\u78ba\u8a8d(\u53c2\u8003):\u56de\u7b54\u3092\u5165\u529b\u3059\u308b\u3068\u8868\u793a\u3055\u308c\u307e\u3059\u3002";
        rubricBody.appendChild(kwSummary);
      }
      rubric.appendChild(rubricBody);
      rubric.addEventListener("toggle", function () { renderWrittenControls(card, id); updateKeywordCheck(card, id); });
      block.appendChild(rubric);

      var actions = document.createElement("div");
      actions.className = "written-assessment-actions";
      block.appendChild(actions);
      var questionText = card.querySelector(".q-text");
      questionText.insertAdjacentElement("afterend", block);
      updateKeywordCheck(card, id);
    });
    updateAssessmentUi();
  }
  setupAssessment();

  /* ---------- クイズ:選択式の正誤判定 ---------- */
  document.querySelectorAll(".q-card[data-correct]").forEach(function (card) {
    var correct = card.dataset.correct;
    var fb = card.querySelector(".q-feedback");
    if (fb) {
      fb.setAttribute("role", "status");
      fb.setAttribute("aria-live", "polite");
    }
    card.querySelectorAll("button.q-choice").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (card.classList.contains("answered")) { return; }
        card.classList.add("answered");
        var chosen = btn.dataset.key;
        card.querySelectorAll("button.q-choice").forEach(function (b) {
          if (b.dataset.key === correct) { b.classList.add("is-correct"); }
          else if (b === btn) { b.classList.add("is-wrong"); }
          b.disabled = true;
          b.setAttribute("aria-pressed", String(b === btn));
        });
        if (fb) {
          if (chosen === correct) {
            fb.textContent = "⭕ 正解です!解説も確認しましょう。";
            fb.classList.add("ok");
          } else {
            fb.textContent = "❌ 不正解…正解は「" + correct + "」です。解説を読んで復習しましょう。";
            fb.classList.add("ng");
          }
        }
        if (PAGE === "docs/10_final_assessment.html") {
          recordAssessment(card, chosen === correct, "choice");
        }
      });
    });
  });

  /* ---------- チェックリストの保存・進捗 ---------- */
  var tasks = document.querySelectorAll("li.task input[type=checkbox]");
  if (tasks.length) {
    var saved = load("ait.check." + PAGE, {});
    tasks.forEach(function (cb, i) {
      cb.dataset.idx = i;
      if (saved[i]) { cb.checked = true; cb.closest("li.task").classList.add("done"); }
      cb.addEventListener("change", function () {
        cb.closest("li.task").classList.toggle("done", cb.checked);
        saved[cb.dataset.idx] = cb.checked;
        store("ait.check." + PAGE, saved);
        updateProgress();
      });
    });
    var box = document.querySelector(".progress-box");
    var track = box ? box.querySelector(".progress-track") : null;
    if (track) {
      track.setAttribute("role", "progressbar");
      track.setAttribute("aria-label", "チェック項目の達成状況");
      track.setAttribute("aria-valuemin", "0");
      track.setAttribute("aria-valuemax", String(tasks.length));
    }
    function updateProgress() {
      if (!box) { return; }
      var done = 0;
      tasks.forEach(function (cb) { if (cb.checked) { done++; } });
      var pct = Math.round((done / tasks.length) * 100);
      box.querySelector(".progress-fill").style.width = pct + "%";
      box.querySelector(".progress-label").textContent = done + " / " + tasks.length + " (" + pct + "%)";
      if (track) { track.setAttribute("aria-valuenow", String(done)); }
    }
    updateProgress();
  }

  /* ---------- クイズ:穴埋め(cloze) — 全部埋めてから一括判定 ---------- */
  document.querySelectorAll(".cloze").forEach(function (cz) {
    var blanks = Array.prototype.slice.call(cz.querySelectorAll(".blank"));
    var chips = Array.prototype.slice.call(cz.querySelectorAll("button.chip"));
    var checkBtn = cz.querySelector(".cloze-check");
    var result = cz.querySelector(".cloze-result");
    var card = cz.closest(".q-card");
    if (result) {
      result.setAttribute("role", "status");
      result.setAttribute("aria-live", "polite");
    }

    function describeBlank(blank, index) {
      var value = blank.dataset.v ? "入力済み: " + blank.dataset.v + "。EnterまたはSpaceで取り消し" : "未入力";
      blank.setAttribute("aria-label", "空欄" + (index + 1) + "、" + value);
    }

    function firstEmpty() {
      for (var i = 0; i < blanks.length; i++) {
        if (!blanks[i].dataset.v) { return blanks[i]; }
      }
      return null;
    }
    function refresh() {
      var empty = firstEmpty();
      blanks.forEach(function (b, index) {
        b.classList.toggle("active", b === empty);
        describeBlank(b, index);
      });
      if (checkBtn) { checkBtn.disabled = !!empty; }
    }

    function clearBlank(blank) {
      if (blank.classList.contains("ok") || !blank.dataset.v) { return; }
      if (blank._chip) { blank._chip.disabled = false; blank._chip.classList.remove("used"); }
      delete blank.dataset.v;
      blank._chip = null;
      blank.textContent = "?";
      blank.classList.remove("pending", "ng");
      if (result) { result.textContent = ""; result.className = "cloze-result"; }
      refresh();
    }

    chips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        if (chip.disabled) { return; }
        var b = firstEmpty();
        if (!b) { return; }
        b.dataset.v = chip.textContent;
        b.textContent = chip.textContent;
        b.classList.add("pending");
        b.classList.remove("ng");
        b._chip = chip;
        chip.disabled = true;
        chip.classList.add("used");
        refresh();
      });
    });

    blanks.forEach(function (b, index) {
      b.setAttribute("role", "button");
      b.tabIndex = 0;
      describeBlank(b, index);
      b.addEventListener("click", function () {
        clearBlank(b);
      });
      b.addEventListener("keydown", function (event) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          clearBlank(b);
        }
      });
    });

    if (checkBtn) {
      checkBtn.addEventListener("click", function () {
        var ok = 0;
        var orderIndependent = cz.dataset.orderIndependent === "true";
        var pool = orderIndependent ? blanks.map(function (b) { return b.dataset.a; }) : [];
        var exactMatches = blanks.map(function (b) {
          var exact = b.dataset.v === b.dataset.a;
          if (orderIndependent && exact) {
            var idx = pool.indexOf(b.dataset.a);
            if (idx >= 0) { pool.splice(idx, 1); }
          }
          return exact;
        });
        blanks.forEach(function (b, index) {
          var matched = exactMatches[index];
          if (orderIndependent && !matched) {
            var idx = pool.indexOf(b.dataset.v);
            if (idx >= 0) { pool.splice(idx, 1); matched = true; }
          }
          if (matched) {
            b.classList.remove("pending", "ng");
            b.classList.add("ok");
            ok++;
          } else {
            b.classList.remove("pending");
            b.classList.add("ng");
          }
        });
        if (ok === blanks.length) {
          result.textContent = "🎉 全問正解!下の解説も開いて確認しましょう。";
          result.className = "cloze-result all-ok";
          checkBtn.hidden = true;
        } else {
          result.textContent = "⭕ " + ok + " / " + blanks.length + " 問正解。赤い空欄をクリックして入れ直し、もう一度答え合わせ!";
          result.className = "cloze-result some-ng";
          checkBtn.disabled = true;
        }
        blanks.forEach(function (b) { b.classList.remove("active"); });
        if (PAGE === "docs/10_final_assessment.html" && card && card.dataset.assessment !== "written") {
          recordAssessment(card, ok === blanks.length, "cloze");
        }
      });
    }

    refresh();
  });

  /* ---------- テンプレート・リポジトリ設定:本文をMarkdown形式でコピー ---------- */
  function normalizeReusableText(value) {
    return value.replace(/\u00a0/g, " ").replace(/\r/g, "")
      .replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n").trim();
  }

  function reusableInlineText(node) {
    if (node.nodeType === Node.TEXT_NODE) { return node.nodeValue; }
    if (node.nodeType !== Node.ELEMENT_NODE) { return ""; }
    var element = node;
    if (element.matches("button, input, .h-icon, .utility-status, .reuse-editor-control")) { return ""; }
    if (element.tagName === "BR") { return "\n"; }
    if (element.tagName === "CODE" && !element.closest(".code-block")) {
      return "`" + element.textContent.trim() + "`";
    }
    var text = "";
    Array.prototype.forEach.call(element.childNodes, function (child) {
      text += reusableInlineText(child);
    });
    return text;
  }

  function serializeReusableList(list) {
    var ordered = list.tagName === "OL";
    var items = Array.prototype.filter.call(list.children, function (child) {
      return child.tagName === "LI";
    });
    return items.map(function (item, index) {
      var clone = item.cloneNode(true);
      clone.querySelectorAll("ul, ol").forEach(function (nested) { nested.remove(); });
      var checkbox = item.querySelector("input[type=checkbox]");
      var marker = item.classList.contains("task") ? "- [" + (checkbox && checkbox.checked ? "x" : " ") + "] " :
        (ordered ? (index + 1) + ". " : "- ");
      var line = marker + normalizeReusableText(reusableInlineText(clone));
      Array.prototype.forEach.call(item.children, function (child) {
        if (child.tagName === "UL" || child.tagName === "OL") {
          line += "\n" + serializeReusableList(child).split("\n").map(function (nestedLine) {
            return "  " + nestedLine;
          }).join("\n");
        }
      });
      return line;
    }).join("\n");
  }

  function serializeReusableTable(table) {
    var rows = Array.prototype.slice.call(table.querySelectorAll("tr"));
    if (!rows.length) { return ""; }
    var values = rows.map(function (row) {
      return Array.prototype.map.call(Array.prototype.filter.call(row.children, function (cell) {
        return !cell.classList.contains("reuse-control-cell");
      }), function (cell) {
        return normalizeReusableText(reusableInlineText(cell)).replace(/\|/g, "\\|").replace(/\n/g, "<br>");
      });
    });
    var columns = values.reduce(function (count, row) { return Math.max(count, row.length); }, 0);
    values.forEach(function (row) { while (row.length < columns) { row.push(""); } });
    var output = ["| " + values[0].join(" | ") + " |", "| " + values[0].map(function () { return "---"; }).join(" | ") + " |"];
    values.slice(1).forEach(function (row) { output.push("| " + row.join(" | ") + " |"); });
    return output.join("\n");
  }

  function serializeReusableChildren(element) {
    var blocks = [];
    Array.prototype.forEach.call(element.childNodes, function (child) {
      var block = serializeReusableNode(child);
      if (block) { blocks.push(block); }
    });
    return blocks.join("\n\n");
  }

  function serializeReusableNode(node) {
    if (node.nodeType === Node.COMMENT_NODE) {
      var comment = normalizeReusableText(node.nodeValue);
      return comment ? "<!-- " + comment + " -->" : "";
    }
    if (node.nodeType === Node.TEXT_NODE) { return normalizeReusableText(node.nodeValue); }
    if (node.nodeType !== Node.ELEMENT_NODE) { return ""; }
    var element = node;
    var tag = element.tagName;
    if (element.classList.contains("reuse-editor-control")) { return ""; }
    if (element.classList.contains("reuse-text-list")) {
      return Array.prototype.map.call(element.querySelectorAll(":scope > .reuse-text-item .reuse-text-value"), function (field) {
        return normalizeReusableText(field.textContent);
      }).filter(Boolean).join("\n\n");
    }
    if (/^H[1-6]$/.test(tag)) {
      return Array(parseInt(tag.slice(1), 10) + 1).join("#") + " " + normalizeReusableText(reusableInlineText(element));
    }
    if (tag === "P") { return normalizeReusableText(reusableInlineText(element)); }
    if (tag === "UL" || tag === "OL") { return serializeReusableList(element); }
    if (element.classList.contains("code-block")) {
      var language = element.querySelector(".code-head span");
      var code = element.querySelector("pre code");
      return code ? "```" + (language ? language.textContent.trim() : "") + "\n" + code.textContent.replace(/\n$/, "") + "\n```" : "";
    }
    if (tag === "TABLE") { return serializeReusableTable(element); }
    if (tag === "HR") { return "---"; }
    return serializeReusableChildren(element);
  }

  function reusablePageMarkdown() {
    var main = document.querySelector("main.page");
    if (!main) { return ""; }
    var parts = [];
    if (PAGE.indexOf("templates/") === 0) {
      var title = main.querySelector(".hero h1");
      if (title) { parts.push("# " + normalizeReusableText(title.textContent)); }
    }
    main.querySelectorAll("section.card").forEach(function (section) {
      var code = section.querySelector(".code-block pre code");
      if (PAGE.indexOf("github/agents/") === 0 && !section.id && code && code.textContent.trim().indexOf("---") === 0) {
        parts.push(code.textContent.trim());
      } else if (section.id) {
        parts.push(serializeReusableChildren(section));
      }
    });
    return parts.filter(Boolean).join("\n\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  }

  function setupReusablePageCopy() {
    if (PAGE.indexOf("templates/") !== 0 && PAGE.indexOf("github/") !== 0) { return; }
    var main = document.querySelector("main.page");
    if (!main) { return; }
    var draftKey = "ait.reusableDraft." + PAGE;
    var editing = false;
    var repeaters = [];
    var repeaterTemplates = {};

    function sectionLabel(element) {
      var section = element.closest("section.card");
      var title = section ? section.querySelector("h2") : null;
      return (title ? normalizeReusableText(title.textContent) : "テンプレート") + "の入力欄";
    }

    function markEditable(element, key, label, inRepeater) {
      if (!element) { return; }
      element.dataset.reuseField = key;
      element.dataset.reuseLabel = label || sectionLabel(element);
      if (inRepeater) { element.dataset.reuseInRepeater = "true"; }
      else { delete element.dataset.reuseInRepeater; }
    }

    function splitLabeledItems(sectionSelector) {
      var section = main.querySelector(sectionSelector);
      if (!section) { return; }
      Array.prototype.forEach.call(section.querySelectorAll(":scope > ul > li"), function (item, index) {
        var text = item.textContent;
        var separator = text.indexOf(":");
        if (separator < 0) { return; }
        var labelText = text.slice(0, separator + 1);
        var valueText = text.slice(separator + 1);
        item.textContent = "";
        var label = document.createElement("span");
        label.className = "reuse-fixed-label";
        label.textContent = labelText;
        var value = document.createElement("span");
        value.className = "reuse-labeled-value";
        value.textContent = valueText;
        item.appendChild(label);
        item.appendChild(document.createTextNode(" "));
        item.appendChild(value);
        markEditable(value, section.id + ".meta." + index, labelText + "の入力欄", false);
      });
    }

    function registerTable(table, key, repeatable, fixedColumns) {
      if (!table || !table.tBodies.length || !table.tBodies[0].rows.length) { return; }
      table.dataset.reuseTable = key;
      table.dataset.reuseFixedColumns = (fixedColumns || []).join(",");
      if (repeatable) {
        table.dataset.reuseRepeater = key;
        repeaters.push({ key: key, type: "table", element: table, minimum: 1 });
        repeaterTemplates[key] = table.tBodies[0].rows[0].cloneNode(true);
      }
    }

    function registerSectionTables(sectionSelector, prefix, repeatable, fixedColumns) {
      var section = main.querySelector(sectionSelector);
      if (!section) { return; }
      Array.prototype.forEach.call(section.querySelectorAll("table"), function (table, index) {
        registerTable(table, prefix + ".table." + index, repeatable, fixedColumns);
      });
    }

    function registerList(list, key) {
      if (!list || !list.children.length) { return; }
      list.dataset.reuseRepeater = key;
      repeaters.push({ key: key, type: "list", element: list, minimum: 1 });
      repeaterTemplates[key] = list.children[0].cloneNode(true);
    }

    function removePlaceholderNodes(section) {
      Array.prototype.forEach.call(section.children, function (child) {
        if ((child.tagName === "H2" || child.tagName === "P") && normalizeReusableText(child.textContent) === "-") {
          child.remove();
        }
      });
    }

    function createTextItem(value) {
      var item = document.createElement("div");
      item.className = "reuse-text-item";
      var field = document.createElement("div");
      field.className = "reuse-text-value";
      field.textContent = value || "";
      item.appendChild(field);
      return item;
    }

    function createTextRepeater(section, key, anchor) {
      var container = document.createElement("div");
      container.className = "reuse-text-list";
      container.dataset.reuseRepeater = key;
      container.appendChild(createTextItem(""));
      if (anchor && anchor.parentNode === section) { anchor.insertAdjacentElement("afterend", container); }
      else { section.appendChild(container); }
      repeaters.push({ key: key, type: "text", element: container, minimum: 1 });
      repeaterTemplates[key] = createTextItem("");
    }

    function configureTextSection(sectionSelector, key) {
      var section = main.querySelector(sectionSelector);
      if (!section) { return; }
      removePlaceholderNodes(section);
      createTextRepeater(section, key, null);
    }

    function markParagraph(selector, key) {
      var paragraph = main.querySelector(selector);
      if (paragraph) { markEditable(paragraph, key, sectionLabel(paragraph), false); }
    }

    function markCode(selector, key) {
      var code = main.querySelector(selector);
      if (code) { markEditable(code, key, sectionLabel(code), false); }
    }

    function configurePage() {
      var tables;
      if (PAGE === "templates/requirement_template.html") {
        splitLabeledItems("#sec-0");
        main.querySelectorAll("section.card[id] table").forEach(function (table, index) {
          registerTable(table, "requirements.table." + index, true, []);
        });
        main.querySelectorAll("section.card[id] pre code").forEach(function (code, index) {
          markEditable(code, "requirements.code." + index, sectionLabel(code), false);
        });
      } else if (PAGE === "templates/test_case_template.html") {
        splitLabeledItems("#sec-1");
        registerSectionTables("#sec-1", "test-cases", true, []);
        registerSectionTables("#sec-2", "coverage", true, []);
        registerSectionTables("#sec-3", "defect", false, [0]);
        registerSectionTables("#sec-4", "tdd", true, []);
      } else if (PAGE === "templates/ai_review_checklist.html") {
        tables = main.querySelectorAll("#sec-9 table");
        registerTable(tables[0], "review-records", true, []);
        registerTable(tables[1], "review-summary", false, [0]);
      } else if (PAGE === "templates/reflection_template.html") {
        splitLabeledItems("#sec-0");
        [1, 2, 3, 4, 5, 8, 9, 10].forEach(function (number) {
          configureTextSection("#sec-" + number, "reflection.text." + number);
        });
        registerSectionTables("#sec-6", "reflection-decisions", true, []);
        registerSectionTables("#sec-11", "reflection-goals", false, [0]);
      } else if (PAGE === "github/agents/test-case-review.agent.html") {
        markParagraph("#sec-0 > p", "agent.role");
        markParagraph("#sec-1 > p", "agent.purpose");
        [2, 3, 4, 5, 7, 8].forEach(function (number) {
          var section = main.querySelector("#sec-" + number);
          var list = section ? section.querySelector(":scope > ul, :scope > ol") : null;
          registerList(list, "agent.list." + number);
        });
        var outputIntro = main.querySelector("#sec-6 > p");
        if (outputIntro) {
          outputIntro.innerHTML = "以下の<span class=\"reuse-inline-value\">Markdown</span>形式で報告する。";
          markEditable(outputIntro.querySelector(".reuse-inline-value"), "agent.output-format", "出力形式名", false);
        }
      } else if (PAGE === "github/pull_request_template.html") {
        [0, 1, 6].forEach(function (number) {
          configureTextSection("#sec-" + number, "pr.text." + number);
        });
        var reflection = main.querySelector("#sec-7");
        if (reflection) {
          Array.prototype.forEach.call(reflection.querySelectorAll(":scope > h3"), function (heading, index) {
            var paragraph = heading.nextElementSibling;
            if (paragraph && paragraph.tagName === "P") { paragraph.remove(); }
            createTextRepeater(reflection, "pr.reflection." + index, heading);
          });
        }
        markParagraph("#sec-3 > p", "pr.copilot");
        markCode("#sec-5 pre code", "pr.test-result");
      }
    }

    function fixedColumns(table) {
      var value = table.dataset.reuseFixedColumns || "";
      return value ? value.split(",").map(function (column) { return parseInt(column, 10); }) : [];
    }

    function editorButton(label, action, key, className) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "reuse-editor-button reuse-editor-control" + (className ? " " + className : "");
      button.dataset.reuseAction = action;
      button.dataset.reuseKey = key;
      button.textContent = label;
      return button;
    }

    function ensureToolbar(element, key, type) {
      var existing = main.querySelector(".reuse-editor-actions[data-reuse-key=\"" + key + "\"]");
      if (existing) { return; }
      var actions = document.createElement("div");
      actions.className = "reuse-editor-actions reuse-editor-control";
      actions.dataset.reuseKey = key;
      actions.appendChild(editorButton(type === "table" ? "+ 行を追加" : "+ 入力欄を追加", "add", key, "reuse-add-button"));
      element.insertAdjacentElement("afterend", actions);
    }

    function prepareTable(repeater) {
      var table = repeater.element;
      var key = table.dataset.reuseTable;
      var locked = fixedColumns(table);
      table.querySelectorAll(".reuse-control-cell").forEach(function (cell) { cell.remove(); });
      Array.prototype.forEach.call(table.tBodies[0].rows, function (row, rowIndex) {
        Array.prototype.forEach.call(row.cells, function (cell, columnIndex) {
          if (locked.indexOf(columnIndex) < 0) {
            markEditable(cell, key + "." + rowIndex + "." + columnIndex, sectionLabel(cell), Boolean(table.dataset.reuseRepeater));
          } else {
            delete cell.dataset.reuseField;
            delete cell.dataset.reuseLabel;
            delete cell.dataset.reuseInRepeater;
            cell.classList.add("reuse-fixed-cell");
          }
        });
        if (table.dataset.reuseRepeater) {
          var control = row.insertCell(-1);
          control.className = "reuse-control-cell reuse-editor-control";
          var remove = editorButton("×", "remove", table.dataset.reuseRepeater, "reuse-remove-button");
          remove.setAttribute("aria-label", "この行を削除");
          remove.title = "この行を削除";
          remove.disabled = table.tBodies[0].rows.length <= 1;
          control.appendChild(remove);
        }
      });
      if (table.dataset.reuseRepeater) {
        var headerRow = table.tHead && table.tHead.rows.length ? table.tHead.rows[0] : null;
        if (headerRow) {
          var header = document.createElement("th");
          header.className = "reuse-control-cell reuse-editor-control";
          header.scope = "col";
          header.textContent = "操作";
          headerRow.appendChild(header);
        }
        ensureToolbar(table.closest(".table-wrap") || table, table.dataset.reuseRepeater, "table");
      }
    }

    function prepareList(repeater) {
      var list = repeater.element;
      Array.prototype.forEach.call(list.children, function (item, index) {
        var value = item.querySelector(":scope > .reuse-list-value");
        if (!value) {
          value = document.createElement("span");
          value.className = "reuse-list-value";
          while (item.firstChild) { value.appendChild(item.firstChild); }
          item.appendChild(value);
        }
        item.querySelectorAll(":scope > .reuse-remove-button").forEach(function (button) { button.remove(); });
        markEditable(value, repeater.key + "." + index, sectionLabel(item), true);
        var remove = editorButton("×", "remove", repeater.key, "reuse-remove-button");
        remove.setAttribute("aria-label", "この入力欄を削除");
        remove.title = "この入力欄を削除";
        remove.disabled = list.children.length <= 1;
        item.appendChild(remove);
      });
      ensureToolbar(list, repeater.key, "list");
    }

    function prepareText(repeater) {
      Array.prototype.forEach.call(repeater.element.querySelectorAll(":scope > .reuse-text-item"), function (item, index) {
        var value = item.querySelector(".reuse-text-value");
        item.querySelectorAll(":scope > .reuse-remove-button").forEach(function (button) { button.remove(); });
        markEditable(value, repeater.key + "." + index, sectionLabel(item), true);
        var remove = editorButton("×", "remove", repeater.key, "reuse-remove-button");
        remove.setAttribute("aria-label", "この入力欄を削除");
        remove.title = "この入力欄を削除";
        remove.disabled = repeater.element.children.length <= 1;
        item.appendChild(remove);
      });
      ensureToolbar(repeater.element, repeater.key, "text");
    }

    function applyEditMode() {
      main.classList.toggle("reuse-editing", editing);
      main.querySelectorAll("[data-reuse-field]").forEach(function (field) {
        if (editing) {
          field.setAttribute("contenteditable", "plaintext-only");
          field.setAttribute("aria-label", field.dataset.reuseLabel);
        } else {
          field.removeAttribute("contenteditable");
          field.removeAttribute("aria-label");
        }
      });
    }

    function refreshEditor() {
      main.querySelectorAll("table[data-reuse-table]").forEach(function (table) {
        prepareTable({ element: table });
      });
      repeaters.forEach(function (repeater) {
        if (repeater.type === "list") { prepareList(repeater); }
        if (repeater.type === "text") { prepareText(repeater); }
      });
      applyEditMode();
    }

    function captureRepeater(repeater) {
      if (repeater.type === "table") {
        return Array.prototype.map.call(repeater.element.tBodies[0].rows, function (row) {
          return Array.prototype.map.call(Array.prototype.filter.call(row.cells, function (cell) {
            return !cell.classList.contains("reuse-control-cell");
          }), function (cell) { return cell.textContent; });
        });
      }
      if (repeater.type === "list") {
        return Array.prototype.map.call(repeater.element.children, function (item) {
          var value = item.querySelector(":scope > .reuse-list-value");
          return value ? value.textContent : item.textContent;
        });
      }
      return Array.prototype.map.call(repeater.element.querySelectorAll(":scope > .reuse-text-item .reuse-text-value"), function (field) {
        return field.textContent;
      });
    }

    function captureState() {
      var values = {};
      main.querySelectorAll("[data-reuse-field]:not([data-reuse-in-repeater])").forEach(function (field) {
        values[field.dataset.reuseField] = field.textContent;
      });
      var repeated = {};
      repeaters.forEach(function (repeater) { repeated[repeater.key] = captureRepeater(repeater); });
      return { version: 2, values: values, repeaters: repeated };
    }

    function restoreRepeater(repeater, values) {
      if (!Array.isArray(values) || !values.length) { return; }
      if (repeater.type === "table") {
        var body = repeater.element.tBodies[0];
        body.textContent = "";
        values.forEach(function (rowValues) {
          var row = repeaterTemplates[repeater.key].cloneNode(true);
          row.querySelectorAll(".reuse-control-cell").forEach(function (cell) { cell.remove(); });
          Array.prototype.forEach.call(row.cells, function (cell, index) {
            cell.textContent = Array.isArray(rowValues) && typeof rowValues[index] === "string" ? rowValues[index] : "";
          });
          body.appendChild(row);
        });
      } else if (repeater.type === "list") {
        repeater.element.textContent = "";
        values.forEach(function (value) {
          var item = repeaterTemplates[repeater.key].cloneNode(true);
          item.textContent = typeof value === "string" ? value : "";
          repeater.element.appendChild(item);
        });
      } else {
        repeater.element.textContent = "";
        values.forEach(function (value) {
          repeater.element.appendChild(createTextItem(typeof value === "string" ? value : ""));
        });
      }
    }

    function applyState(state) {
      if (!isRecord(state) || state.version !== 2) { return; }
      repeaters.forEach(function (repeater) {
        if (state.repeaters && Array.isArray(state.repeaters[repeater.key])) {
          restoreRepeater(repeater, state.repeaters[repeater.key]);
        }
      });
      refreshEditor();
      if (isRecord(state.values)) {
        Object.keys(state.values).forEach(function (key) {
          var field = main.querySelector("[data-reuse-field=\"" + key + "\"]");
          if (field && typeof state.values[key] === "string") { field.textContent = state.values[key]; }
        });
      }
    }

    configurePage();
    refreshEditor();
    var initialState = captureState();
    var draft = load(draftKey, {});
    if (isRecord(draft) && draft.version === 2) { applyState(draft); }

    var tools = document.createElement("div");
    tools.className = "page-copy-tools";
    tools.setAttribute("role", "group");
    tools.setAttribute("aria-label", "テンプレート編集操作");
    var editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "utility-action";
    editButton.setAttribute("aria-pressed", "false");
    editButton.innerHTML = "<span aria-hidden=\"true\">✎</span> 編集を開始";
    var resetButton = document.createElement("button");
    resetButton.type = "button";
    resetButton.className = "utility-action";
    resetButton.innerHTML = "<span aria-hidden=\"true\">↺</span> 入力をリセット";
    var copyButton = document.createElement("button");
    copyButton.type = "button";
    copyButton.className = "utility-action utility-action-primary";
    copyButton.innerHTML = "<span aria-hidden=\"true\">📋</span> Markdown形式でコピー";
    var status = document.createElement("span");
    status.className = "utility-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    tools.appendChild(editButton);
    tools.appendChild(resetButton);
    tools.appendChild(copyButton);
    tools.appendChild(status);
    var anchor = main.querySelector(".progress-box, .page-chips, section.card");
    main.insertBefore(tools, anchor);

    function hasReusableInput() {
      var checkedTask = Array.prototype.some.call(main.querySelectorAll("li.task input[type=checkbox]"), function (checkbox) {
        return checkbox.checked;
      });
      return JSON.stringify(captureState()) !== JSON.stringify(initialState) || checkedTask;
    }

    function updateResetButton() {
      resetButton.disabled = !hasReusableInput();
    }

    function saveReusableDraft() {
      var state = captureState();
      if (JSON.stringify(state) !== JSON.stringify(initialState)) { store(draftKey, state); }
      else {
        try { localStorage.removeItem(draftKey); } catch (e) { /* private mode等 */ }
      }
      updateResetButton();
      status.textContent = "入力内容を保存しました。";
    }

    function setEditMode(nextEditing) {
      editing = nextEditing;
      main.classList.toggle("reuse-editing", editing);
      editButton.setAttribute("aria-pressed", String(editing));
      editButton.innerHTML = editing ? "<span aria-hidden=\"true\">✓</span> 編集を終了" :
        "<span aria-hidden=\"true\">✎</span> 編集を開始";
      applyEditMode();
      status.textContent = editing ? "入力内容はこのブラウザーに自動保存されます。" : "編集を終了しました。";
      if (editing) {
        var firstBlank = Array.prototype.find.call(main.querySelectorAll("[data-reuse-field]"), function (field) {
          var text = field.textContent.trim();
          return !text || text === "-";
        });
        if (firstBlank) { firstBlank.focus(); }
      }
    }

    main.addEventListener("input", function (event) {
      if (event.target.closest("[data-reuse-field]")) { saveReusableDraft(); }
    });
    main.querySelectorAll("li.task input[type=checkbox]").forEach(function (checkbox) {
      checkbox.addEventListener("change", updateResetButton);
    });

    editButton.addEventListener("click", function () {
      setEditMode(editButton.getAttribute("aria-pressed") !== "true");
    });
    main.addEventListener("click", function (event) {
      var button = event.target.closest("[data-reuse-action]");
      if (!button) { return; }
      var repeater = repeaters.find(function (item) { return item.key === button.dataset.reuseKey; });
      if (!repeater) { return; }
      if (button.dataset.reuseAction === "add") {
        if (repeater.type === "table") {
          var row = repeaterTemplates[repeater.key].cloneNode(true);
          row.querySelectorAll(".reuse-control-cell").forEach(function (cell) { cell.remove(); });
          Array.prototype.forEach.call(row.cells, function (cell) { cell.textContent = ""; });
          repeater.element.tBodies[0].appendChild(row);
        } else if (repeater.type === "list") {
          var item = repeaterTemplates[repeater.key].cloneNode(true);
          item.textContent = "";
          repeater.element.appendChild(item);
        } else {
          repeater.element.appendChild(createTextItem(""));
        }
        refreshEditor();
        saveReusableDraft();
        var addedFields = repeater.element.querySelectorAll("[data-reuse-field]");
        if (addedFields.length) { addedFields[addedFields.length - 1].focus(); }
      } else if (button.dataset.reuseAction === "remove") {
        if (repeater.type === "table" && repeater.element.tBodies[0].rows.length > 1) {
          button.closest("tr").remove();
        } else if (repeater.type === "list" && repeater.element.children.length > 1) {
          button.closest("li").remove();
        } else if (repeater.type === "text" && repeater.element.children.length > 1) {
          button.closest(".reuse-text-item").remove();
        } else { return; }
        refreshEditor();
        saveReusableDraft();
      }
    });
    resetButton.addEventListener("click", function () {
      if (!window.confirm("このページで入力・チェックした内容をすべてリセットしますか?")) { return; }
      applyState(initialState);
      main.querySelectorAll("li.task input[type=checkbox]").forEach(function (checkbox) {
        if (checkbox.checked) {
          checkbox.checked = false;
          checkbox.dispatchEvent(new Event("change", { bubbles: true }));
        }
      });
      try {
        localStorage.removeItem(draftKey);
        localStorage.removeItem("ait.check." + PAGE);
      } catch (e) { /* private mode等 */ }
      refreshEditor();
      updateResetButton();
      status.textContent = "入力内容をリセットしました。";
    });
    copyButton.addEventListener("click", function () {
      var markdown = reusablePageMarkdown();
      copyText(markdown, function () {
        status.textContent = "現在の入力内容をコピーしました。";
      }, function () {
        status.textContent = "コピーできませんでした。";
      });
    });
    updateResetButton();
  }
  setupReusablePageCopy();

  /* ---------- コードブロック:コピー ---------- */
  document.querySelectorAll(".code-block").forEach(function (block) {
    var btn = block.querySelector(".code-copy");
    var code = block.querySelector("pre code");
    if (!btn || !code) { return; }
    btn.addEventListener("click", function () {
      function showResult(message) {
        btn.textContent = message;
        setTimeout(function () { btn.textContent = "コピー"; }, 1600);
      }
      copyText(code.textContent, function () { showResult("コピーしました"); }, function () { showResult("コピーできません"); });
    });
  });
})();
