# Implementation Plan: 個人向けタスク管理アプリ

| 項目 | 内容 |
|------|------|
| **Branch** | `002-personal-task-manager` |
| **Date** | 2026-07-08 |
| **Spec** | [spec.md](./spec.md) (v1.5) |
| **Constitution** | v3.0.0 |

**Input**: Feature specification from [spec.md](./spec.md)

## Summary

個人向けタスク管理アプリを、Python (FastAPI) バックエンドと React SPA フロントエンドで構築する。
データは JSON ファイルで永続化し、パスワードはハッシュ化して保存する。
認証はサーバーサイドセッションで管理し、後発ログイン優先を実現する。セッションはブラウザセッション Cookie（persistent=false）で保持しサーバー側24時間でタイムアウトする。
タスクには説明フィールド（任意）を含む。スケジュール管理（予定日/実績日）・進捗遅延表示・優先度ソート・WBS（階層分解・工数集計・Excelエクスポート）・稼働日/祝日/有給設定を含む。
全操作1秒以内・モバイル対応（最小 320px）を満たす。

## Technical Context

| 項目 | 内容 |
|------|------|
| **Language/Version** | バックエンド: Python 3.12 / フロントエンド: TypeScript 5.x |
| **Primary Dependencies** | FastAPI, Uvicorn, Pydantic, Passlib(bcrypt), openpyxl / React 18, Vite |
| **Storage** | JSON ファイル（`data/users.json`, `data/tasks.json`, `data/wbs.json`, `data/calendar_settings.json`）— DB未使用 |
| **Testing** | pytest（バックエンド）, Vitest + React Testing Library（フロントエンド） |
| **Target Platform** | Web ブラウザ（PC・モバイル）、レスポンシブデザイン |
| **Project Type** | Web application（backend + frontend） |
| **Performance Goals** | 全画面操作のレスポンス1秒以内（SC-002） |
| **Constraints** | JSONファイル永続化・パスワード平文保存禁止・後発ログイン優先・国民の祝日は土日と独立設定・セッションはブラウザセッション Cookie+24時間タイムアウト・WBS親項目は工数集計のみ |
| **Scale/Scope** | 個人利用想定・小規模、7ユーザーストーリー・37機能要件（FR-001〜FR-037）（WBS・スケジュール・祝日・セッションタイムアウト・タスク説明・WBS集計含む） |

## Constitution Check

*GATE: Phase 0 research 前に通過必須。Phase 1 design 後に再チェック。*

| # | 原則 | 準拠状況 |
|---|------|---------|
| I | シンプル実装優先 | ✅ JSONファイル・最小依存。SPAは要件（モバイル/リッチUI）達成のため採用。WBS は P3 に分離し MVP から分離（複雑度を P1/P2 に漏らさない）。国民の祝日計算は標準ライブラリ＋シンプルなカスタム関数で実装 |
| II | テスト・品質規律 | ✅ pytest / Vitest を採用。全FRにテスト対応。エラーハンドリングを境界に実装。稼働日計算・祝日判定・Excelエクスポートの各ユニットテストを追加 |
| III | 説明責任 | ✅ 言語・FW・ストレージ・認証・Excel・稼働日計算の各技術選定の採用理由・代替案・メリット・デメリット・リスクを research.md に記録。clarify Q1〜Q5 回答（タスク説明・セッション期限・ブルートフォーススコープ外・WBS集計・320px）は research.md R10 に記録 |
| IV | AI利用規律 | ✅ 技術選定は人間が最終決定（対話で確認済み）。本計画は仕様との整合性を確認済み |
| V | ファイル生成基準 | ✅ 本計画・設計成果物はプレビュー視認性を確保したMarkdownで生成。仕様 v1.5 に対応 |

**判定（Phase 0 前）**: PASS（違反なし）

**再判定（Phase 1 後）**: PASS — data-model・contracts 設計後も違反なし。タスク説明・セッション 24h 期限・WBS親集計・最小320px要件を反映したエンティティ設計においても原則 I（シンプル）との整合を維持。

## Project Structure

### Documentation (this feature)

```text
specs/002-personal-task-manager/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
│   └── openapi.yaml
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 output (/speckit.tasks — NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
backend/
├── src/
│   ├── models/          # Pydantic モデル（User, Task, WbsItem, CalendarSetting）
│   ├── services/        # ビジネスロジック（認証・タスク・WBS・稼働日計算・祝日）
│   ├── storage/         # JSON ファイル読み書き（リポジトリ層）
│   ├── api/             # FastAPI ルーター（auth, tasks, wbs, calendar）
│   └── main.py          # アプリエントリポイント
├── data/                # JSON 永続化（users.json, tasks.json, wbs.json, calendar_settings.json）
└── tests/
    ├── unit/
    ├── integration/
    └── contract/

frontend/
├── src/
│   ├── components/      # UI コンポーネント（TaskList, TaskForm, WbsEditor 等）
│   ├── pages/           # 画面（Login, Signup, Dashboard, WbsPage 等）
│   ├── services/        # API クライアント
│   └── main.tsx
└── tests/
```

**Structure Decision**: Web アプリケーション構成を採用。
バックエンド（FastAPI）とフロントエンド（React SPA）を分離し、REST API で通信する。
ストレージ層を独立させ、JSON ファイルアクセスをリポジトリパターンで抽象化することで、
将来の DB 移行時の影響範囲を局所化する。
