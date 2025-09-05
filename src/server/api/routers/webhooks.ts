import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "../trpc";
import { authoriseAccountAccess } from "./mail";
import Account from "@/lib/account";

export const webhooksRouter = createTRPCRouter({
    getWebhooks: protectedProcedure.input(z.object({
        accountId: z.string()
    })).query(async ({ ctx, input }) => {
        const acc = await authoriseAccountAccess(input.accountId, ctx.auth.userId)
        
        // Gmail IMAP accounts don't use webhooks
        if (acc.provider === 'GMAIL_IMAP' || acc.emailAddress.endsWith('@gmail.com')) {
            return { records: [] }
        }
        
        const account = new Account(acc.token)
        return await account.getWebhooks()
    }),
    createWebhook: protectedProcedure.input(z.object({
        accountId: z.string(),
        notificationUrl: z.string()
    })).mutation(async ({ ctx, input }) => {
        const acc = await authoriseAccountAccess(input.accountId, ctx.auth.userId)
        
        // Gmail IMAP accounts don't support webhooks
        if (acc.provider === 'GMAIL_IMAP' || acc.emailAddress.endsWith('@gmail.com')) {
            throw new Error('Gmail IMAP accounts do not support webhooks. Use manual sync instead.')
        }
        
        const account = new Account(acc.token)
        return await account.createWebhook('/email/messages', input.notificationUrl)
    }),
    deleteWebhook: protectedProcedure.input(z.object({
        accountId: z.string(),
        webhookId: z.string()
    })).mutation(async ({ ctx, input }) => {
        const acc = await authoriseAccountAccess(input.accountId, ctx.auth.userId)
        
        // Gmail IMAP accounts don't support webhooks
        if (acc.provider === 'GMAIL_IMAP' || acc.emailAddress.endsWith('@gmail.com')) {
            throw new Error('Gmail IMAP accounts do not support webhooks.')
        }
        
        const account = new Account(acc.token)
        return await account.deleteWebhook(input.webhookId)
    })
})