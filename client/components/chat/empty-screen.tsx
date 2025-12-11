'use client'

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { FileText, Search, Sparkles, ArrowRight } from "lucide-react"

interface EmptyScreenProps {
  onExampleClick?: (example: string) => void
  className?: string
}

const examples = [
  {
    icon: FileText,
    title: "List my Google Docs",
    description: "Show recent documents",
  },
  {
    icon: Search,
    title: "Search for meeting notes",
    description: "Find specific documents",
  },
  {
    icon: Sparkles,
    title: "Create a new document",
    description: "Start from scratch",
  },
]

export function EmptyScreen({ onExampleClick, className }: EmptyScreenProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center py-12", className)}>
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 mb-6">
        <Sparkles className="h-8 w-8 text-primary" />
      </div>
      <h1 className="text-2xl font-semibold mb-2">Welcome to Poppy</h1>
      <p className="text-muted-foreground text-center mb-8 max-w-md">
        Your AI assistant for Google Docs. Ask me to find, read, create, or edit your documents.
      </p>
      <div className="grid gap-3 w-full max-w-md">
        {examples.map((example) => (
          <Button
            key={example.title}
            variant="outline"
            className="justify-start h-auto py-3 px-4 group"
            onClick={() => onExampleClick?.(example.title)}
          >
            <example.icon className="h-5 w-5 mr-3 text-muted-foreground" />
            <div className="flex-1 text-left">
              <p className="font-medium">{example.title}</p>
              <p className="text-xs text-muted-foreground">{example.description}</p>
            </div>
            <ArrowRight className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-opacity" />
          </Button>
        ))}
      </div>
    </div>
  )
}
