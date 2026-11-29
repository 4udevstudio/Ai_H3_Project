/**
 * Fill POSTGRES_PASSWORD in .env when it is missing or still a placeholder.
 * Compose has no built-in password. The generated value is not printed.
 */
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const PLACEHOLDERS = new Set([
  '',
  'reelfirepassword',
  'replace-with-postgres-password',
  'changeme',
  'password',
])

const envPath = resolve(process.cwd(), '.env')
if (!existsSync(envPath)) process.exit(0)

const original = readFileSync(envPath, 'utf8')
const lines = original.split(/\r?\n/)

function readKey(name) {
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i]
    if (!line || line.trim().startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq === -1) continue
    if (line.slice(0, eq).trim() !== name) continue
    return line.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '')
  }
  return ''
}

function upsert(name, value) {
  const rendered = `${name}="${value}"`
  let found = false
  for (let i = 0; i < lines.length; i += 1) {
    const eq = lines[i].indexOf('=')
    if (eq === -1) continue
    if (lines[i].slice(0, eq).trim() !== name) continue
    lines[i] = rendered
    found = true
  }
  if (!found) lines.push(rendered)
}

let password = readKey('POSTGRES_PASSWORD')
if (!PLACEHOLDERS.has(password)) process.exit(0)

password = randomBytes(24).toString('base64url')
upsert('POSTGRES_PASSWORD', password)

const currentUrl = readKey('DATABASE_URL')
const host = currentUrl.replace(/^.*@/, '').split('/')[0]?.split(':')[0]?.toLowerCase() ?? ''
const local = !currentUrl || host === '127.0.0.1' || host === 'localhost'
const placeholderUrl =
  !currentUrl ||
  currentUrl.includes('reelfirepassword') ||
  currentUrl.includes('replace-with-postgres-password') ||
  currentUrl.includes(':PASSWORD@')
if (local && placeholderUrl) {
  upsert(
    'DATABASE_URL',
    `postgresql://reelfire:${password}@127.0.0.1:5432/reelfire?schema=public`
  )
}

writeFileSync(envPath, `${lines.join('\n').replace(/\n*$/, '\n')}`)
console.log('[INFO] Wrote a random POSTGRES_PASSWORD into .env. It is not printed.')
