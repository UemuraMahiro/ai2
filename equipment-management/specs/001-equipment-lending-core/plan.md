# 技術計画書: 備品の登録・一覧表示・貸出・返却と入力チェック・エラー表示(コア機能一式)

**ブランチ**: `001-equipment-lending-core` | **日付**: 2026-08-20 | **仕様書**: [spec.md](./spec.md)

**入力**: `/specs/001-equipment-lending-core/spec.md` の機能仕様書

**補足**: 本テンプレートは`/speckit.plan`コマンドにより記入される。実行手順は`.specify/templates/plan-template.md`を参照

## 概要

備品(管理番号・備品名・購入日・金額・カテゴリ)の登録、一覧表示、貸出、返却の4操作を中核とし、各操作の入力チェック(必須項目・形式・重複・業務ルール)とエラー表示(データ不整合を起こさない)を一体で提供する機能。技術的には、フロントエンド(React + TypeScript + Vite)とバックエンド(Python + FastAPI)を分離した構成とし、データベースは使用せずJSONファイル(ファイルベース)でデータを永続化する。同一ワークスペース内の参考実装 `task/backend`・`task/frontend` のディレクトリ構成・JSONストア方式を踏襲しつつ、備品管理ドメイン(備品・貸与記録・カテゴリマスタ・社員マスタ)に合わせて再設計する。

## 技術的コンテキスト

**言語/バージョン**: バックエンド: Python 3.11+ / フロントエンド: TypeScript 5.x (Node.js 18+)

**主要な依存関係**: バックエンド: FastAPI, Pydantic v2, uvicorn / フロントエンド: React 18, Vite 5, React Router

**ストレージ**: JSONファイル(ファイルベース、DB不使用)。`backend/data/equipment.json`(備品)、`backend/data/lending_records.json`(貸与記録)、`backend/data/categories.json`(カテゴリマスタ、参照専用)、`backend/data/employees.json`(社員マスタ、参照専用)

**テスト**: バックエンド: pytest(contract/integration/unit) / フロントエンド: Vitest + React Testing Library

**対象プラットフォーム**: 社内LAN向けWebアプリケーション(ブラウザ + バックエンドAPIサーバー)。開発時はVite dev server(フロントエンド)とuvicorn(バックエンド)をそれぞれ起動し、CORS経由で通信する

**プロジェクト種別**: web(フロントエンド + バックエンド分離構成)

**性能目標**: 備品登録件数1,000件程度でも一覧表示が3秒以内に完了すること(SC-004, NFR-1)。貸出・返却操作完了後、一覧への反映が即時であること(SC-001〜SC-003)

**制約**:
- データベースを使わずJSONファイルでデータを管理するため、同時書き込み時のファイル破損・競合を防ぐ排他制御(ファイルロック+一時ファイル→アトミックリネーム)が必須
- ログイン認証・ユーザー/ロール管理(FR-10, FR-11)は本機能のスコープ外(spec.md 前提条件)。そのため、FR-004(管理者・部門長のみ一覧閲覧可)を満たすための最小限のロール判定手段(暫定スタブ、後続の機能で正式な認証に置換予定)が必要
- エラー発生時は登録前・処理前のデータ・在庫状態を変更しない(FR-017)ため、業務ルール検証はJSONファイルへの書き込み前に完了させる必要がある
- 二重貸出防止(FR-007, SC-002)は、`equipment.json`側の状態確認(`status=貸与中`でないか)のみに頼らず、`lending_records.json`側で「対象備品IDに対する未返却(返却日未設定)の貸与記録が既に存在しないか」を確認する二重ガードとして実装する。これにより、以前の操作で片方のファイルだけ書き込みが成功し2ファイル間に不整合が残っていたとしても、次回の貸出試行は必ずどちらか一方のガードで検知され、二重貸出には至らない
- 貸出・返却処理の書き込み順序自体は `equipment.json`(備品状態)→`lending_records.json`(貸与記録)の順を維持するが、これは2ファイル間の整合性を順序だけで担保するための設計ではなく、上記の二重ガードを主たる整合性担保手段としたうえでの実装上の慣例である。書き込み失敗時はFR-017のとおり登録前・処理前の状態保持を原則とし、EqStore書き込み成功後にLendStore書き込みが失敗するような稀なシステム障害が万一発生した場合は、一過性のシステムエラーとして扱う(利用者には一般的なエラーメッセージのみを表示する)。この場合に生じうるデータ不整合の検知・復旧は、原則VI(意思決定記録)に基づきdecision-log.mdに記録したうえで、通常の故障改修フローに委ねる(「手動確認が必要」という設計上の期待値としては扱わない)

