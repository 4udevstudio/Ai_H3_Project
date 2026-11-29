/**
 * Write a random INTERNAL_API_SECRET into .env when it is missing or a placeholder.
 * install.sh and install.bat call this after copying .env.example.
 */
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const path = '.env'
const key = 'INTERNAL_API_SECRET'
const placeholders = new Set(['', 'changeme', 'replace-me', 'replace-with-a-long-random-string'])

const text = existsSync(path) ? readFileSync(path, 'utf8') : ''
const lines = text.split(/\r?\n/)
let found = false
let wrote = false
const out = lines.map((line) => {
  if (!line.startsWith(`${key}=`)) return line
  found = true
  const raw = line.slice(key.length + 1).trim().replace(/^["']|["']$/g, '')
  if (!placeholders.has(raw)) return line
  wrote = true
  return `${key}="${randomBytes(32).toString('base64url')}"`
})

if (!found) {
  wrote = true
  if (out.length && out.at(-1) === '') out.pop()
  out.push(`${key}="${randomBytes(32).toString('base64url')}"`)
}

if (wrote) {
  const body = out.join('\n').replace(/\n*$/, '\n')
  writeFileSync(path, body)
  console.log('[INFO] Wrote a random INTERNAL_API_SECRET into .env')
}
