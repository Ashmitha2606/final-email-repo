'use client'
import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import { api } from "@/trpc/react"
import { Webhook } from "lucide-react"

import React from 'react'
import { useLocalStorage } from "usehooks-ts"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"

const WebhookDebugger = () => {
    const [accountId, setAccountId] = useLocalStorage('accountId', '')
    const { data: account } = api.mail.getMyAccount.useQuery({ accountId }, {
        enabled: !!accountId
    })
    const { data, isLoading, refetch } = api.webhooks.getWebhooks.useQuery({
        accountId
    }, {
        enabled: !!accountId
    })
    
    const isGmailAccount = account?.emailAddress?.endsWith('@gmail.com') || account?.provider === 'GMAIL_IMAP'

    const createWebhook = api.webhooks.createWebhook.useMutation()
    const deleteWebhook = api.webhooks.deleteWebhook.useMutation()

    const [newWebhookUrl, setNewWebhookUrl] = React.useState('')

    const handleCreateWebhook = async () => {
        toast.promise(
            createWebhook.mutateAsync({
                accountId,
                notificationUrl: newWebhookUrl
            }),
            {
                loading: 'Creating webhook...',
                success: () => {
                    setNewWebhookUrl('')
                    refetch()
                    return 'Webhook created!'
                },
                error: err => {
                    console.error(err)
                    return 'Error creating webhook'
                }
            }
        )
    }

    const handleDeleteWebhook = async (webhookId: string) => {
        toast.promise(
            deleteWebhook.mutateAsync({
                accountId,
                webhookId
            }),
            {
                loading: 'Deleting webhook...',
                success: () => {
                    refetch()
                    return 'Webhook deleted!'
                },
                error: 'Error deleting webhook'
            }
        )
    }

    const syncEmails = api.mail.syncEmails.useMutation()
    
    const handleManualSync = async () => {
        if (!accountId) {
            toast.error('No account selected')
            return
        }
        
        if (isGmailAccount) {
            // Use Gmail IMAP sync
            toast.promise(
                syncEmails.mutateAsync({ accountId }),
                {
                    loading: 'Syncing Gmail emails...',
                    success: (result) => `Synced ${result.count} emails! Refresh the page.`,
                    error: (err) => `Sync failed: ${err.message}`
                }
            )
        } else {
            // Use Aurinko sync
            toast.promise(
                fetch('/api/initial-sync', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ accountId, userId: 'manual-sync' })
                }).then(res => res.json()),
                {
                    loading: 'Syncing emails...',
                    success: 'Emails synced! Refresh the page.',
                    error: 'Sync failed'
                }
            )
        }
    }

    return (
        <Dialog>
            <DialogTrigger asChild>
                <Button>
                    <Webhook className="size-4 mr-1" />
                    Debug Webhooks
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Webhook Debugger</DialogTitle>
                    <DialogDescription>
                        {isGmailAccount ? (
                            <div className="mb-4 p-4 rounded-md bg-blue-50">
                                <div className="mb-2">
                                    <span className="font-semibold text-blue-800">Gmail IMAP Account</span>
                                </div>
                                <div className="text-sm text-blue-600">
                                    Gmail IMAP accounts don't use webhooks for real-time sync. 
                                    Use the manual sync button or the sync button in the sidebar to update emails.
                                </div>
                            </div>
                        ) : (
                            <>
                                {data?.records?.map(record => (
                            <div key={record.id} className="mb-4 p-4 rounded-md bg-slate-100">
                                <div className="mb-2">
                                    <span className="font-semibold">Resource:</span> {record.resource}
                                </div>
                                <div className="mb-2">
                                    <span className="font-semibold">URL:</span> {record.notificationUrl}
                                </div>
                                <div className="mb-2">
                                    <span className="font-semibold">Status:</span> {record.active ? (
                                        <span className="text-green-600">Active</span>
                                    ) : (
                                        <span className="text-red-600">Inactive</span>
                                    )}
                                </div>
                                {record.failSince && (
                                    <div className="mb-2">
                                        <span className="font-semibold">Failing since:</span> {record.failSince}
                                    </div>
                                )}
                                {record.failDescription && (
                                    <div className="mb-2">
                                        <span className="font-semibold">Fail reason:</span> {record.failDescription}
                                    </div>
                                )}
                                <Button
                                    variant="destructive"
                                    size="sm"
                                    onClick={() => handleDeleteWebhook(record.id.toString())}
                                >
                                    Delete
                                </Button>
                            </div>
                        ))}
                        {!isGmailAccount && (
                            <div className="mt-4">
                                <Input
                                    type="text"
                                    placeholder="Enter webhook URL"
                                    value={newWebhookUrl}
                                    onChange={(e) => setNewWebhookUrl(e.target.value)}
                                />
                                <Button
                                    className="mt-2"
                                    onClick={handleCreateWebhook}
                                    disabled={!newWebhookUrl}
                                >
                                    Create Webhook
                                </Button>
                            </div>
                        )}
                        </>
                        )}
                        <div className="mt-4">
                            <Button
                                onClick={handleManualSync}
                                variant="outline"
                                className="w-full"
                            >
                                Manual Sync
                            </Button>
                        </div>
                    </DialogDescription>
                </DialogHeader>
            </DialogContent>
        </Dialog>
    )
}

export default WebhookDebugger