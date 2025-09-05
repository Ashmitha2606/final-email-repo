'use client'
import { motion } from 'framer-motion'
import React from 'react'
import { api } from '@/trpc/react'
import { FREE_CREDITS_PER_DAY } from '@/app/constants'

const PremiumBanner = () => {
    const { data: chatbotInteraction } = api.mail.getChatbotInteraction.useQuery()
    const remainingCredits = chatbotInteraction?.remainingCredits || 0

    return (
        <motion.div layout className="bg-gray-900 relative p-4 rounded-lg border overflow-hidden flex flex-col md:flex-row gap-4">
            <img src='/bot.webp' className='md:absolute md:-bottom-6 md:-right-10 h-[180px] w-auto' />
            <div>
                <div className="flex items-center gap-2">
                    <h1 className='text-white text-xl font-semibold'>AI Assistant</h1>
                    <p className='text-gray-400 text-sm md:max-w-[calc(100%-0px)]'>{remainingCredits} / {FREE_CREDITS_PER_DAY} messages remaining</p>
                </div>
                <div className="h-4"></div>
                <p className='text-gray-400 text-sm md:max-w-[calc(100%-150px)]'>Ask questions about your emails using AI</p>
            </div>
        </motion.div>
    )
}

export default PremiumBanner