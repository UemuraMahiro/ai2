# テストエビデンス (2026-07-29)

実行環境: `c:\Users\80970458\ai\task\`（backend / frontend 移設後のパス）

## Red/Green 分類サマリー

全テスト **122件中 122件が Green（成功）、Red（失敗）は 0件** でした。

| レイヤー | 実行数 | Green (成功) | Red (失敗) | 成功率 |
|---|---|---|---|---|
| バックエンド pytest | 100 | 100 | 0 | 100% |
| フロントエンド vitest | 22 | 22 | 0 | 100% |
| フロントエンド tsc (型チェック) | - | エラー0件 | - | 100% |
| **合計** | **122** | **122** | **0** | **100%** |

## バックエンド：機能カテゴリ別テスト内容

| カテゴリ | テストファイル | 件数 | 検証内容 | 判定 |
|---|---|---|---|---|
| 認証 (contract) | test_auth_login.py | 3 | ログイン成功200／パスワード誤り401／存在しないユーザー401 | 🟢Green |
| 認証 (contract) | test_auth_logout.py | 3 | ログアウト成功204／セッション無し401／ログアウト後アクセス401 | 🟢Green |
| 認証 (contract) | test_auth_password.py | 3 | パスワード更新成功204／現パスワード誤り401／新パスワード短すぎ422 | 🟢Green |
| 認証 (contract) | test_auth_signup.py | 4 | サインアップ成功201／ユーザー名重複409／不正ユーザー名422／短いパスワード422 | 🟢Green |
| 認証 (integration) | test_auth_flow.py | 1 | 再ログインで前セッションが無効化されるE2Eフロー | 🟢Green |
| 認証 (integration) | test_password_update.py | 2 | パスワード更新フロー／更新で全セッション無効化 | 🟢Green |
| 認証 (unit) | test_auth_service.py | 4 | パスワードハッシュ化（平文を返さない）／検証成功／検証失敗／ハッシュはソルト付きで毎回異なる | 🟢Green |
| 認証 (unit) | test_session_service.py | 5 | 24時間以内有効／24時間後失効／再ログインで前セッション失効／ログアウトで失効／全セッション無効化 | 🟢Green |
| タスク管理 (contract) | test_tasks_collection.py | 5 | タスク作成201とID一意性／空タイトル拒否422／未認証401／自分のタスクのみ一覧表示 | 🟢Green |
| タスク管理 (contract) | test_tasks_completion.py | 4 | 完了操作で実績完了日を自動設定／既存の実績日は上書きしない／未完了へ戻す／存在しないタスク500 | 🟢Green |
| タスク管理 (contract) | test_tasks_item.py | 6 | 取得成功／存在しないタスク500／他人のタスク403／更新成功／日付範囲不正422／削除成功 | 🟢Green |
| タスク管理 (integration) | test_task_crud.py | 6 | CRUD一連の流れ／所有者分離／実績日入力で完了扱い／チェックボックス完了で実績日上書きしない／進捗表示フィールドを含む／未完了はnull | 🟢Green |
| タスク管理 (integration) | test_task_search_filter.py | 6 | 優先度ソート／タイトル検索／ID検索／優先度フィルタ／完了状態フィルタ／検索とフィルタの組合せ | 🟢Green |
| タスク管理 (unit) | test_task_validation.py | 7 | タイトル空白／空文字拒否／説明1000文字超拒否／説明null許可／デフォルト優先度medium／開始>終了日拒否／開始=終了日許可 | 🟢Green |
| タスク管理 (unit) | test_progress_display.py | 5 | 遅延／オンタイム／前倒し／未完了はnull／完了予定日未設定はnull | 🟢Green |
| WBS/工数 (contract) | test_wbs_collection.py | 3 | 親タスク指定で工数自動計算／存在しない親500／階層構造での一覧取得 | 🟢Green |
| WBS/工数 (contract) | test_wbs_item.py | 4 | 親ID更新成功／存在しない親500／削除成功／再帰削除で子タスクも削除 | 🟢Green |
| WBS/工数 (unit) | test_wbs_aggregation.py | 5 | 開始・完了日から工数自動計算／日付欠如でnull／存在しない親IDでエラー／他ユーザーの親IDでエラー／親→子の表示順序 | 🟢Green |
| WBS/工数 (unit) | test_wbs_deadline_color.py | 5 | 期限超過は赤／当日締切は黄／翌日締切は黄／余裕ありは通常色／期限未設定は通常色 | 🟢Green |
| Excelエクスポート (contract) | test_wbs_export.py | 2 | xlsxエクスポート成功／タスク0件でもxlsx生成できる | 🟢Green |
| Excelエクスポート (integration) | test_wbs_export.py | 1 | 階層構造の見出し・インデント・書式（色分け等）がエクスポート内容に反映される | 🟢Green |
| 稼働日/カレンダー設定 (contract) | test_calendar_settings.py | 2 | デフォルト設定取得／設定更新（土日・祝日・有給） | 🟢Green |
| 稼働日/カレンダー設定 (integration) | test_calendar_settings_flow.py | 1 | 稼働日設定変更がタスクの工数自動計算に反映される | 🟢Green |
| 稼働日/カレンダー設定 (unit) | test_calendar_calculation.py | 7 | 週末デフォルト除外／週末を稼働日に含める／祝日除外／祝日を稼働日に含める／有給日を除外／週末と祝日の独立組合せ／全日非稼働で警告 | 🟢Green |
| パフォーマンス (integration) | test_performance.py | 2 | タスク一覧取得が1秒以内に応答／タスク作成が1秒以内に応答 | 🟢Green |
| 基盤 (unit) | test_json_store.py | 4 | 書込→読込の往復一致／ファイル未存在時は空dict／書込がアトミック（部分ファイルを残さない）／並行書込でも破損しない | 🟢Green |

**バックエンド小計: 100件 / 全て Green**

## フロントエンド：画面別テスト内容

| テストファイル | 件数 | 検証内容 | 判定 |
|---|---|---|---|
| LoginPage.test.tsx | 2 | ログイン成功でエラー非表示／誤ったパスワードで401エラーメッセージ表示 | 🟢Green |
| SignupPage.test.tsx | 3 | サインアップAPI呼び出し／ユーザー名重複409エラー表示／空ユーザー名でHTML5必須検証が働く | 🟢Green |
| PasswordUpdatePage.test.tsx | 2 | 現パスワード誤りでエラー表示／更新成功でログインページへ遷移 | 🟢Green |
| ProtectedRoute.test.tsx | 1 | 未認証状態ではログインページへリダイレクト | 🟢Green |
| TaskForm.test.tsx | 4 | 空文字タスク名を拒否／開始予定日が完了予定日より後の場合エラー表示 ほか | 🟢Green |
| TaskFilterBar.test.tsx | 3 | キーワード入力でonChangeが呼ばれる ほか | 🟢Green |
| TaskCompletionCheckbox.test.tsx | 2 | チェックすると完了表示に変化しonToggleが呼ばれる ほか | 🟢Green |
| CalendarSettingsPage.test.tsx | 1 | 設定の読み込み・トグル操作・保存ができる | 🟢Green |
| ProgressDisplay.test.tsx | 4 | 進捗表示（遅延/オンタイム/前倒し/非表示）の描画 | 🟢Green |

**フロントエンド小計: 22件 / 全て Green**

TypeScript型チェック（`tsc -b --force`）もエラー0件（Green）で完了しています。

## バックエンド (pytest)

実行コマンド: `.venv\Scripts\python -m pytest tests -v`（`backend/` ディレクトリで実行）

```
============================= test session starts =============================
platform win32 -- Python 3.13.14, pytest-8.3.3, pluggy-1.6.0 -- C:\Users\80970458\ai\task\backend\.venv\Scripts\python.exe
cachedir: .pytest_cache
rootdir: C:\Users\80970458\ai\task\backend
configfile: pytest.ini
plugins: anyio-4.14.1, cov-5.0.0
collecting ... collected 100 items

