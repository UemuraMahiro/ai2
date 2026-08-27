# 第9章ハンズオン 演習14: 仕様と実装の差分確認(実施記録)

- 対象feature: `001-equipment-lending-core`
- 実施者: 総括(このエージェント自身、「実装状況の棚卸し」機能として実施)
- 実施日: 2026-08-27
- 突き合わせた資料: [spec.md](../../specs/001-equipment-lending-core/spec.md)、[tasks.md](../../specs/001-equipment-lending-core/tasks.md)(唯一の正として、gitの差分比較ではなく現在のコードベースの状態と突き合わせた)

## 確認した観点

1. `spec.md`の機能要件(FR-001〜FR-021)・ユーザーストーリー(US1〜US6)・エッジケース(8件)が、実コード(`backend/src/api/`、`backend/src/services/`、`backend/src/storage/`、`frontend/src/`)に漏れなく反映されているか
2. `tasks.md`のT001〜T073がすべてチェック済み([X])であることの確認、および実際のエンドポイント実装(`equipment.py`: `POST /api/equipment`・`GET /api/equipment`、`lending.py`: `POST /api/equipment/{id}/lending`・`POST /api/equipment/{id}/return`)がFR項目と対応しているかの確認
3. テストを実際に再実行し、現状のテスト件数・結果を実測

## 実測結果

| 項目 | 結果 |
|---|---|
| backend テスト(`pytest`) | **82件全パス** |
| frontend テスト(`npm test`) | **15件全パス** |
| 合計 | 97件全パス(2026-08-26付`decision-log.md`の記録と一致) |

## 差分の有無

**機能要件・エンドポイントの実装漏れは検出されなかった。** FR-001〜FR-021はすべて対応するサービス層ロジック(`equipment_service.py`/`lending_service.py`/`validation.py`)およびAPIエンドポイントに反映されており、`tasks.md`のT001〜T073はすべて実装済みの状態と一致している。

## 軽微な観察事項(コード変更を要する乖離ではない)

- `tasks.md`のT070「backendテスト77件全パス」・T071「frontendテスト12件全パス」という記述は、その後のタスク追加(T036a・T048a・T055a・T070a等)により実測値(82件・15件)より古い数字のまま残っている。`decision-log.md`側で既に最新値が記録されているため実害は無いが、`tasks.md`本文としては古い記述である。
- 総括の棚卸しルール(既存タスクの書き換え・削除を行わない)に従い、この点は**指摘としてのみ本ファイルに記録し、`tasks.md`自体への修正・追記は行わない**(未実装機能の欠落ではなく、単なる数値記載の陳腐化であり、Convergenceタスクを追加するほどの実装差分ではないと判断したため)。

## 結論

実質的な仕様⇔実装の機能差分は無し。`tasks.md`への新規Convergenceセクション追記は不要と判断する。
