(function () {
  "use strict";

  var sidebar = document.getElementById("sidebar");
  if (!sidebar) { return; }

  var root = document.body.dataset.trainingRoot || ".";
  var current = document.body.dataset.page || "index.html";
  var groups = [
    { title: "はじめに", color: "#2dd4bf", pages: [
      ["index.html", "ホーム"],
      ["docs/00_setup.html", "第1章 学習環境の準備"]
    ]},
    { title: "基礎編", color: "#fb923c", pages: [
      ["docs/01_data_basics.html", "第2章 データとテーブルの基礎"],
      ["docs/02_crud.html", "第3章 CRUD操作"],
      ["docs/03_query.html", "第4章 検索・並び替え・集計"]
    ]},
    { title: "設計・運用編", color: "#2f6fed", pages: [
      ["docs/04_keys_join.html", "第5章 主キー・外部キーとJOIN"],
      ["docs/05_normalization.html", "第6章 正規化"],
      ["docs/06_transaction.html", "第7章 トランザクション"],
      ["docs/07_index_performance.html", "第8章 インデックスと性能"]
    ]},
    { title: "Java連携", color: "#ea580c", pages: [
      ["docs/08_java_integration.html", "第9章 JavaからのSQL利用"]
    ]},
    { title: "総仕上げ", color: "#475569", pages: [
      ["docs/09_assessment.html", "第10章 総合理解度確認"]
    ]},
    { title: "リファレンス", color: "#94a3b8", pages: [
      ["docs/10_glossary.html", "専門用語集"]
    ]},
    { title: "関連教材", color: "#a855f7", pages: [
      ["../java-training/index.html", "Java・JavaScript育成研修へ"],
      ["../graph-db-training/index.html", "グラフDB(Neo4j)研修へ"],
      ["../html/index.html", "AI開発研修へ"]
    ]}
  ];

  var title = document.createElement("a");
  title.className = "site-title";
  title.href = root + "/index.html";
  title.innerHTML = "<small>ENGINEER FOUNDATION</small>SQL・データベース研修";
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
