# Task App Starter

Java 21、Spring Boot、Vanilla JavaScriptを使う研修用タスク管理アプリです。データはメモリに保存されるため、アプリを停止すると初期化されます。

## 必要な環境

- JDK 21
- Maven 3.9以上
- Node.js 22 LTSとnpm（JavaScriptテストを行う場合）

確認:

```console
check-env.cmd
java --version
javac --version
mvn --version
node --version
npm --version
```

## 起動

```console
mvn spring-boot:run
```

ブラウザで `http://localhost:8080/` を開きます。停止は起動したターミナルで `Ctrl+C` です。

## テスト

```console
mvn test
npm install
npm test
```

## API

- `GET /api/tasks`: 一覧取得
- `POST /api/tasks`: `{ "title": "設計する" }` で登録
- `PATCH /api/tasks/{id}`: `{ "completed": true }` で状態更新

## 演習TODO

1. タイトルの最大100文字制約をJavaとJavaScriptの両方へ追加する
	- Java: `TaskService.java` と `TaskServiceTest.java`
	- JavaScript: `taskApi.js` と `taskApi.test.js`
2. 一覧に未完了だけを表示するフィルターを追加する
	- 画面: `index.html` と `app.js`
3. 存在しないIDのAPIテストを追加する
	- Java: `TaskServiceTest.java`
4. 削除APIと確認ダイアログを追加する
	- Java: `TaskRepository.java`、`InMemoryTaskRepository.java`、`TaskService.java`、`TaskController.java`
	- JavaScript: `taskApi.js`、`app.js`

各ファイル内の `TODO` コメントが開始位置です。1課題ずつテストを追加し、失敗を確認してから実装してください。

## 注意

- 実案件のデータ、認証情報、APIキーを入力しないでください。
- `target`、`node_modules`、`.env`はGitへ登録しません。
- 依存バージョンを変更した場合は、JavaとJavaScriptの全テストを実行します。