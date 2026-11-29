import { NextRequest, NextResponse } from 'next/server'

import { errorResponse } from '@/lib/db/route'
import { prisma } from '@/lib/prisma'
import { ownerWhere, requireRequestUser } from '@/lib/request-user'

const MAX_NAME = 120
const MAX_DESC = 1000

function normalizeText(v: string | null | undefined, max: number): string | null {
  if (!v) return null
  const t = v.trim()
  return t ? t.slice(0, max) : null
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  try {
    const user = await requireRequestUser(req)
    const project = await prisma.project.findFirst({
      where: { id, ...ownerWhere(user) },
      include: { _count: { select: { generations: true } } },
    })
    if (!project) return NextResponse.json({ error: 'ไม่พบโปรเจค' }, { status: 404 })
    return NextResponse.json(project)
  } catch (error) {
    return errorResponse(error)
  }
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  try {
    const user = await requireRequestUser(req)
    const existing = await prisma.project.findFirst({ where: { id, ...ownerWhere(user) } })
    if (!existing) return NextResponse.json({ error: 'ไม่พบโปรเจค' }, { status: 404 })
    const body = (await req.json()) as { name?: string; description?: string | null }
    const name = normalizeText(body.name, MAX_NAME)
    const description = normalizeText(body.description, MAX_DESC)
    if (name === '') return NextResponse.json({ error: 'ชื่อโปรเจคห้ามว่าง' }, { status: 400 })

    const data: Record<string, string | null> = {}
    if (name !== null) data.name = name
    if (body.description !== undefined) data.description = description

    const project = await prisma.project.update({ where: { id }, data, include: { _count: { select: { generations: true } } } })
    return NextResponse.json(project)
  } catch (error) {
    return errorResponse(error)
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  try {
    const user = await requireRequestUser(req)
    const existing = await prisma.project.findFirst({ where: { id, ...ownerWhere(user) } })
    if (!existing) return NextResponse.json({ error: 'ไม่พบโปรเจค' }, { status: 404 })
    await prisma.generation.updateMany({ where: { projectId: id }, data: { projectId: null } })
    await prisma.project.delete({ where: { id } })
    return NextResponse.json({ deleted: true })
  } catch (error) {
    return errorResponse(error)
  }
}