tests/contract/test_auth_login.py::test_login_success_returns_200 PASSED [  1%]
tests/contract/test_auth_login.py::test_login_wrong_password_returns_401 PASSED [  2%]
tests/contract/test_auth_login.py::test_login_unknown_username_returns_401 PASSED [  3%]
tests/contract/test_auth_logout.py::test_logout_success_returns_204 PASSED [  4%]
tests/contract/test_auth_logout.py::test_logout_without_session_returns_401 PASSED [  5%]
tests/contract/test_auth_logout.py::test_logout_then_access_protected_endpoint_returns_401 PASSED [  6%]
tests/contract/test_auth_password.py::test_update_password_success_returns_204 PASSED [  7%]
tests/contract/test_auth_password.py::test_update_password_wrong_current_returns_401 PASSED [  8%]
tests/contract/test_auth_password.py::test_update_password_too_short_new_password_returns_422 PASSED [  9%]
tests/contract/test_auth_signup.py::test_signup_success_returns_201_and_user PASSED [ 10%]
tests/contract/test_auth_signup.py::test_signup_duplicate_username_returns_409 PASSED [ 11%]
tests/contract/test_auth_signup.py::test_signup_invalid_username_returns_422 PASSED [ 12%]
tests/contract/test_auth_signup.py::test_signup_short_password_returns_422 PASSED [ 13%]
tests/contract/test_calendar_settings.py::test_get_default_calendar_settings PASSED [ 14%]
tests/contract/test_calendar_settings.py::test_update_calendar_settings PASSED [ 15%]
tests/contract/test_tasks_collection.py::test_create_task_returns_201_with_unique_id PASSED [ 16%]
tests/contract/test_tasks_collection.py::test_create_task_blank_title_returns_422 PASSED [ 17%]
tests/contract/test_tasks_collection.py::test_create_task_unauthenticated_returns_401 PASSED [ 18%]
tests/contract/test_tasks_collection.py::test_list_tasks_returns_only_own_tasks PASSED [ 19%]
tests/contract/test_tasks_collection.py::test_created_tasks_have_unique_ids PASSED [ 20%]
tests/contract/test_tasks_completion.py::test_complete_task_sets_end_date_actual_to_today PASSED [ 21%]
tests/contract/test_tasks_completion.py::test_complete_task_does_not_overwrite_existing_end_date_actual PASSED [ 22%]
tests/contract/test_tasks_completion.py::test_uncomplete_task PASSED     [ 23%]
tests/contract/test_tasks_completion.py::test_completion_nonexistent_task_returns_500 PASSED [ 24%]
tests/contract/test_tasks_item.py::test_get_task_success PASSED          [ 25%]
tests/contract/test_tasks_item.py::test_get_nonexistent_task_returns_500_internal_error PASSED [ 26%]
tests/contract/test_tasks_item.py::test_get_other_users_task_returns_403 PASSED [ 27%]
tests/contract/test_tasks_item.py::test_put_task_success PASSED          [ 28%]
tests/contract/test_tasks_item.py::test_put_task_invalid_date_range_returns_422 PASSED [ 29%]
tests/contract/test_tasks_item.py::test_delete_task_success PASSED       [ 30%]
tests/contract/test_wbs_collection.py::test_create_task_with_parent_computes_man_days PASSED [ 31%]
tests/contract/test_wbs_collection.py::test_create_task_nonexistent_parent_returns_500 PASSED [ 32%]
tests/contract/test_wbs_collection.py::test_list_wbs_returns_hierarchical_tasks PASSED [ 33%]
tests/contract/test_wbs_export.py::test_export_wbs_returns_xlsx PASSED   [ 34%]
tests/contract/test_wbs_export.py::test_export_wbs_empty_returns_xlsx PASSED [ 35%]
tests/contract/test_wbs_item.py::test_update_task_parent_id_success PASSED [ 36%]
tests/contract/test_wbs_item.py::test_update_task_nonexistent_parent_returns_500 PASSED [ 37%]
tests/contract/test_wbs_item.py::test_delete_task_success PASSED         [ 38%]
tests/contract/test_wbs_item.py::test_delete_task_recursive_removes_children PASSED [ 39%]
tests/integration/test_auth_flow.py::test_later_login_invalidates_previous_session_end_to_end PASSED [ 40%]
tests/integration/test_calendar_settings_flow.py::test_calendar_setting_change_affects_task_man_days PASSED [ 41%]
tests/integration/test_password_update.py::test_password_update_flow PASSED [ 42%]
tests/integration/test_password_update.py::test_password_update_invalidates_all_sessions PASSED [ 43%]
tests/integration/test_performance.py::test_task_list_endpoint_responds_within_one_second PASSED [ 44%]
tests/integration/test_performance.py::test_task_creation_endpoint_responds_within_one_second PASSED [ 45%]
tests/integration/test_task_crud.py::test_full_task_crud_lifecycle PASSED [ 46%]
tests/integration/test_task_crud.py::test_owner_isolation_between_users PASSED [ 47%]
tests/integration/test_task_crud.py::test_end_date_actual_input_marks_task_completed PASSED [ 48%]
tests/integration/test_task_crud.py::test_checkbox_completion_does_not_overwrite_existing_end_date_actual PASSED [ 49%]
tests/integration/test_task_crud.py::test_task_response_includes_progress_display_field PASSED [ 50%]
tests/integration/test_task_crud.py::test_progress_display_none_when_not_completed PASSED [ 51%]
tests/integration/test_task_search_filter.py::test_sort_by_priority PASSED [ 52%]
tests/integration/test_task_search_filter.py::test_search_by_title_keyword PASSED [ 53%]
tests/integration/test_task_search_filter.py::test_search_by_task_id PASSED [ 54%]
tests/integration/test_task_search_filter.py::test_filter_by_priority PASSED [ 55%]
tests/integration/test_task_search_filter.py::test_filter_by_completed PASSED [ 56%]
tests/integration/test_task_search_filter.py::test_combined_filter_and_sort PASSED [ 57%]
tests/integration/test_wbs_export.py::test_wbs_hierarchy_export_content_and_style PASSED [ 58%]
tests/unit/test_auth_service.py::test_hash_password_does_not_return_plaintext PASSED [ 59%]
tests/unit/test_auth_service.py::test_verify_password_correct PASSED     [ 60%]
tests/unit/test_auth_service.py::test_verify_password_incorrect PASSED   [ 61%]
tests/unit/test_auth_service.py::test_hash_password_is_salted_and_differs_each_call PASSED [ 62%]
tests/unit/test_calendar_calculation.py::test_weekends_excluded_by_default PASSED [ 63%]
tests/unit/test_calendar_calculation.py::test_weekends_enabled_counts_all_days PASSED [ 64%]
tests/unit/test_calendar_calculation.py::test_national_holiday_excluded_when_disabled PASSED [ 65%]
tests/unit/test_calendar_calculation.py::test_national_holiday_counted_when_enabled PASSED [ 66%]
tests/unit/test_calendar_calculation.py::test_paid_leave_dates_excluded PASSED [ 67%]
tests/unit/test_calendar_calculation.py::test_weekends_and_holidays_independent_combination PASSED [ 68%]
tests/unit/test_calendar_calculation.py::test_all_days_non_workable_raises_warning PASSED [ 69%]
tests/unit/test_json_store.py::test_write_then_read_roundtrip PASSED     [ 70%]
tests/unit/test_json_store.py::test_read_missing_file_returns_empty_dict PASSED [ 71%]
tests/unit/test_json_store.py::test_write_is_atomic_no_partial_file_left PASSED [ 72%]
tests/unit/test_json_store.py::test_concurrent_writes_do_not_corrupt_file PASSED [ 73%]
tests/unit/test_progress_display.py::test_progress_delayed PASSED        [ 74%]
tests/unit/test_progress_display.py::test_progress_on_time PASSED        [ 75%]
tests/unit/test_progress_display.py::test_progress_ahead PASSED          [ 76%]
tests/unit/test_progress_display.py::test_progress_none_when_not_completed PASSED [ 77%]
tests/unit/test_progress_display.py::test_progress_none_when_no_end_date_planned PASSED [ 78%]
tests/unit/test_session_service.py::test_session_valid_within_24_hours PASSED [ 79%]
tests/unit/test_session_service.py::test_session_expires_after_24_hours PASSED [ 80%]
tests/unit/test_session_service.py::test_later_login_invalidates_previous_session PASSED [ 81%]
tests/unit/test_session_service.py::test_invalidate_session_logout PASSED [ 82%]
tests/unit/test_session_service.py::test_invalidate_all_sessions_for_user PASSED [ 83%]
tests/unit/test_task_validation.py::test_title_blank_rejected PASSED     [ 84%]
tests/unit/test_task_validation.py::test_title_empty_string_rejected PASSED [ 85%]
tests/unit/test_task_validation.py::test_description_over_1000_chars_rejected PASSED [ 86%]
tests/unit/test_task_validation.py::test_description_none_and_empty_allowed PASSED [ 87%]
tests/unit/test_task_validation.py::test_default_priority_is_medium PASSED [ 88%]
tests/unit/test_task_validation.py::test_start_after_end_date_rejected PASSED [ 89%]
tests/unit/test_task_validation.py::test_start_equal_end_date_allowed PASSED [ 90%]
tests/unit/test_wbs_aggregation.py::test_man_days_computed_from_dates PASSED [ 91%]
tests/unit/test_wbs_aggregation.py::test_man_days_none_when_dates_missing PASSED [ 92%]
tests/unit/test_wbs_aggregation.py::test_parent_id_nonexistent_raises PASSED [ 93%]
tests/unit/test_wbs_aggregation.py::test_parent_id_other_owner_raises PASSED [ 94%]
tests/unit/test_wbs_aggregation.py::test_list_wbs_orders_parent_before_children PASSED [ 95%]
tests/unit/test_wbs_deadline_color.py::test_deadline_color_red_when_overdue PASSED [ 96%]
tests/unit/test_wbs_deadline_color.py::test_deadline_color_yellow_when_due_today PASSED [ 97%]
tests/unit/test_wbs_deadline_color.py::test_deadline_color_yellow_when_due_tomorrow PASSED [ 98%]
tests/unit/test_wbs_deadline_color.py::test_deadline_color_normal_when_ample_time PASSED [ 99%]
tests/unit/test_wbs_deadline_color.py::test_deadline_color_normal_when_unset PASSED [100%]

