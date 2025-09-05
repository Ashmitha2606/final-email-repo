'use client'
import React from 'react'
import { Nav } from './nav'

import {
    AlertCircle,
    Archive,
    ArchiveX,
    File,
    Inbox,
    MessagesSquare,
    Send,
    ShoppingCart,
    Trash2,
    Users2,
    RefreshCw,
} from "lucide-react"
import { usePathname } from 'next/navigation'
import { useLocalStorage } from 'usehooks-ts'
import { api } from '@/trpc/react'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
type Props = { isCollapsed: boolean }

const SideBar = ({ isCollapsed }: Props) => {

    const [tab] = useLocalStorage("normalhuman-tab", "inbox")
    const [accountId] = useLocalStorage("accountId", "")

    const refetchInterval = 5000
    const { data: inboxThreads } = api.mail.getNumThreads.useQuery({
        accountId,
        tab: "inbox"
    }, { enabled: !!accountId && !!tab, refetchInterval })

    const { data: draftsThreads } = api.mail.getNumThreads.useQuery({
        accountId,
        tab: "drafts"
    }, { enabled: !!accountId && !!tab, refetchInterval })

    const { data: sentThreads } = api.mail.getNumThreads.useQuery({
        accountId,
        tab: "sent"
    }, { enabled: !!accountId && !!tab, refetchInterval })

    const syncEmails = api.mail.syncEmails.useMutation({
        onSuccess: (data) => {
            if (data.count !== undefined) {
                toast.success(`Successfully synced ${data.count} emails!`)
            } else {
                toast.success(data.message || 'Sync started successfully!')
            }
            // Refetch thread counts
            setTimeout(() => {
                window.location.reload()
            }, 2000)
        },
        onError: (error) => {
            toast.error(error.message || 'Failed to sync emails')
        }
    })

    const syncSentEmails = api.mail.syncGmailSent.useMutation({
        onSuccess: (data) => {
            toast.success(`Successfully synced ${data.count} sent emails!`)
            // Refetch thread counts
            setTimeout(() => {
                window.location.reload()
            }, 1000)
        },
        onError: (error) => {
            toast.error(error.message || 'Failed to sync sent emails')
        }
    })

    return (
        <>
            <Nav
                isCollapsed={isCollapsed}
                links={[
                    {
                        title: "Inbox",
                        label: inboxThreads?.toString() || "0",
                        icon: Inbox,
                        variant: tab === "inbox" ? "default" : "ghost",
                    },
                    {
                        title: "Drafts",
                        label: draftsThreads?.toString() || "0",
                        icon: File,
                        variant: tab === "drafts" ? "default" : "ghost",
                    },
                    {
                        title: "Sent",
                        label: sentThreads?.toString() || "0",
                        icon: Send,
                        variant: tab === "sent" ? "default" : "ghost",
                    },
                ]}
            />
            <div className="px-3 py-2">
                <Button
                    onClick={() => {
                        if (accountId) {
                            syncEmails.mutate({ accountId })
                        } else {
                            toast.error('No account selected')
                        }
                    }}
                    disabled={syncEmails.isPending || !accountId}
                    variant="outline"
                    size="sm"
                    className="w-full"
                >
                    <RefreshCw className={`h-4 w-4 ${syncEmails.isPending ? 'animate-spin' : ''} ${isCollapsed ? '' : 'mr-2'}`} />
                    {!isCollapsed && (syncEmails.isPending ? 'Syncing...' : 'Sync Emails')}
                </Button>
            </div>
        </>
    )
}

export default SideBar