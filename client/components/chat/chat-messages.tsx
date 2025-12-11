'use client'

import { cn } from "@/lib/utils"
import { UserMessage } from "./user-message"
import { AssistantMessage } from "./assistant-message"
import { Spinner } from "@/components/ui/spinner"
import { useEffect, useRef } from "react"

interface Message {
  id: string
  role: 'user' | 'assistant' | 'system'
  parts: Array<{ type: string; text?: string }>
}

interface ChatMessagesProps {
  messages: Message[]
  isLoading?: boolean
  className?: string
}

export function ChatMessages({ messages, isLoading, className }: ChatMessagesProps) {
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, isLoading])

  const getMessageText = (message: Message): string => {
    return message.parts
      .filter((p) => p.type === 'text')
      .map((p) => p.text)
      .join('')
  }

  if (messages.length === 0) {
    return null
  }

  return (
    <div className={cn("flex flex-col divide-y", className)}>
      {messages.map((message) => (
        <div key={message.id}>
          {message.role === 'user' ? (
            <UserMessage content={getMessageText(message)} />
          ) : message.role === 'assistant' ? (
            <AssistantMessage content={getMessageText(message)} />
          ) : null}
        </div>
      ))}
      {isLoading && (
        <div className="flex gap-3 py-4">
          <Spinner size="sm" />
          <span className="text-sm text-muted-foreground">Thinking...</span>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  )
}