**規模/範囲**: 備品1,000件程度、社員(貸与先)200名程度、利用者は管理者(総務部門担当)・部門長の少数(合計数名〜十数名)

## 憲章チェック

*ゲート: フェーズ0の調査開始前に通過必須。フェーズ1設計完了後に再チェックする。*

`.specify/memory/constitution.md`(Version 1.0.0、2026-08-20制定)の原則と照合した結果、本機能は以下のとおり整合しており、違反なし(Complexity Trackingへの記載不要)。

- **I. 関心分離の徹底**: フロントエンド(表示・入力)/バックエンドAPI(業務ルール・入力チェック)/JSONストア(永続化)の3層に責務を分離しており準拠
- **II. テスト容易性・TDD**: 各受入シナリオ・エッジケースがcontract/integration/unitテストとして検証可能な形になっており、tasks.mdでも各ユーザーストーリーにテストタスクを先行配置しており準拠
- **III. シンプルさ優先(YAGNI)**: DB・本格的な認証基盤など本機能の前提条件で明示的にスコープ外とした要素を先取りして実装せず、ロール判定は暫定スタブ(将来置換前提)にとどめており準拠
- **IV. データ整合性優先・エラー時非破壊**: JSONファイルの排他制御(ファイルロック+一時ファイル→アトミックリネーム)、および入力チェック全件検証後にのみ書き込みを行う設計により、入力チェック・業務ルール違反などデータ書き込み前に検知されるエラーについてはFR-017に完全準拠する。加えて二重貸出防止(FR-007, SC-002)・二重返却防止(FR-010, SC-003)はEqStore状態確認とLendStore未返却記録確認の二重ガードとし、書き込み順序のみに依存しない設計とした。ただし、EqStore書き込み成功後にLendStore書き込みが失敗するという稀なシステム障害が発生した場合に限り、在庫状態が変更された状態でエラー応答を返すケースが例外的に残り、原則IV本文の「一切変更しない」を字義通りには満たさない。この残存ケースについては、二重ガードによる二重貸出・二重返却という実害防止をもって原則IVの実質的な担保とする、というユーザー承認済みの設計判断(A案)を採用しており、正当化の詳細はComplexity Trackingおよびdecision-log.md(2026-08-20)に記録する
- **V. 観測可能性・エラーの追跡可能性**: エラー発生時に具体的なエラーメッセージ+HTTPステータスコードを返し、複数エラーを同時表示する設計(FR-016,018)により準拠
- **VI. 意思決定の記録とドキュメント整合性**: 本機能に関連する技術選定・設計判断はdocs/decision-log.mdへの記録を前提としており準拠
- **VII. セキュリティ最小権限・機密情報の非露出**: ロール判定スタブによる閲覧・操作制限(FR-004)、secrets非コミット方針を踏襲しており準拠

現時点で違反・要正当化事項はない。

## プロジェクト構成

### ドキュメント(本機能)

