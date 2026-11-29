import { UsersAdmin } from '@/components/admin/users-admin'
import { APP_NAME } from '@/lib/app-config'

export const metadata = {
  title: `จัดการผู้ใช้ · ${APP_NAME}`,
  description: `จัดการบัญชีทีมของ ${APP_NAME}`,
}

export default function AdminUsersPage() {
  return <UsersAdmin />
}
