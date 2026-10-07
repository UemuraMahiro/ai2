import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP_DIR = ROOT / 'frontend' / 'app'

TEMPLATE = '''<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>DB-SIGN-PRE App</title>
  <link rel="stylesheet" href="./style.css">
</head>
<body>
  <div id="root">アプリケーション開始点（雛形）</div>
  <script src="./app.js"></script>
</body>
</html>
'''

def create():
    APP_DIR.mkdir(parents=True, exist_ok=True)
    (APP_DIR / 'index.html').write_text(TEMPLATE, encoding='utf-8')
    (APP_DIR / 'app.js').write_text('// app entry\n', encoding='utf-8')
    (APP_DIR / 'style.css').write_text('/* app styles */\n', encoding='utf-8')
    print('frontend/app scaffold created at', APP_DIR)

if __name__ == '__main__':
    create()
