import { z } from "zod";
import { createTRPCRouter, protectedProcedure, publicProcedure } from "../trpc";
import Account from "@/lib/account";
import { syncEmailsToDatabase } from "@/lib/sync-to-db";
import { db } from "@/server/db";
import { getEmailDetails } from "@/lib/aurinko";
import type { Prisma } from "@prisma/client";
import { emailAddressSchema } from "@/lib/types";
import { FREE_CREDITS_PER_DAY } from "@/app/constants";
import { createImapConnection } from "@/lib/imap-connection";
import { sendEmailViaGmailSMTP } from "@/lib/gmail-smtp";
import { GmailImapService } from "@/lib/gmail-imap";

export const authoriseAccountAccess = async (accountId: string, userId: string) => {
    const account = await db.account.findFirst({
        where: {
            id: accountId,
            userId: userId,
        },
        select: {
            id: true, emailAddress: true, name: true, token: true
        }
    })
    if (!account) throw new Error("Invalid token")
    return account
}

const inboxFilter = (accountId: string): Prisma.ThreadWhereInput => ({
    accountId,
    inboxStatus: true
})

const sentFilter = (accountId: string): Prisma.ThreadWhereInput => ({
    accountId,
    sentStatus: true
})

const draftFilter = (accountId: string): Prisma.ThreadWhereInput => ({
    accountId,
    draftStatus: true
})

