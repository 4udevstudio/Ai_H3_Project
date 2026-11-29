import 'dotenv/config'

import { hashPassword } from '../lib/password'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const email = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD ?? ''
  if (!email || password.length < 12 || password === 'changeme') {
    console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters, not changeme).')
    process.exit(1)
  }
  const passwordHash = await hashPassword(password)
  const user = await prisma.user.upsert({
    where: { email },
    update: { passwordHash, role: 'ADMIN', disabled: false },
    create: { email, passwordHash, role: 'ADMIN', name: 'ReelFire Admin' },
  })
  console.log(`Admin ready: ${user.email}`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
