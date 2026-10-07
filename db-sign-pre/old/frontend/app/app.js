document.addEventListener('DOMContentLoaded', () => {
  const out = document.getElementById('out')
  const btn = document.getElementById('create-order')

  btn.addEventListener('click', async () => {
    out.textContent = '注文作成リクエスト送信中...'
    try {
      // include required fields per server: idempotencyKey and requestedBy
      const payload = {
        idempotencyKey: 'demo-' + Date.now().toString(36) + Math.floor(Math.random()*1000),
        requestedBy: 'demo-user',
        customer: 'demo',
        items: [{id: 'sku1', qty: 1}]
      }
      const res = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type':'application/json' }, body: JSON.stringify(payload) })
      const body = await res.json()
      out.textContent = JSON.stringify({status: res.status, body}, null, 2)
    } catch (e) {
      out.textContent = 'エラー: ' + e.message
    }
  })
})
