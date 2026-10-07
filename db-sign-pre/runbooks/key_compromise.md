# 鍵漏洩インシデント対応ランブック（ローカル向け、簡易）

目的: ローカル運用での HMAC 鍵漏洩疑い発生時に取るべき手順を自動化スクリプトと合わせて定義する。

重要: 本ランブックはローカルプロトタイプ向けの最小化手順を示す。クラウドKMS 運用時は KMS の SOP を優先する。

初動 (0–1 hour)
- 検知者は Platform Ops に即時報告しインシデントを起票する。
- 影響範囲を特定するため、`data/logs/` と `data/` 下の監査ログをコピーして保全する。
- 対象鍵を一時的に無効化する（サービス側で読み込み拒否）。手順: `scripts/rotate_audit_key.py --stage disable` を参照。

中期 (1–24 hours)
- 新鍵を生成: `python scripts/rotate_audit_key.py --generate` を実行すると `data/keys/audit_hmac.key.new` が作成される。
- 併用検証: 新鍵で署名/検証が行えることをローカル検証スクリプトで実施（`--verify` オプション）。
併用期間中はログ検証ジョブ(`scripts/verify_audit_logs.py`)を頻度増で回し、異常を検知したら直ちに報告する。
- 24–48時間の併用を経て問題ない場合、昇格手順で新鍵を本番鍵へ切替える: `python scripts/rotate_audit_key.py --promote`。

切替後
- 切替操作は必ず `docs/qa_log.md` に操作記録(承認ID/日時/実行者)を残すこと。
- 旧鍵は `data/keys/audit_hmac.key.bak.TIMESTAMP` として退避・暗号化して保存し、一定期間監査保存後に安全に破棄する。

検証手順（サンプル）
- `python scripts/rotate_audit_key.py --generate --verify` を実行し、戻り値が 0 であること。
- `scripts/verify_audit_logs.sh` を実行して既存ログの HMAC/prevHash フラグが期待通り検証されること。

例外・ロールバック
- 新鍵導入で不具合が発生した場合は `--rollback` で旧鍵を復元する手順を踏む。

連絡先（暫定）
- Platform Ops: platform-ops@example.com
- Security: security@example.com
- Compliance: legal@example.com

注: 上記メールアドレスは暫定。実運用時には `docs/qa_log.md` に実担当者を登録してください。
