'use server'
import axios from 'axios'
import type { EmailMessage } from './types';
import { auth } from '@clerk/nextjs/server';
// Removed Stripe dependency
import { db } from '@/server/db';
import { FREE_ACCOUNTS_PER_USER } from '@/app/constants';

export const getAurinkoAuthorizationUrl = async (serviceType: 'Google' | 'Office365' | 'IMAP') => {
    const { userId } = await auth()
    if (!userId) throw new Error('User not found')

    // Try to find the user, create if doesn't exist (handles race condition with webhook)
    let user = await db.user.findUnique({
        where: {
            id: userId
        }, select: { role: true }
    })

    if (!user) {
        // Create user with default values if they don't exist
        user = await db.user.create({
            data: {
                id: userId,
                emailAddress: '', // Will be updated by webhook later
                firstName: '',
                lastName: '',
                imageUrl: '',
                role: 'user'
            },
            select: { role: true }
        })
    }

    const accounts = await db.account.count({
        where: { userId }
    })

    // Simple account limit check (can be expanded later)
    if (user.role === 'user' && accounts >= FREE_ACCOUNTS_PER_USER) {
        throw new Error('You have reached the maximum number of accounts allowed')
    }


    const params = new URLSearchParams({
        clientId: process.env.AURINKO_CLIENT_ID as string,
        serviceType: serviceType === 'Google' ? 'Google' : serviceType, // Use IMAP for Google if needed
        scopes: 'Mail.Read Mail.ReadWrite Mail.Send Mail.Drafts Mail.All',
        responseType: 'code',
        returnUrl: `${process.env.NEXT_PUBLIC_URL}/api/aurinko/callback`,
    });

    return `https://api.aurinko.io/v1/auth/authorize?${params.toString()}`;
};


export const getAurinkoToken = async (code: string) => {
    try {
        const response = await axios.post(`https://api.aurinko.io/v1/auth/token/${code}`,
            {},
            {
                auth: {
                    username: process.env.AURINKO_CLIENT_ID as string,
                    password: process.env.AURINKO_CLIENT_SECRET as string,
                }
            }
        );

        return response.data as {
            accountId: number,
            accessToken: string,
            userId: string,
            userSession: string
        }
    } catch (error) {
        if (axios.isAxiosError(error)) {
            console.error('Error fetching Aurinko token:', error.response?.data);
        } else {
            console.error('Unexpected error fetching Aurinko token:', error);
        }
    }
}

export const getAccountDetails = async (accessToken: string) => {
    try {
        const response = await axios.get('https://api.aurinko.io/v1/account', {
            headers: {
                'Authorization': `Bearer ${accessToken}`
            }
        });
        return response.data as {
            email: string,
            name: string
        };
    } catch (error) {
        if (axios.isAxiosError(error)) {
            console.error('Error fetching account details:', error.response?.data);
        } else {
            console.error('Unexpected error fetching account details:', error);
        }
        throw error;
    }
}

export const getEmailDetails = async (accessToken: string, emailId: string) => {
    try {
        const response = await axios.get<EmailMessage>(`https://api.aurinko.io/v1/email/messages/${emailId}`, {
            params: {
                loadInlines: true
            },
            headers: {
                'Authorization': `Bearer ${accessToken}`
            }
        });
        return response.data
    } catch (error) {
        if (axios.isAxiosError(error)) {
            console.error('Error fetching email details:', error.response?.data);
        } else {
            console.error('Unexpected error fetching email details:', error);
        }
        throw error;
    }
}