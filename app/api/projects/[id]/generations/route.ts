import { NextRequest, NextResponse } from 'next/server'

import { errorResponse } from '@/lib/db/route'
import { prisma } from '@/lib/prisma'
import { ownerWhere, requireRequestUser } from '@/lib/request-user'

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  try {
    const user = await requireRequestUser(req)
    const project = await prisma.project.findFirst({ where: { id, ...ownerWhere(user) } })
    if (!project) return NextResponse.json({ error: 'ไม่พบโปรเจค' }, { status: 404 })

    const generations = await prisma.generation.findMany({
      where: { projectId: id },
      orderBy: { createdAt: 'desc' },
    })

    return NextResponse.json(generations)
  } catch (error) {
    return errorResponse(error)
  }
}