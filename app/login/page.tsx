import { Suspense } from 'react'

import { LoginFallback, LoginScreen } from '@/components/auth/login-screen'
import { APP_NAME, APP_TAGLINE } from '@/lib/app-config'

export const metadata = {
  title: `เข้าสู่ระบบ · ${APP_NAME}`,
  description: APP_TAGLINE,
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginScreen />
    </Suspense>
  )
}
