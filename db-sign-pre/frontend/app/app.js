document.addEventListener('DOMContentLoaded', () => {
  const out = document.getElementById('out')
  const btn = document.getElementById('create-order')

  btn.addEventListener('click', async () => {
    out.textContent = '注文作成リクエスト送信中...'
    try {
      const res = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type':'application/json' }, body: JSON.stringify({customer:'demo',items:[{id:'sku1',qty:1}]}) })
      const body = await res.json()
      out.textContent = JSON.stringify({status: res.status, body}, null, 2)
    } catch (e) {
      out.textContent = 'エラー: ' + e.message
    }
  })
})