export const mailRouter = createTRPCRouter({
    getAccounts: protectedProcedure.query(async ({ ctx }) => {
        return await ctx.db.account.findMany({
            where: {
                userId: ctx.auth.userId,
            }, select: {
                id: true, emailAddress: true, name: true
            }
        })
    }),
    getNumThreads: protectedProcedure.input(z.object({
        accountId: z.string(),
        tab: z.string()
    })).query(async ({ ctx, input }) => {
        const account = await authoriseAccountAccess(input.accountId, ctx.auth.userId)
        
        console.log('getNumThreads - Account info:', {
            id: account.id,
            email: account.emailAddress,
            provider: account.provider,
            isGmail: account.emailAddress.endsWith('@gmail.com'),
            isGmailImap: account.provider === 'GMAIL_IMAP'
        })
        
        // For Gmail accounts, fix provider if needed and count from database
        if (account.emailAddress.endsWith('@gmail.com')) {
            if (account.provider !== 'GMAIL_IMAP') {
                console.log('Fixing Gmail account provider...')
                await ctx.db.account.update({
                    where: { id: account.id },
                    data: { provider: 'GMAIL_IMAP' }
                })
            }
            console.log('Counting threads for Gmail IMAP account')
        }
        
        let filter: Prisma.ThreadWhereInput = {}
        if (input.tab === "inbox") {
            filter = inboxFilter(account.id)
        } else if (input.tab === "sent") {
            filter = sentFilter(account.id)
        } else if (input.tab === "drafts") {
            filter = draftFilter(account.id)
        }
        return await ctx.db.thread.count({
            where: filter
        })
    }),
    getThreads: protectedProcedure.input(z.object({
        accountId: z.string(),
        tab: z.string(),
        done: z.boolean()
    })).query(async ({ ctx, input }) => {
        const account = await authoriseAccountAccess(input.accountId, ctx.auth.userId)

        console.log('getThreads - Account info:', {
            id: account.id,
            email: account.emailAddress,
            provider: account.provider,
            isGmail: account.emailAddress.endsWith('@gmail.com'),
            isGmailImap: account.provider === 'GMAIL_IMAP'
        })

        // For Gmail accounts, fix provider if needed and get threads from database
        if (account.emailAddress.endsWith('@gmail.com')) {
            if (account.provider !== 'GMAIL_IMAP') {
                console.log('Fixing Gmail account provider...')
                await ctx.db.account.update({
                    where: { id: account.id },
                    data: { provider: 'GMAIL_IMAP' }
                })
            }
            console.log('Getting threads for Gmail IMAP account from database')
        }

        let filter: Prisma.ThreadWhereInput = {}
        if (input.tab === "inbox") {
            filter = inboxFilter(account.id)
        } else if (input.tab === "sent") {
            filter = sentFilter(account.id)
        } else if (input.tab === "drafts") {
            filter = draftFilter(account.id)
        }

        filter.done = {
            equals: input.done
        }

        const threads = await ctx.db.thread.findMany({
            where: filter,
            include: {
                emails: {
                    orderBy: {
                        sentAt: "asc"
                    },
                    select: {
                        from: {
                            select: {
                                name: true,
                                address: true
                            }
                        },
                        body: true,
                        bodySnippet: true,
                        emailLabel: true,
                        subject: true,
                        sysLabels: true,
                        id: true,
                        sentAt: true
                    }
                }
            },
            take: 15,
            orderBy: {
                lastMessageDate: "desc"
            }
        })
        
        // Debug: Log the first thread's email data
        if (threads.length > 0 && threads[0].emails.length > 0) {
            console.log('Sample email from database:', {
                subject: threads[0].emails[0].subject,
                from: threads[0].emails[0].from,
                hasFrom: !!threads[0].emails[0].from,
                fromName: threads[0].emails[0].from?.name,
                fromAddress: threads[0].emails[0].from?.address
            });
        }
        return threads
    }),

    getThreadById: protectedProcedure.input(z.object({
        accountId: z.string(),
        threadId: z.string()
    })).query(async ({ ctx, input }) => {
        const account = await authoriseAccountAccess(input.accountId, ctx.auth.userId)
        return await ctx.db.thread.findUnique({
            where: { id: input.threadId },
            include: {
                emails: {
                    orderBy: {
                        sentAt: "asc"
                    },
                    select: {
                        from: true,
                        body: true,
                        subject: true,
                        bodySnippet: true,
                        emailLabel: true,
                        sysLabels: true,
                        id: true,
                        sentAt: true
                    }
                }
            },
        })
    }),

    getReplyDetails: protectedProcedure.input(z.object({
        accountId: z.string(),
        threadId: z.string(),
        replyType: z.enum(['reply', 'replyAll'])
    })).query(async ({ ctx, input }) => {
        const account = await authoriseAccountAccess(input.accountId, ctx.auth.userId)

        const thread = await ctx.db.thread.findUnique({
            where: { id: input.threadId },
            include: {
                emails: {
                    orderBy: { sentAt: 'asc' },
                    select: {
                        from: true,
                        to: true,
                        cc: true,
                        bcc: true,
                        sentAt: true,
                        subject: true,
                        internetMessageId: true,
                    },
                },
            },
        });

        if (!thread || thread.emails.length === 0) {
            throw new Error("Thread not found or empty");
        }

        const lastExternalEmail = thread.emails
            .reverse()
            .find(email => email.from.id !== account.id);

        if (!lastExternalEmail) {
            throw new Error("No external email found in thread");
        }

        const allRecipients = new Set([
            ...thread.emails.flatMap(e => [e.from, ...e.to, ...e.cc]),
        ]);

        if (input.replyType === 'reply') {
            return {
                to: [lastExternalEmail.from],
                cc: [],
                from: { name: account.name, address: account.emailAddress },
                subject: `${lastExternalEmail.subject}`,
                id: lastExternalEmail.internetMessageId
            };
        } else if (input.replyType === 'replyAll') {
            return {
                to: [lastExternalEmail.from, ...lastExternalEmail.to.filter(addr => addr.id !== account.id)],
                cc: lastExternalEmail.cc.filter(addr => addr.id !== account.id),
                from: { name: account.name, address: account.emailAddress },
                subject: `${lastExternalEmail.subject}`,
                id: lastExternalEmail.internetMessageId
            };
        }
    }),

    syncEmails: protectedProcedure.input(z.object({
        accountId: z.string()
    })).mutation(async ({ ctx, input }) => {
        const account = await authoriseAccountAccess(input.accountId, ctx.auth.userId)
        if (!account) throw new Error("Invalid token")
        
        // Use Gmail IMAP sync for Gmail accounts
        if (account.emailAddress.endsWith('@gmail.com')) {
            // Fix provider if needed
            if (account.provider !== 'GMAIL_IMAP') {
                console.log('Fixing Gmail account provider...')
                await ctx.db.account.update({
                    where: { id: account.id },
                    data: { provider: 'GMAIL_IMAP' }
                })
            }
            console.log('Starting Gmail IMAP sync...')
            const gmailService = new GmailImapService({
                email: account.emailAddress,
                appPassword: account.token
            })
            
            const result = await gmailService.syncEmails(account.id)
            console.log(`Gmail sync completed: ${result.count} emails synced`)
            return { success: true, message: `Synced ${result.count} emails`, count: result.count }
        }
        
        // Use Aurinko API for other accounts
        const acc = new Account(account.token)
        acc.syncEmails()
        return { success: true, message: 'Sync started' }
    }),
    setUndone: protectedProcedure.input(z.object({
        threadId: z.string().optional(),
        threadIds: z.array(z.string()).optional(),
        accountId: z.string()
    })).mutation(async ({ ctx, input }) => {
        const account = await authoriseAccountAccess(input.accountId, ctx.auth.userId)
        if (!account) throw new Error("Invalid token")
        if (input.threadId) {
            await ctx.db.thread.update({
                where: {
                    id: input.threadId
                },
                data: {
                    done: false
                }
            })
        }
        if (input.threadIds) {
            await ctx.db.thread.updateMany({
                where: {
                    id: {
                        in: input.threadIds
                    }
                },
                data: {
                    done: false
                }
            })
        }
    }),
    setDone: protectedProcedure.input(z.object({
        threadId: z.string().optional(),
        threadIds: z.array(z.string()).optional(),
        accountId: z.string()
    })).mutation(async ({ ctx, input }) => {
        if (!input.threadId && !input.threadIds) throw new Error("No threadId or threadIds provided")
        const account = await authoriseAccountAccess(input.accountId, ctx.auth.userId)
        if (!account) throw new Error("Invalid token")
        if (input.threadId) {
            await ctx.db.thread.update({
                where: {
                    id: input.threadId
                },
                data: {
                    done: true
                }
            })
        }
        if (input.threadIds) {
            await ctx.db.thread.updateMany({
                where: {
                    id: {
                        in: input.threadIds
                    }
                },
                data: {
                    done: true
                }
            })
        }
    }),
    getEmailDetails: protectedProcedure.input(z.object({
        emailId: z.string(),
        accountId: z.string()
    })).query(async ({ ctx, input }) => {
        const account = await authoriseAccountAccess(input.accountId, ctx.auth.userId)
        return await getEmailDetails(account.token, input.emailId)
    }),
    sendEmail: protectedProcedure.input(z.object({
        accountId: z.string(),
        body: z.string(),
        subject: z.string(),
        from: emailAddressSchema,
        to: z.array(emailAddressSchema),
        cc: z.array(emailAddressSchema).optional(),
        bcc: z.array(emailAddressSchema).optional(),
        replyTo: emailAddressSchema,
        inReplyTo: z.string().optional(),
        threadId: z.string().optional(),
    })).mutation(async ({ ctx, input }) => {
        const acc = await authoriseAccountAccess(input.accountId, ctx.auth.userId)
        
        // Check if this is a Gmail account (using app password)
        if (acc.emailAddress.endsWith('@gmail.com')) {
            // Fix provider if needed
            if (acc.provider !== 'GMAIL_IMAP') {
                console.log('Fixing Gmail account provider for sending...')
                await ctx.db.account.update({
                    where: { id: acc.id },
                    data: { provider: 'GMAIL_IMAP' }
                })
            }
            // Use Gmail SMTP for sending
            console.log('Sending via Gmail SMTP')
            await sendEmailViaGmailSMTP(acc.emailAddress, acc.token, {
                from: input.from,
                to: input.to,
                cc: input.cc,
                bcc: input.bcc,
                subject: input.subject,
                body: input.body,
                replyTo: input.replyTo,
                inReplyTo: input.inReplyTo,
            })
        } else {
            // Use Aurinko API for other accounts
            const account = new Account(acc.token)
            console.log('Sending via Aurinko API')
            await account.sendEmail({
                body: input.body,
                subject: input.subject,
                threadId: input.threadId,
                to: input.to,
                bcc: input.bcc,
                cc: input.cc,
                replyTo: input.replyTo,
                from: input.from,
                inReplyTo: input.inReplyTo,
            })
        }
    }),
    getEmailSuggestions: protectedProcedure.input(z.object({
        accountId: z.string(),
        query: z.string(),
    })).query(async ({ ctx, input }) => {
        const account = await authoriseAccountAccess(input.accountId, ctx.auth.userId)
        return await ctx.db.emailAddress.findMany({
            where: {
                accountId: input.accountId,
                OR: [
                    {
                        address: {
                            contains: input.query,
                            mode: 'insensitive',
                        },
                    },
                    {
                        name: {
                            contains: input.query,
                            mode: 'insensitive',
                        },
                    },
                ],
            },
            select: {
                address: true,
                name: true,
            },
            take: 10,
        })
    }),
    getMyAccount: protectedProcedure.input(z.object({
        accountId: z.string()
    })).query(async ({ ctx, input }) => {
        const account = await authoriseAccountAccess(input.accountId, ctx.auth.userId)
        return account
    }),
    getChatbotInteraction: protectedProcedure.query(async ({ ctx }) => {
        const chatbotInteraction = await ctx.db.chatbotInteraction.findUnique({
            where: {
                day: new Date().toDateString(),
                userId: ctx.auth.userId
            }, select: { count: true }
        })
        const remainingCredits = FREE_CREDITS_PER_DAY - (chatbotInteraction?.count || 0)
        return {
            remainingCredits
        }
    }),

    addGmailAccount: protectedProcedure.input(z.object({
        email: z.string().email(),
        appPassword: z.string().min(16).max(16)
    })).mutation(async ({ ctx, input }) => {
        // Validate Gmail address
        if (!input.email.endsWith('@gmail.com')) {
            throw new Error('Only Gmail addresses are supported')
        }

        // Check if account already exists by email or token
        const existingAccount = await ctx.db.account.findFirst({
            where: {
                OR: [
                    {
                        emailAddress: input.email,
                        userId: ctx.auth.userId
                    },
                    {
                        token: input.appPassword
                    }
                ]
            }
        })

        if (existingAccount) {
            if (existingAccount.emailAddress === input.email) {
                throw new Error('This Gmail account is already connected')
            } else {
                throw new Error('This app password is already in use by another account')
            }
        }

        // Test IMAP connection
        try {
            await createImapConnection({
                email: input.email,
                password: input.appPassword,
                host: 'imap.gmail.com',
                port: 993,
                secure: true
            })
        } catch (error) {
            console.error('IMAP connection failed:', error)
            throw new Error('Failed to connect to Gmail. Please check your email and app password.')
        }

        // Create account in database
        const account = await ctx.db.account.create({
            data: {
                userId: ctx.auth.userId,
                emailAddress: input.email,
                name: input.email.split('@')[0] || 'Gmail User',
                token: input.appPassword, // Store app password as token
                provider: 'GMAIL_IMAP'
            }
        })

        // Start initial Gmail IMAP sync
        console.log('Gmail IMAP account created successfully - starting initial sync...')
        try {
            const gmailService = new GmailImapService({
                email: input.email,
                appPassword: input.appPassword
            })
            
            const syncResult = await gmailService.syncEmails(account.id)
            console.log(`Initial sync completed: ${syncResult.count} emails synced`)
            
            return { 
                success: true, 
                accountId: account.id, 
                message: `Account created and ${syncResult.count} emails synced!` 
            }
        } catch (error) {
            console.error('Initial sync failed:', error)
            // Don't throw error here, account is created successfully
            return { 
                success: true, 
                accountId: account.id, 
                message: 'Account created successfully, but initial sync failed. You can sync manually.' 
            }
        }
    }),

    deleteAccount: protectedProcedure.input(z.object({
        accountId: z.string()
    })).mutation(async ({ ctx, input }) => {
        const account = await authoriseAccountAccess(input.accountId, ctx.auth.userId)
        
        // Delete all related data first
        await ctx.db.thread.deleteMany({
            where: { accountId: input.accountId }
        })
        
        await ctx.db.emailAddress.deleteMany({
            where: { accountId: input.accountId }
        })
        
        // Delete the account
        await ctx.db.account.delete({
            where: { id: input.accountId }
        })
        
        return { success: true }
    }),

    fixGmailAccount: protectedProcedure.input(z.object({
        accountId: z.string()
    })).mutation(async ({ ctx, input }) => {
        const account = await authoriseAccountAccess(input.accountId, ctx.auth.userId)
        
        // Update the account to have the correct provider if it's a Gmail account
        if (account.emailAddress.endsWith('@gmail.com')) {
            await ctx.db.account.update({
                where: { id: input.accountId },
                data: { provider: 'GMAIL_IMAP' }
            })
            return { success: true, message: 'Account updated to Gmail IMAP' }
        }
        
        return { success: false, message: 'Not a Gmail account' }
    }),

    // Test Gmail IMAP connection
    testGmailConnection: protectedProcedure.input(z.object({
        accountId: z.string()
    })).mutation(async ({ ctx, input }) => {
        const account = await authoriseAccountAccess(input.accountId, ctx.auth.userId)
        
        if (!account.emailAddress.endsWith('@gmail.com') || account.provider !== 'GMAIL_IMAP') {
            throw new Error('Not a Gmail IMAP account')
        }
        
        try {
            console.log('Testing Gmail IMAP connection...')
            const gmailService = new GmailImapService({
                email: account.emailAddress,
                appPassword: account.token
            })
            
            // Just test the connection without full sync
            const result = await gmailService.syncEmails(account.id)
            console.log('Gmail IMAP test result:', result)
            
            return { 
                success: true, 
                message: `Connection successful! Synced ${result.count} emails`,
                count: result.count
            }
        } catch (error) {
            console.error('Gmail IMAP test failed:', error)
            throw new Error(`Gmail IMAP connection failed: ${error instanceof Error ? error.message : 'Unknown error'}`)
        }
    }),

    // Emergency fix for the problematic account
    emergencyFixAccount: protectedProcedure.mutation(async ({ ctx }) => {
        // Find and fix the problematic account
        const account = await ctx.db.account.findFirst({
            where: {
                id: 'cmeu802h20001a6xc1t3c7lcl',
                userId: ctx.auth.userId
            }
        })
        
        if (!account) {
            throw new Error('Account not found')
        }
        
        // Update to Gmail IMAP provider
        await ctx.db.account.update({
            where: { id: 'cmeu802h20001a6xc1t3c7lcl' },
            data: { provider: 'GMAIL_IMAP' }
        })
        
        return { 
            success: true, 
            message: `Fixed account ${account.emailAddress}`,
            accountInfo: {
                id: account.id,
                email: account.emailAddress,
                provider: account.provider,
                newProvider: 'GMAIL_IMAP'
            }
        }
    }),
});