```text
specs/001-equipment-lending-core/
├── plan.md              # 本ファイル(/speckit.planコマンドの出力)
├── research.md          # フェーズ0の出力(/speckit.planコマンド)
├── data-model.md        # フェーズ1の出力(/speckit.planコマンド)
├── quickstart.md        # フェーズ1の出力(/speckit.planコマンド)
├── contracts/           # フェーズ1の出力(/speckit.planコマンド)
│   └── equipment-lending-api.md
└── tasks.md             # フェーズ2の出力(/speckit.tasksコマンド - /speckit.planでは作成されない)
```

### ソースコード(リポジトリルート)

```text
equipment-management/
├── backend/
│   ├── requirements.txt
│   ├── pytest.ini
│   ├── data/                          # JSONファイルによるデータストア(DB不使用)
│   │   ├── equipment.json             # 備品
│   │   ├── lending_records.json       # 貸与記録
│   │   ├── categories.json            # カテゴリマスタ(参照専用、本機能対象外)
│   │   └── employees.json             # 社員マスタ(参照専用、本機能対象外)
│   ├── src/
│   │   ├── main.py                    # FastAPIエントリポイント + CORS設定
│   │   ├── api/
│   │   │   ├── equipment.py           # 備品登録・一覧表示エンドポイント(FR-001〜004,011〜013,019,020)
│   │   │   ├── lending.py             # 貸出・返却エンドポイント(FR-005〜010,014,021)
│   │   │   ├── dependencies.py        # ロール判定スタブ(FR-004用の暫定認可)
│   │   │   └── error_handlers.py      # 入力チェック/業務エラーの共通レスポンス整形(FR-016〜018)
│   │   ├── models/
│   │   │   ├── equipment.py           # 備品モデル・状態列挙
│   │   │   ├── lending_record.py      # 貸与記録モデル
│   │   │   ├── category.py            # カテゴリマスタ参照モデル
│   │   │   └── employee.py            # 社員マスタ参照モデル
│   │   ├── services/
│   │   │   ├── equipment_service.py   # 登録・一覧の業務ロジック+入力チェック
│   │   │   ├── lending_service.py     # 貸出・返却の業務ロジック+入力チェック
│   │   │   └── validation.py          # 共通バリデーション関数群(必須/文字数/日付/金額)
│   │   └── storage/
│   │       ├── json_store.py          # 汎用JSON読み書き(ファイルロック+アトミック書き込み)
│   │       ├── equipment_repository.py
│   │       ├── lending_repository.py
│   │       ├── category_repository.py
│   │       └── employee_repository.py
│   └── tests/
│       ├── contract/                  # 各APIエンドポイントの入出力契約テスト
│       ├── integration/               # User Story単位のE2Eシナリオテスト
│       └── unit/                      # validation/service層の単体テスト
│
└── frontend/
    ├── package.json
    ├── vite.config.ts
    ├── tsconfig.json
    ├── index.html
    ├── src/
    │   ├── main.tsx
    │   ├── App.tsx
    │   ├── pages/
    │   │   ├── EquipmentListPage.tsx      # 備品一覧(ユーザーストーリー6, FR-003,004)
    │   │   ├── EquipmentRegisterPage.tsx  # 備品登録(ユーザーストーリー1)
    │   │   ├── LendingPage.tsx            # 貸出(ユーザーストーリー2)
    │   │   └── ReturnPage.tsx             # 返却(ユーザーストーリー5)
    │   ├── components/
    │   │   ├── EquipmentTable.tsx
    │   │   ├── EquipmentForm.tsx
    │   │   ├── LendingForm.tsx
    │   │   ├── ReturnForm.tsx
    │   │   └── ErrorMessageList.tsx       # 複数エラーの一覧表示(FR-016,018)
    │   └── services/
    │       ├── apiClient.ts               # fetchラッパー(エラーレスポンス正規化)
    │       ├── equipmentService.ts
    │       └── lendingService.ts
    └── tests/
        ├── EquipmentListPage.test.tsx
        ├── EquipmentRegisterPage.test.tsx
        ├── LendingPage.test.tsx
        └── ReturnPage.test.tsx
```

