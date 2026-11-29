/**
 * ========================================
 * Health Check API
 * ========================================
 * Description:
 * API สำหรับตรวจสอบความพร้อมของระบบ (GET /api/health)
 * ใช้ยืนยันว่า web app + database ทำงานได้ถูกต้อง
 *
 * การใช้งาน:
 * เปิดเบราว์เซอร์ไปที่ http://localhost:3000/api/health
 */
import { NextRequest, NextResponse } from 'next/server'

import { errorResponse } from '@/lib/db/route'
import { prisma } from '@/lib/prisma'
import { requireRequestUser } from '@/lib/request-user'

/**
 * GET /api/health
 * ตรวจสอบการเชื่อมต่อ database และคืนสถานะระบบ
 */
export async function GET(request: NextRequest) {
  try {
    await requireRequestUser(request)
    const projectCount = await prisma.project.count()

    return NextResponse.json({
      status: 'ok',
      database: 'connected',
      projectCount,
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    return errorResponse(error)
  }
}