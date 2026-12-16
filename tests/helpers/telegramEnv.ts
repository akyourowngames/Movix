// Side-effect module: must be imported before any src/lib/telegram module.
for (const key of [
  'KV_REST_API_URL',
  'KV_REST_API_TOKEN',
  'KV_REST_API_READ_ONLY_TOKEN',
  'KV_URL',
  'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN',
  'REDIS_URL',
  'REDIS_TOKEN',
]) {
  delete process.env[key]
}

process.env.TG_TOKEN = '123456:TEST_TOKEN'
process.env.TG_WEBHOOK_SECRET = 'test-secret'
process.env.SITE = 'https://site.test'
process.env.ADMIN_IDS = '9291261808'
process.env.TG_CHANNEL_ID = '@cinehindi_official'
process.env.CRON_SECRET = 'cron-secret'