**構成方針の決定**: `task/`プロジェクト(backend: FastAPI, frontend: React+Vite+TS)の構成パターンを参考に、`equipment-management/backend`・`equipment-management/frontend`として同様の層構造(api/models/services/storage、pages/components/services)を採用する。ただし全ファイルは備品管理ドメイン(備品・貸与記録・カテゴリマスタ・社員マスタ)向けに新規設計し、既存コードのコピーは行わない。データベースは使用せず、`backend/data/*.json` + `json_store.py`によるファイルベースのJSONストア方式(ファイルロック+一時ファイル→`os.replace`によるアトミック書き込み)を採用する。

## 主要フロー(シーケンス図)

以下、フロントエンド⇔バックエンドAPI⇔JSONストア間のやり取りを、正常系と入力チェック/業務エラー分岐の両方を含めて図示する。

### 備品登録(ユーザーストーリー1 / FR-001,002,011〜013,019,020)

```mermaid
sequenceDiagram
    actor 管理者
    participant FE as フロントエンド
    participant API as バックエンドAPI
    participant Store as JSONストア(equipment.json)

    管理者->>FE: 備品名・管理番号・購入日・金額・カテゴリを入力し登録実行
    FE->>API: POST /api/equipment
    API->>API: ロール判定(X-User-Roleヘッダ、FR-004a: adminのみ許可)
    alt ロールがadminではない(dept_manager等)
        API-->>FE: 403 Forbidden
        FE-->>管理者: 権限が無い旨のエラー表示、登録は行われない
    else ロールがadmin
    API->>API: 入力チェック(必須項目/備品名50文字以内/金額>0/購入日の日付形式)
    alt 入力チェックNG(FR-011,012,019,020)
        API-->>FE: 400 Bad Request + エラー一覧
        FE-->>管理者: 検出された全エラーを一覧表示(FR-016,018)、入力内容は保持
    else 入力チェックOK
        API->>Store: 管理番号の重複有無を確認(read)
        alt 管理番号が重複(FR-013)
            Store-->>API: 既存の備品データあり
            API-->>FE: 400 Bad Request「この管理番号は既に使用されています」
            FE-->>管理者: エラーメッセージ表示、登録前の状態を保持(FR-017)
        else 重複なし
            API->>API: 状態を「貸与可能」に自動設定(FR-002、手動入力不可)
            API->>Store: 備品データを書き込み(write: 一時ファイル→アトミックリネーム)
            Store-->>API: 書き込み完了
            API-->>FE: 201 Created + 備品ID
            FE-->>管理者: 登録完了メッセージ+備品IDを表示、一覧に「貸与可能」で反映(SC-001)
        end
    end
    end
```

### 貸出(ユーザーストーリー2 / FR-005〜007,014)

