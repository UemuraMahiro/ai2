# Implementation Plan: 個人向けタスク管理アプリ

| 項目 | 内容 |
|------|------|
| **Branch** | `003-personal-task-manager` |
| **Date** | 2026-07-08 |
| **Spec** | [spec.md](./spec.md) (v2.0) |
| **Constitution** | v2.3.0 |

**Input**: Feature specification from [spec.md](./spec.md)

## Summary

個人向けタスク管理アプリを、Python (FastAPI) バックエンドと React SPA フロントエンドで構築する。
データは JSON ファイルで永続化し（[DD-001](../../decision-log.md)）、パスワードはハッシュ化して保存する。
認証はサーバーサイドセッションで管理し、後発ログイン優先を実現する。
v2.0 ではスケジュール管理（予定日/実績日）・進捗遅延表示・優先度ソート・タスクID検索・WBS（階層分解・Excelエクスポート）・稼働日/有給設定を追加。
全操作1秒以内・モバイル対応を満たす。

## Technical Context

| 項目 | 内容 |
|------|------|
| **Language/Version** | バックエンド: Python 3.12 / フロントエンド: TypeScript 5.x |
| **Primary Dependencies** | FastAPI, Uvicorn, Pydantic, Passlib(bcrypt) / React 18, Vite |
| **Storage** | JSON ファイル（`data/users.json`, `data/tasks.json`）— DB未使用（DD-001） |
| **Testing** | pytest（バックエンド）, Vitest + React Testing Library（フロントエンド） |
| **Target Platform** | Web ブラウザ（PC・モバイル）、レスポンシブデザイン |
| **Project Type** | Web application（backend + frontend） |
| **Performance Goals** | 全画面操作のレスポンス1秒以内（SC-002） |
| **Constraints** | JSONファイル永続化、パスワード平文保存禁止、後発ログイン優先 |
| **Scale/Scope** | 個人利用想定・小規模、7ユーザーストーリー・32機能要件（WBS・スケジュール含む） |

## Constitution Check

*GATE: Phase 0 research 前に通過必須。Phase 1 design 後に再チェック。*

| # | 原則 | 準拠状況 |
|---|------|---------|
| I | シンプル実装優先 | ✅ JSONファイル・最小依存。SPAは要件（モバイル/リッチUI）達成のため採用しDD記録。WBS も P3 に分離し MVP から分離（複雑度を P1/P2 に漏らさない） |
| II | テスト・品質規律 | ✅ pytest / Vitest を採用。全FRにテスト対応。エラーハンドリングを境界に実装。WBS稼働日計算・ Excel 出力に対応するユニットテストを追加 |
| III | 説明責任 | ✅ 全技術選定を decision-log.md（DD-004～）に採用/不採用/メリット/デメリット/リスクで記録。WBS xlsx エクスポートライブラリ選定は R7 に記録 |
| IV | 意思決定の記録 | ✅ 言語・FW・ストレージ・認証方式を DD-004～DD-008 に記録。WBS 稼働日記録は DD-008 記載済み |
| V | AI利用規律 | ✅ 技術選定は人間が最終決定（対話で確認済み）。本計画は仕様との整合性を確認済み |
| VI | ファイル生成基準 | ✅ 本計画・設計成果物はプレビュー視認性を確保したMarkdownで生成。仕様 v2.0 に対応 |

**判定（Phase 0 前）**: PASS（違反なし）

**再判定（Phase 1 後）**: PASS — data-model・contracts 設計後も違反なし。WBS ・スケジュール要件を反映したエンティティ設計・API採用においても原則 I（シンプル）との整合を維持。

## Project Structure

### Documentation (this feature)

```text
specs/003-personal-task-manager/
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
│   ├── models/          # Pydantic モデル（User, Task, WbsItem, CalendarSetting, Session）
│   ├── services/        # ビジネスロジック（認証・タスク・WBS・稼働日計算）
│   ├── storage/         # JSONファイル読み書き（リポジトリ層）
│   ├── api/             # FastAPI ルーター（auth, tasks, wbs, calendar）
│   └── main.py          # アプリエントリポイント
├── data/                # JSON永続化（users.json, tasks.json, wbs.json, calendar_settings.json）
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
ストレージ層を独立させ、JSONファイルアクセスをリポジトリパターンで抽象化することで、
将来のDB移行時の影響範囲を局所化する（DD-001 のリスク緩和）。

## Complexity Tracking

> Constitution Check で違反なし。ただし以下は原則 I（シンプル優先）に対する
> 意図的な選択のため記録する。

| 選択 | 必要理由 | 却下したより単純な代替 |
|------|---------|---------------------|
| React SPA | モバイル対応・リッチUI（検索/フィルタ/ソートの即時反映）の要件達成 | サーバーサイドレンダリング（画面遷移が多くUXが劣るため、ユーザー選択により却下） |
| リポジトリ層の抽象化 | DD-001（JSON採用）の「大規模非対応」リスクを将来のDB移行で緩和 | 直接ファイルアクセス（サービス層とストレージが密結合し保守性が下がるため） |
| openpyxl （xlsx出力） | FR-027（WBSの xlsx エクスポート）を満たす最小のパッケージ（R7参照） | xlsxwriter（読み込み不可・貅ページなし、書き込み専用）・ pandas（過剰大 WBS 表示用途なし） |

