# PowerShell: 承認依頼メール送信用サンプルスクリプト
# 注意: これは送信用の例です。実行前に SMTP サーバー情報と送信者を正しく設定してください。

$smtpServer = "smtp.example.internal"
$from = "noreply@example.com"
$port = 25
$useSsl = $false

# 注意: 認証が必要な環境では -Credential を使用してユーザー名/パスワードを指定してください。

function Send-ApprovalEmail {
    param(
        [string]$to,
        [string]$subject,
        [string]$bodyFile
    )

    $body = Get-Content -Raw $bodyFile
    Send-MailMessage -SmtpServer $smtpServer -Port $port -UseSsl:$useSsl -From $from -To $to -Subject $subject -Body $body -BodyAsHtml:$false
}

# Security / Compliance
Send-ApprovalEmail -to "security-team@example.com, compliance@example.com" -subject "[承認依頼] db-sign-pre: JWT/JWKS・監査ログ・KMS・冪等性保持の確定" -bodyFile "docs/approval_requests/security_approval.md"

# Platform Ops
Send-ApprovalEmail -to "platform-ops@example.com" -subject "[承認依頼] db-sign-pre: KMS SOP・冪等性 GC/SOP・運用アラートの確定" -bodyFile "docs/approval_requests/platform_ops_approval.md"

# Product / Operations
Send-ApprovalEmail -to "product-ops@example.com" -subject "[承認依頼] db-sign-pre: 補償(Undo) 可否マトリクス・SLA・エスカレーション確定" -bodyFile "docs/approval_requests/product_ops_approval.md"

# API Owner
Send-ApprovalEmail -to "api-owner@example.com" -subject "[承認依頼] db-sign-pre: 主要 API スキーマ・エラー仕様の確定" -bodyFile "docs/approval_requests/api_owner_approval.md"

# QA Team
Send-ApprovalEmail -to "qa-team@example.com" -subject "[承認依頼] db-sign-pre: 受入試験基準・実施者・アクセシビリティ試験の確定" -bodyFile "docs/approval_requests/qa_team_approval.md"

Write-Host "送信コマンドを準備しました。SMTPサーバー接続情報を確認の上、実行してください。"