```mermaid
sequenceDiagram
    actor 管理者
    participant FE as フロントエンド
    participant API as バックエンドAPI
    participant EqStore as JSONストア(equipment.json)
    participant LendStore as JSONストア(lending_records.json)

    管理者->>FE: 備品ID・貸与先(社員番号)・貸与日・返却予定日を入力し貸出実行
    FE->>API: POST /api/equipment/{equipmentId}/lending
    API->>API: ロール判定(X-User-Roleヘッダ、FR-004a: adminのみ許可)
    alt ロールがadminではない(dept_manager等)
        API-->>FE: 403 Forbidden
        FE-->>管理者: 権限が無い旨のエラー表示、在庫状態は変更なし
    else ロールがadmin
    API->>API: 入力チェック(必須項目/返却予定日が貸与日以降か)
    alt 入力チェックNG(FR-011,014)
        API-->>FE: 400 Bad Request + エラー一覧
        FE-->>管理者: 検出された全エラーを一覧表示(FR-016,018)、在庫状態は変更なし
    else 入力チェックOK
        API->>EqStore: 対象備品の存在・現在の状態を確認(read)
        alt 備品が存在しない
            EqStore-->>API: 該当データなし
            API-->>FE: 404 Not Found
            FE-->>管理者: エラーメッセージ表示、既存データは変更なし
        else 既に「貸与中」(FR-007)
            EqStore-->>API: status=貸与中
            API-->>FE: 409 Conflict「貸与中である旨のエラー」
            FE-->>管理者: エラーメッセージ表示、在庫状態は変更なし(FR-017)
        else 「貸与可能」
            EqStore-->>API: status=貸与可能
            API->>LendStore: 対象備品IDに対する未返却(返却日未設定)の貸与記録の有無を確認(read、二重貸出防止の追加ガード)
            alt 未返却の貸与記録が存在する(EqStore/LendStore間の不整合を検知)
                LendStore-->>API: 未返却記録あり
                API-->>FE: 409 Conflict「貸与中である旨のエラー」
                FE-->>管理者: エラーメッセージ表示、在庫状態は変更なし(FR-017)。二重貸出はこのガードにより発生しない
            else 未返却の貸与記録なし
                LendStore-->>API: 該当記録なし
                API->>EqStore: 備品状態を「貸与中」に更新書き込み(write, FR-006)
                alt EqStore書き込み失敗
                    EqStore-->>API: 書き込み失敗
                    API-->>FE: 500 Internal Server Error
                    FE-->>管理者: エラー発生メッセージ表示、状態は「貸与中」に更新されない(FR-016シナリオ2)。LendStoreへの書き込みは行わない(FR-017: 処理前状態を保持)
                else EqStore書き込み成功
                    EqStore-->>API: 書き込み完了
                    API->>LendStore: 貸与記録を書き込み(write)
                    alt LendStore書き込み失敗(EqStoreは既に更新済み)
                        LendStore-->>API: 書き込み失敗
                        API-->>FE: 500 Internal Server Error(システムエラー)
                        FE-->>管理者: エラー発生メッセージ表示(FR-016)。万一この状態で備品状態のみ更新済みの不整合が残った場合も、次回同一備品への貸出試行はEqStore状態確認(FR-007)により拒否されるため二重貸出には至らない。本シナリオは一過性のシステム障害として扱い、整合性の検知・復旧は原則VI(意思決定記録)に基づき記録のうえ通常の故障改修フローに委ねる
                    else LendStore書き込み成功
                        LendStore-->>API: 書き込み完了
                        API-->>FE: 200 OK
                        FE-->>管理者: 貸出完了、一覧が即座に「貸与中」に反映(SC-002)
                    end
                end
            end
        end
    end
    end
```

### 返却(ユーザーストーリー5 / FR-008〜010,021)

