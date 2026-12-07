# CommonGround 2.0 — Provision Free-Tier Cloudflare Resources
# Run once locally after signing in with `npx wrangler login`.

$ErrorActionPreference = "Stop"

Write-Host "1. Verifying Cloudflare CLI authentication..." -ForegroundColor Cyan
npx wrangler whoami
if ($LASTEXITCODE -ne 0) {
  Write-Host "Not signed in yet. Opening browser sign-in..." -ForegroundColor Yellow
  npx wrangler login
}

Write-Host "`n2. Creating free Cloudflare D1 relational database (commonground-v2)..." -ForegroundColor Cyan
npx wrangler d1 create commonground-v2

Write-Host "`n3. Applying D1 schema & auth security migrations..." -ForegroundColor Cyan
Write-Host "Note: Copy the returned database_id into cloudflare/app-worker/wrangler.jsonc and cloudflare/email-worker/wrangler.jsonc first, then execute:" -ForegroundColor DarkGray
Write-Host "  npx wrangler d1 execute commonground-v2 --remote --file=cloudflare/migrations/0001_commonground_v2.sql"
Write-Host "  npx wrangler d1 execute commonground-v2 --remote --file=cloudflare/migrations/0002_auth_security.sql"

Write-Host "`n4. Creating free Cloudflare R2 bucket (commonground-cvs, 10GB free/mo)..." -ForegroundColor Cyan
npx wrangler r2 bucket create commonground-cvs

Write-Host "`n5. Creating free Cloudflare Queue (commonground-enrichment, 10k ops/day)..." -ForegroundColor Cyan
npx wrangler queues create commonground-enrichment

Write-Host "`n6. Free Turnstile Bot Protection & Email Routing:" -ForegroundColor Cyan
Write-Host "  Run: npx wrangler turnstile widget create `"commonground-security`" --domain localhost --domain <your-worker>.workers.dev --mode managed"
Write-Host "  Store generated secrets safely (never commit to Git):"
Write-Host "    npx wrangler secret put SESSION_SECRET --name commonground-web"
Write-Host "    npx wrangler secret put TURNSTILE_SECRET --name commonground-web"
Write-Host "  Optional Email Routing Worker deploy:"
Write-Host "    Set-Location cloudflare/email-worker; npx wrangler deploy"
Write-Host "  Next.js -> Cloudflare Workers via vinext:"
Write-Host "    npx skills add cloudflare/vinext; npx vinext deploy"
