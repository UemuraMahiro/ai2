# テスト実行手順（ローカル）

前提: Python 3.11+, `venv` が利用可能であること。

1. 仮想環境作成

```bash
python -m venv .venv
.venv/Scripts/activate   # Windows
source .venv/bin/activate  # macOS/Linux
```

2. 依存インストール

```bash
pip install -r requirements.txt
```

3. テスト実行

```bash
pytest tests/ --junitxml=artifacts/tests/results.xml
```

4. 出力場所

- テストログと成果物は `artifacts/tests/` に出力されます。

5. 注意点

- `scripts/verify_audit_logs.sh` は `jq` を利用しています。Windows 環境では `scripts/verify_audit_logs.py` を利用するか、WSL を利用してください。

依存コマンド一覧:

- `python` 3.11+
- `pytest`
- `jq` (Unix シェルで `scripts/verify_audit_logs.sh` を使う場合)

CI 注意: `.github/workflows/tests.yml` は `scripts/verify_approvals.sh` を事前実行し、`docs/qa_log.md` に承認IDがない場合はジョブを失敗させます。承認IDを追加してから PR をおこなってください。

バックアップポリシー（推奨）:

- 実行前バックアップ: テストや鍵ローテーションを実行する前に `data/` ディレクトリを `data/backups/YYYYMMDD_HHMMSS/` にコピーしてください。
- 保持期間: バックアップは 30 日間保存し、それ以降は手動で削除してください。
- 取得方法(Windows): PowerShell を使う場合の例

```powershell
$ts = Get-Date -Format "yyyyMMdd_HHmmss"
Copy-Item -Path .\data -Destination .\data\backups\$ts -Recurse
```

取得方法(Unix/WSL):

```bash
ts=$(date +"%Y%m%d_%H%M%S")
cp -r data "data/backups/$ts"
```

注意: バックアップは機密性の高いデータを含む場合があるため、安全なストレージに保存し、アクセス制御を行ってください。
