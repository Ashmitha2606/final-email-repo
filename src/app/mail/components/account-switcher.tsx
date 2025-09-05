"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { api, type RouterOutputs } from "@/trpc/react"
import { useLocalStorage } from "usehooks-ts"
import { Plus, Trash2, Wrench, RefreshCw } from "lucide-react"
import { getAurinkoAuthorizationUrl } from "@/lib/aurinko"
import { toast } from "sonner"
import { GmailSetupDialog } from "./gmail-setup-dialog"

interface AccountSwitcherProps {
  isCollapsed: boolean
}

export function AccountSwitcher({
  isCollapsed
}: AccountSwitcherProps) {
  const { data: accounts, refetch } = api.mail.getAccounts.useQuery()
  const [accountId, setAccountId] = useLocalStorage('accountId', '')
  
  const deleteAccount = api.mail.deleteAccount.useMutation({
    onSuccess: () => {
      toast.success("Account deleted successfully!")
      refetch()
      setAccountId('')
    },
    onError: (error) => {
      toast.error(error.message || "Failed to delete account")
    }
  })

  const fixGmailAccount = api.mail.fixGmailAccount.useMutation({
    onSuccess: (data) => {
      toast.success(data.message || "Account fixed!")
      refetch()
    },
    onError: (error) => {
      toast.error(error.message || "Failed to fix account")
    }
  })

  const emergencyFix = api.mail.emergencyFixAccount.useMutation({
    onSuccess: (data) => {
      toast.success(`Emergency fix applied: ${data.message}`)
      refetch()
      // Force page reload to clear any cached data
      setTimeout(() => window.location.reload(), 1000)
    },
    onError: (error) => {
      toast.error(error.message || "Emergency fix failed")
    }
  })

  const testGmailConnection = api.mail.testGmailConnection.useMutation({
    onSuccess: (data) => {
      toast.success(`${data.message}`)
      refetch()
      setTimeout(() => window.location.reload(), 2000)
    },
    onError: (error) => {
      toast.error(error.message || "Gmail test failed")
    }
  })

  React.useEffect(() => {
    if (accounts && accounts.length > 0) {
      if (accountId) return
      setAccountId(accounts[0]!.id)
    } else if (accounts && accounts.length === 0) {
      toast('Link an account to continue', {
        action: {
          label: 'Add Gmail Account',
          onClick: () => {
            // This will be handled by the GmailSetupDialog
          }
        },
      })
    }
  }, [accounts])



  if (!accounts) return <></>
  return (
    <div className="items-center gap-2 flex w-full">
      <Select defaultValue={accountId} onValueChange={setAccountId}>
        <SelectTrigger
          className={cn(
            "flex w-full flex-1 items-center gap-2 [&>span]:line-clamp-1 [&>span]:flex [&>span]:w-full [&>span]:items-center [&>span]:gap-1 [&>span]:truncate [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0",
            isCollapsed &&
            "flex h-9 w-9 shrink-0 items-center justify-center p-0 [&>span]:w-auto [&>svg]:hidden"
          )}
          aria-label="Select account"
        >
          <SelectValue placeholder="Select an account">
            <span className={cn({ "hidden": !isCollapsed })}>
              {
                accounts.find((account) => account.id === accountId)?.emailAddress[0]
              }
            </span>
            <span className={cn("ml-2", isCollapsed && "hidden")}>
              {
                accounts.find((account) => account.id === accountId)
                  ?.emailAddress
              }
            </span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {accounts.map((account) => (
            <SelectItem key={account.id} value={account.id}>
              <div className="flex items-center justify-between w-full gap-3 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0 [&_svg]:text-foreground">
                <span>{account.emailAddress}</span>
                <div className="flex gap-1">
                  {account.emailAddress.endsWith('@gmail.com') && (
                    <>
                      <button
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          testGmailConnection.mutate({ accountId: account.id })
                        }}
                        className="text-green-500 hover:text-green-700 p-1"
                        title="Test Gmail sync"
                        disabled={testGmailConnection.isPending}
                      >
                        <RefreshCw className={`h-3 w-3 ${testGmailConnection.isPending ? 'animate-spin' : ''}`} />
                      </button>
                      <button
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          fixGmailAccount.mutate({ accountId: account.id })
                        }}
                        className="text-blue-500 hover:text-blue-700 p-1"
                        title="Fix Gmail account"
                      >
                        <Wrench className="h-3 w-3" />
                      </button>
                    </>
                  )}
                  <button
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      if (confirm(`Delete account ${account.emailAddress}?`)) {
                        deleteAccount.mutate({ accountId: account.id })
                      }
                    }}
                    className="text-red-500 hover:text-red-700 p-1"
                    title="Delete account"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </SelectItem>
          ))}
          <GmailSetupDialog>
            <div className="relative flex hover:bg-gray-50 w-full cursor-pointer items-center rounded-sm py-1.5 pl-2 pr-8 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50">
              <Plus className="size-4 mr-1" />
              Add Gmail Account
            </div>
          </GmailSetupDialog>
          <div onClick={async (e) => {
            try {
              const url = await getAurinkoAuthorizationUrl('IMAP')
              window.location.href = url
            } catch (error) {
              toast.error((error as Error).message)
            }
          }} className="relative flex hover:bg-gray-50 w-full cursor-pointer items-center rounded-sm py-1.5 pl-2 pr-8 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50">
            <Plus className="size-4 mr-1" />
            Add account (IMAP)
          </div>
          <div onClick={() => {
            if (confirm('Apply emergency fix to problematic account?')) {
              emergencyFix.mutate()
            }
          }} className="relative flex hover:bg-red-50 w-full cursor-pointer items-center rounded-sm py-1.5 pl-2 pr-8 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 text-red-600">
            <Wrench className="size-4 mr-1" />
            Emergency Fix Account
          </div>
        </SelectContent>
      </Select>
    </div>
  )
}