```mermaid
sequenceDiagram
    actor 管理者
    participant FE as フロントエンド
    participant API as バックエンドAPI
    participant EqStore as JSONストア(equipment.json)
    participant LendStore as JSONストア(lending_records.json)

    管理者->>FE: 備品ID・返却日を入力し返却実行
    FE->>API: POST /api/equipment/{equipmentId}/return
    API->>API: ロール判定(X-User-Roleヘッダ、FR-004a: adminのみ許可)
    alt ロールがadminではない(dept_manager等)
        API-->>FE: 403 Forbidden
        FE-->>管理者: 権限が無い旨のエラー表示、在庫状態は変更なし
    else ロールがadmin
    API->>API: 入力チェック(必須項目/返却日が貸与日以降か)
    alt 入力チェックNG(FR-011,021)
        API-->>FE: 400 Bad Request + エラー一覧
        FE-->>管理者: 検出された全エラーを一覧表示(FR-016,018)、在庫状態は変更なし
    else 入力チェックOK
        API->>EqStore: 対象備品の存在・現在の状態を確認(read)
        alt 備品が存在しない
            EqStore-->>API: 該当データなし
            API-->>FE: 404 Not Found
            FE-->>管理者: エラーメッセージ表示、既存データは変更なし
        else 「貸与中」ではない(FR-010)
            EqStore-->>API: status≠貸与中
            API-->>FE: 409 Conflict「返却対象ではない旨のエラー」
            FE-->>管理者: エラーメッセージ表示、在庫状態は変更なし(FR-017)
        else 「貸与中」
            EqStore-->>API: status=貸与中
            API->>LendStore: 対象備品IDに対する未返却(返却日未設定)の貸与記録を検索(read、二重貸出防止の追加ガードと対称の整合性確認)
            alt 未返却の貸与記録が見つからない(EqStore/LendStore間の不整合を検知)
                LendStore-->>API: 該当記録なし
                API-->>FE: 409 Conflict「返却対象ではない旨のエラー」
                FE-->>管理者: エラーメッセージ表示、在庫状態は変更なし(FR-017)
            else 未返却の貸与記録あり
                LendStore-->>API: 対象の貸与記録
                API->>EqStore: 備品状態を「貸与可能」に更新書き込み(write, FR-009)
                alt EqStore書き込み失敗
                    EqStore-->>API: 書き込み失敗
                    API-->>FE: 500 Internal Server Error
                    FE-->>管理者: エラー発生メッセージ表示、状態は「貸与可能」に更新されない(FR-016シナリオ3)。LendStoreへの書き込みは行わない(FR-017: 処理前状態を保持)
                else EqStore書き込み成功
                    EqStore-->>API: 書き込み完了
                    API->>LendStore: 対象の貸与記録に返却日を記録(write)
                    alt LendStore書き込み失敗(EqStoreは既に更新済み)
                        LendStore-->>API: 書き込み失敗
                        API-->>FE: 500 Internal Server Error(システムエラー)
                        FE-->>管理者: エラー発生メッセージ表示(FR-016)。万一この状態で備品状態のみ更新済みの不整合が残った場合も、当該備品への再貸出試行はLendStore側の未返却記録確認(二重ガード)により安全側でブロックされるため、意図しない二重貸出には至らない。本シナリオは一過性のシステム障害として扱い、整合性の検知・復旧は原則VI(意思決定記録)に基づき記録のうえ通常の故障改修フローに委ねる
                    else LendStore書き込み成功
                        LendStore-->>API: 書き込み完了
                        API-->>FE: 200 OK
                        FE-->>管理者: 返却完了、一覧が即座に「貸与可能」に反映(SC-003)
                    end
                end
            end
        end
    end
    end
```

## 複雑さの追跡

> **憲章チェックに違反があり、正当化が必要な場合のみ記入**

以下の1件を除き、憲章チェックに違反はない。

| 違反事項 | 必要な理由 | より単純な代替案を却下した理由 |
|-----------|------------|-------------------------------------|
| 原則IV(データ整合性優先・エラー時非破壊)の「エラー発生時は登録前・処理前のデータ・在庫状態を一切変更しない」を、EqStore書き込み成功後にLendStore書き込みが失敗する稀なシステム障害時に限り字義通りには満たさない | JSONファイル+二重ガード方式(DBのトランザクション機構を使わない設計、原則III・技術スタック制約)では、貸出・返却のように2ファイルへの書き込みを伴う操作において、1つ目の書き込み成功後に2つ目が失敗するケースを完全に排除することはできない。二重ガード(FR-007, FR-010)により二重貸出・二重返却という業務上の実害は防止されるため(SC-002, SC-003維持)、この実害防止をもって原則IVの実質的な担保とする設計判断(A案)をユーザー承認のうえ採用した(decision-log.md 2026-08-20参照) | 疑似トランザクション(書き込み前のバックアップ取得・失敗時の補償ロールバック処理)の実装は、社内LAN向け・利用者十数名規模の本機能に対してオーバーエンジニアリングであり、原則III(シンプルさ優先・YAGNI)と衝突するため不採用とした |