============================ 100 passed in 27.38s =============================
```

**結果: 100 passed / 100 (100%)**

## フロントエンド (vitest)

実行コマンド: `node node_modules\vitest\vitest.mjs run`（`frontend/` ディレクトリで実行）

```
 RUN  v2.1.9 C:/Users/80970458/ai/task/frontend

 ✓ tests/ProtectedRoute.test.tsx (1 test) 107ms
 ✓ tests/ProgressDisplay.test.tsx (4 tests) 229ms
 ✓ tests/TaskCompletionCheckbox.test.tsx (2 tests) 368ms
   ✓ TaskCompletionCheckbox > チェックすると完了表示に変化し onToggle が呼ばれる 349ms
 ✓ tests/CalendarSettingsPage.test.tsx (1 test) 662ms
   ✓ CalendarSettingsPage > 設定を読み込みトグル操作・保存ができる 653ms
 ✓ tests/TaskFilterBar.test.tsx (3 tests) 651ms
   ✓ TaskFilterBar > キーワード入力で onChange が呼ばれる 471ms
 ✓ tests/TaskForm.test.tsx (4 tests) 1472ms
   ✓ TaskForm > 空文字タスク名を拒否する 472ms
   ✓ TaskForm > 開始予定日が完了予定日より後の場合エラーを表示する 793ms
 ✓ tests/LoginPage.test.tsx (2 tests) 1313ms
   ✓ LoginPage > ログイン成功でエラー表示がないこと 916ms
   ✓ LoginPage > 誤ったパスワードで 401 エラーメッセージを表示する 394ms
 ✓ tests/PasswordUpdatePage.test.tsx (2 tests) 1662ms
   ✓ PasswordUpdatePage > 現在のパスワードが誤っている場合エラーを表示する 1099ms
   ✓ PasswordUpdatePage > 更新成功時にログインページへ遷移する 560ms
 ✓ tests/SignupPage.test.tsx (3 tests) 1577ms
   ✓ SignupPage > 正常に送信するとサインアップ API が呼ばれる 959ms
   ✓ SignupPage > ユーザー名重複時に 409 エラーメッセージを表示する 483ms

 Test Files  9 passed (9)
      Tests  22 passed (22)
   Duration  4.27s
```

**結果: 22 passed / 22 (100%)**

## フロントエンド (TypeScript 型チェック)

実行コマンド: `node node_modules\typescript\bin\tsc -b --force`（`frontend/` ディレクトリで実行）

```
(標準出力・標準エラー出力なし)
終了コード: 0
```

**結果: コンパイルエラー 0件**

## まとめ

| 項目 | 件数 | 結果 |
|---|---|---|
| バックエンド pytest | 100 | 全件 PASS |
| フロントエンド vitest | 22 | 全件 PASS |
| フロントエンド tsc | - | エラー 0件 |
