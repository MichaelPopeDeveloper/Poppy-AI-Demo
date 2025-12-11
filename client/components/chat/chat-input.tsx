'use client'

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { ArrowUp, Square, Mic, MicOff } from "lucide-react"
import TextareaAutosize from "react-textarea-autosize"
import { useState, useRef, useEffect, KeyboardEvent } from "react"
import { useSpeechRecognition } from "@/hooks/use-speech-recognition"

interface ChatInputProps {
  onSubmit: (message: string) => void
  isLoading?: boolean
  onStop?: () => void
  placeholder?: string
  className?: string
}

export function ChatInput({
  onSubmit,
  isLoading = false,
  onStop,
  placeholder = "Ask anything...",
  className,
}: ChatInputProps) {
  const [input, setInput] = useState("")
  const [isComposing, setIsComposing] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const {
    isListening,
    isSupported: isSpeechSupported,
    transcript,
    interimTranscript,
    startListening,
    stopListening,
    resetTranscript,
  } = useSpeechRecognition({
    continuous: true,
    interimResults: true,
  })

  useEffect(() => {
    textareaRef.current?.focus()
  }, [])

  // Update input when speech is recognized
  useEffect(() => {
    if (transcript) {
      setInput(prev => prev + transcript)
      resetTranscript()
    }
  }, [transcript, resetTranscript])

  const handleSubmit = () => {
    if (input.trim() && !isLoading) {
      onSubmit(input.trim())
      setInput("")
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !isComposing) {
      e.preventDefault()
      handleSubmit()
    }
  }

  const toggleListening = () => {
    if (isListening) {
      stopListening()
    } else {
      startListening()
    }
  }

  // Display value includes interim results while listening
  const displayValue = isListening && interimTranscript
    ? input + interimTranscript
    : input

  return (
    <div className={cn("relative", className)}>
      <div className={cn(
        "relative flex items-end rounded-3xl border bg-background shadow-sm transition-colors",
        isListening ? "border-red-500 ring-2 ring-red-500/20" : "border-input"
      )}>
        <TextareaAutosize
          ref={textareaRef}
          value={displayValue}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          onCompositionStart={() => setIsComposing(true)}
          onCompositionEnd={() => setIsComposing(false)}
          placeholder={isListening ? "Listening..." : placeholder}
          disabled={isLoading}
          minRows={1}
          maxRows={5}
          className="flex-1 resize-none bg-transparent px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        />
        <div className="flex items-center gap-1 p-2">
          {/* Microphone button */}
          {isSpeechSupported && !isLoading && (
            <Button
              type="button"
              size="icon"
              variant={isListening ? "destructive" : "ghost"}
              className={cn(
                "h-8 w-8 rounded-full transition-all",
                isListening && "animate-pulse"
              )}
              onClick={toggleListening}
              title={isListening ? "Stop listening" : "Start voice input"}
            >
              {isListening ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </Button>
          )}

          {/* Submit/Stop button */}
          {isLoading ? (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8 rounded-full"
              onClick={onStop}
            >
              <Square className="h-4 w-4 fill-current" />
            </Button>
          ) : (
            <Button
              type="button"
              size="icon"
              className="h-8 w-8 rounded-full"
              disabled={!input.trim()}
              onClick={handleSubmit}
            >
              <ArrowUp className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
