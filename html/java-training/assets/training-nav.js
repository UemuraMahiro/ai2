(function () {
  "use strict";

  var sidebar = document.getElementById("sidebar");
  if (!sidebar) { return; }

  var root = document.body.dataset.trainingRoot || ".";
  var current = document.body.dataset.page || "index.html";
  var groups = [
    { title: "はじめに", color: "#2dd4bf", pages: [
      ["index.html", "ホーム"],
      ["docs/00_preassessment.html", "学習前の理解度確認"],
      ["docs/01_setup.html", "第1章 環境構築と実行"]
    ]},
    { title: "Java編", color: "#fb923c", pages: [
      ["docs/02_java_basics.html", "第2章 Javaの基本"],
      ["docs/03_java_design_test.html", "第3章 設計・例外・テスト"]
    ]},
    { title: "JavaScript編", color: "#facc15", pages: [
      ["docs/04_js_basics.html", "第4章 JavaScriptの基本"],
      ["docs/05_browser_async.html", "第5章 DOMと非同期処理"],
      ["docs/06_js_modules_test.html", "第6章 モジュールとテスト"]
    ]},
    { title: "実践編", color: "#60a5fa", pages: [
      ["docs/07_fullstack_handson.html", "第7章 API連携ハンズオン"],
      ["docs/08_assessment.html", "第8章 総合理解度確認"]
    ]},
    { title: "リファレンス", color: "#94a3b8", pages: [
      ["docs/09_glossary.html", "専門用語集"]
    ]},
    { title: "関連教材", color: "#a855f7", pages: [
      ["../sql-training/index.html", "SQL・データベース研修へ"],
      ["../graph-db-training/index.html", "グラフDB(Neo4j)研修へ"],
      ["../html/index.html", "AI開発研修(別プロジェクト)へ"]
    ]}
  ];

  var title = document.createElement("a");
  title.className = "site-title";
  title.href = root + "/index.html";
  title.innerHTML = "<small>ENGINEER FOUNDATION</small>Java・JavaScript育成研修";
  sidebar.appendChild(title);

  groups.forEach(function (group) {
    var heading = document.createElement("div");
    heading.className = "nav-section";
    heading.textContent = group.title;
    sidebar.appendChild(heading);

    group.pages.forEach(function (page) {
      var link = document.createElement("a");
      link.className = "nav-link" + (page[0] === current ? " current" : "");
      link.dataset.page = page[0];
      link.href = root + "/" + page[0];
      link.innerHTML = '<span class="nav-dot" style="--dot:' + group.color + '"></span><span></span><span class="nav-check">●</span>';
      link.children[1].textContent = page[1];
      sidebar.appendChild(link);
    });
  });
}());