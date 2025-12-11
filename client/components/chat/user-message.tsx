'use client'

import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { User } from "lucide-react"

interface UserMessageProps {
  content: string
  className?: string
}

export function UserMessage({ content, className }: UserMessageProps) {
  return (
    <div className={cn("flex gap-3 py-4", className)}>
      <Avatar className="h-8 w-8 border">
        <AvatarFallback className="bg-primary text-primary-foreground">
          <User className="h-4 w-4" />
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 space-y-1">
        <p className="text-sm font-medium">You</p>
        <p className="text-sm text-foreground">{content}</p>
      </div>
    </div>
  )
}
