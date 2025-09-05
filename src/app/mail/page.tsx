import { redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import dynamic from 'next/dynamic'
import { ModeToggle } from "@/components/theme-toggle"
import { UserButton } from "@clerk/nextjs"
import { Button } from "@/components/ui/button"
import ComposeButton from "@/app/mail/components/compose-button"
import WebhookDebugger from "@/app/mail/components/webhook-debugger"

const MailPage = dynamic(() => import("@/app/mail/index"), {
  loading: () => <div>Loading...</div>,
  ssr: false,
})

export default async function Mail() {
  const { userId } = await auth()
  
  if (!userId) {
    redirect('/sign-in')
  }
  
  return (
    <>
      <div className="absolute bottom-4 left-4">
        <div className="flex items-center gap-4">
          <UserButton />
          <ModeToggle />
          <ComposeButton />
          {process.env.NODE_ENV === 'development' && (
            <WebhookDebugger />
          )}
        </div>
      </div>
      <MailPage />
    </>
  )
}