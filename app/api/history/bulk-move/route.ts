import { NextRequest, NextResponse } from 'next/server'

import { errorResponse } from '@/lib/db/route'
import { prisma } from '@/lib/prisma'
import { ownerWhere, requireRequestUser } from '@/lib/request-user'

export async function POST(req: NextRequest) {
  try {
    const user = await requireRequestUser(req)
    const body = (await req.json()) as { ids: string[]; projectId: string | null }

    if (!Array.isArray(body.ids) || body.ids.length === 0) {
      return NextResponse.json({ error: 'ต้องระบุ ids อย่างน้อย 1' }, { status: 400 })
    }

    if (body.ids.length > 50) {
      return NextResponse.json({ error: 'ย้ายได้สูงสุด 50 รายการต่อครั้ง' }, { status: 400 })
    }

    let targetProjectId: string | null = null

    if (body.projectId !== undefined && body.projectId !== null) {
      const p = await prisma.project.findFirst({ where: { id: body.projectId, ...ownerWhere(user) } })
      if (!p) return NextResponse.json({ error: 'ไม่พบโปรเจคปลายทาง' }, { status: 404 })
      targetProjectId = p.id
    }

    const owned =
      user.role === 'ADMIN'
        ? {}
        : { OR: [{ project: { userId: user.id } }, { projectId: null }] }
    const result = await prisma.generation.updateMany({
      where: { id: { in: body.ids }, ...owned },
      data: { projectId: targetProjectId },
    })

    return NextResponse.json({ moved: result.count })
  } catch (error) {
    return errorResponse(error)
  }
}