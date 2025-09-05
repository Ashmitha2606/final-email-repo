"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useState } from "react"
import { toast } from "sonner"
import { api } from "@/trpc/react"
import { Mail, Eye, EyeOff, ExternalLink } from "lucide-react"

interface GmailSetupDialogProps {
  children: React.ReactNode
}

export function GmailSetupDialog({ children }: GmailSetupDialogProps) {
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState("")
  const [appPassword, setAppPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const addGmailAccount = api.mail.addGmailAccount.useMutation({
    onSuccess: (data) => {
      toast.success(data.message || "Gmail account added successfully!")
      setOpen(false)
      setEmail("")
      setAppPassword("")
      // Refresh the page to update account list
      setTimeout(() => {
        window.location.reload()
      }, 1500)
    },
    onError: (error) => {
      toast.error(error.message || "Failed to add Gmail account")
    }
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!email || !appPassword) {
      toast.error("Please fill in all fields")
      return
    }

    if (!email.includes("@gmail.com")) {
      toast.error("Please enter a valid Gmail address")
      return
    }

    const cleanPassword = appPassword.replace(/\s/g, '')
    if (cleanPassword.length !== 16) {
      toast.error("App password should be 16 characters long (spaces are automatically removed)")
      return
    }

    setIsLoading(true)
    try {
      await addGmailAccount.mutateAsync({
        email,
        appPassword: cleanPassword
      })
    } finally {
      setIsLoading(false)
    }
  }

  const openAppPasswordsPage = () => {
    window.open("https://myaccount.google.com/apppasswords", "_blank")
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {children}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            Add Gmail Account
          </DialogTitle>
          <DialogDescription>
            Connect your Gmail account using an App Password for secure access.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4">
          <div className="bg-blue-50 dark:bg-blue-950 p-4 rounded-lg border border-blue-200 dark:border-blue-800">
            <h4 className="font-medium text-blue-900 dark:text-blue-100 mb-2">
              Need an App Password?
            </h4>
            <p className="text-sm text-blue-700 dark:text-blue-300 mb-3">
              You'll need to generate a Gmail App Password first. Make sure 2-Step Verification is enabled on your Google account.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={openAppPasswordsPage}
              className="text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700"
            >
              <ExternalLink className="h-4 w-4 mr-2" />
              Generate App Password
            </Button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Gmail Address</Label>
              <Input
                id="email"
                type="email"
                placeholder="your.email@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="appPassword">App Password</Label>
              <div className="relative">
                <Input
                  id="appPassword"
                  type={showPassword ? "text" : "password"}
                  placeholder="abcd efgh ijkl mnop"
                  value={appPassword}
                  onChange={(e) => setAppPassword(e.target.value)}
                  className="pr-10"
                  maxLength={19}
                  required
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Enter the 16-character app password (spaces will be removed automatically) - {appPassword.replace(/\s/g, '').length}/16 characters
              </p>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={isLoading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isLoading}>
                {isLoading ? "Adding Account & Syncing Emails..." : "Add Account"}
              </Button>
            </DialogFooter>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  )
}