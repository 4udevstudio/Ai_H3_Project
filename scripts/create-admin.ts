/**
 * Create the first ReelFire admin.
 * Email and password come from argv or a prompt, or from ADMIN_EMAIL and
 * ADMIN_PASSWORD when --from-env is set. Nothing is hard-coded.
 *
 *   npm run create-admin -- admin@example.com 'a-long-password'
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run create-admin -- --from-env
 */
import 'dotenv/config'

import { createInterface } from 'readline/promises'
import { stdin as input, stdout as output } from 'process'

import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const MIN_LENGTH = 8
const REFUSED = 'changeme'

function ask(question: string): Promise<string> {
  const rl = createInterface({ input, output })
  return rl.question(question).finally(() => rl.close())
}

async function readCredentials(): Promise<{ email: string; password: string; fromEnv: boolean }> {
  const fromEnv = process.argv.includes('--from-env')
  if (fromEnv) {
    const email = (process.env.ADMIN_EMAIL ?? '').trim()
    const password = process.env.ADMIN_PASSWORD ?? ''
    if (!email || !password) {
      console.error('ADMIN_EMAIL and ADMIN_PASSWORD must both be set.')
      process.exit(1)
    }
    return { email, password, fromEnv }
  }

  const args = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))
  let email = (args[0] ?? '').trim()
  let password = args[1] ?? ''
  if (!email || !password) {
    if (!input.isTTY) {
      console.error('Usage: npm run create-admin -- <email> <password>')
      process.exit(1)
    }
    if (!email) email = (await ask('Admin email: ')).trim()
    if (!password) password = await ask('Admin password: ')
  }
  return { email, password, fromEnv }
}

async function main() {
  const { email: rawEmail, password, fromEnv } = await readCredentials()
  const email = rawEmail.trim().toLowerCase()
  if (!email || !email.includes('@') || /\s/.test(email)) {
    console.error('Email is not valid.')
    process.exit(1)
  }
  if (password.length < MIN_LENGTH || password.length > 200) {
    console.error(`Password must be at least ${MIN_LENGTH} characters.`)
    process.exit(1)
  }
  if (password === REFUSED) {
    console.error('That password is not allowed.')
    process.exit(1)
  }

  const prisma = new PrismaClient()
  try {
    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) {
      if (fromEnv) {
        console.log(`Admin ${email} already exists. Password was left unchanged.`)
        return
      }
      await prisma.user.update({
        where: { email },
        data: {
          passwordHash: await bcrypt.hash(password, 10),
          role: 'ADMIN',
          disabled: false,
        },
      })
      await prisma.session.deleteMany({ where: { userId: existing.id } })
      console.log(`Updated admin ${email}. Existing sessions were signed out.`)
      return
    }

    await prisma.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(password, 10),
        role: 'ADMIN',
        disabled: false,
        name: 'ReelFire Admin',
      },
    })
    console.log(`Created admin ${email}.`)
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
