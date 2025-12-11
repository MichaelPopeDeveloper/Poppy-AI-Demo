'use client'

import { useChat } from '@ai-sdk/react'
import { useState, useRef, useEffect, useCallback, useMemo } from "react"
import { DefaultChatTransport } from "ai"
import { ChatMessages } from "@/components/chat/chat-messages"
import { ChatInput } from "@/components/chat/chat-input"
import { EmptyScreen } from "@/components/chat/empty-screen"
import { ChatSidebar } from "@/components/chat/chat-sidebar"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Volume2, VolumeX, FileText, FileX, Mic, MicOff } from "lucide-react"
import { useSpeechRecognition } from "@/hooks/use-speech-recognition"
import { useAudioQueue } from "@/hooks/use-audio-queue"
import { MODELS, type ModelId, DEFAULT_MODEL } from "@/lib/models"

export default function Home() {
  const [selectedModel, setSelectedModel] = useState<ModelId>(DEFAULT_MODEL)
  const [currentChatId, setCurrentChatId] = useState<string | null>(null)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const selectedModelRef = useRef<ModelId>(selectedModel)
  const currentChatIdRef = useRef<string | null>(null)

  // Keep refs in sync with state
  useEffect(() => {
    selectedModelRef.current = selectedModel
  }, [selectedModel])

  useEffect(() => {
    currentChatIdRef.current = currentChatId
  }, [currentChatId])

  const transport = useMemo(() => new DefaultChatTransport({
    api: '/api/chat',
    prepareSendMessagesRequest: ({ messages, id, trigger }) => ({
      body: {
        messages,
        id,
        trigger,
        model: selectedModelRef.current,
        chatId: currentChatIdRef.current,
      },
    }),
  }), [])

  const { messages, sendMessage, status, setMessages } = useChat({ transport })

  const [ttsEnabled, setTTSEnabled] = useState(false)
  const [saveToDocsEnabled, setSaveToDocsEnabled] = useState(false)
  const [voiceModeEnabled, setVoiceModeEnabled] = useState(false)
  const lastMessageRef = useRef<string | null>(null)
  const voiceSessionIdRef = useRef<string | null>(null)
  const lastSavedMessageIdRef = useRef<string | null>(null)

  const { isPlaying: isAudioPlaying, enqueue, startSession, endSession, clearQueue, getSessionId } = useAudioQueue()

  const isLoading = status === 'streaming' || status === 'submitted'
  const isBusy = isLoading || isAudioPlaying

  // Create a new chat
  const createNewChat = async () => {
    const id = crypto.randomUUID()
    try {
      await fetch('/api/chats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      setCurrentChatId(id)
      setMessages([])
    } catch (error) {
      console.error('Failed to create chat:', error)
    }
  }

  // Load a chat
  const loadChat = async (chatId: string) => {
    try {
      const response = await fetch(`/api/chats/${chatId}`)
      if (response.ok) {
        const data = await response.json()
        // Convert stored messages to useChat format
        const loadedMessages = data.messages.map((msg: any) => ({
          id: msg.id,
          role: msg.role,
          parts: [{ type: 'text', text: msg.content }],
        }))
        setCurrentChatId(chatId)
        setMessages(loadedMessages)
      }
    } catch (error) {
      console.error('Failed to load chat:', error)
    }
  }

  // Handle chat deletion
  const handleDeleteChat = (chatId: string) => {
    if (chatId === currentChatId) {
      setCurrentChatId(null)
      setMessages([])
    }
  }

  // Save messages to database when they change
  useEffect(() => {
    if (!currentChatId || messages.length === 0 || status !== 'ready') return

    const lastMessage = messages[messages.length - 1]
    if (!lastMessage || lastMessage.id === lastSavedMessageIdRef.current) return

    const content = lastMessage.parts
      ?.filter((p: any) => p.type === 'text')
      .map((p: any) => p.text)
      .join('') || ''

    if (!content) return

    // Save the message
    fetch(`/api/chats/${currentChatId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: lastMessage.id,
        role: lastMessage.role,
        content,
      }),
    }).then(() => {
      lastSavedMessageIdRef.current = lastMessage.id
    }).catch(error => {
      console.error('Failed to save message:', error)
    })
  }, [messages, currentChatId, status])

  // Handle auto-submit when user stops speaking
  const handleSilence = useCallback((transcript: string) => {
    if (transcript.trim() && !isBusy) {
      console.log('Auto-submitting voice input:', transcript)
      sendMessage({ text: transcript })
    }
  }, [sendMessage, isBusy])

  const {
    isListening,
    isSupported: isSpeechSupported,
    transcript: currentTranscript,
    interimTranscript,
    startListening,
    stopListening,
  } = useSpeechRecognition({
    continuous: true,
    interimResults: true,
    autoRestart: voiceModeEnabled,
    silenceTimeout: 1500,
    onSilence: voiceModeEnabled ? handleSilence : undefined,
  })

  // Start/stop listening when voice mode is toggled
  useEffect(() => {
    if (voiceModeEnabled && !isListening && !isBusy) {
      startListening()
    } else if (!voiceModeEnabled && isListening) {
      stopListening()
    }
  }, [voiceModeEnabled, isListening, isBusy, startListening, stopListening])

  // Pause listening while AI is responding or audio is playing
  useEffect(() => {
    if (voiceModeEnabled) {
      if (isBusy && isListening) {
        stopListening()
      } else if (!isBusy && !isListening) {
        const timer = setTimeout(() => {
          if (voiceModeEnabled) {
            startListening()
          }
        }, 300)
        return () => clearTimeout(timer)
      }
    }
  }, [voiceModeEnabled, isBusy, isListening, startListening, stopListening])

  // TTS for assistant responses
  useEffect(() => {
    if (!ttsEnabled || status !== 'ready') return

    let sessionId = getSessionId()
    if (!sessionId) {
      sessionId = startSession()
    }

    const lastMessage = messages[messages.length - 1]
    if (!lastMessage || lastMessage.role !== 'assistant') return

    const text = lastMessage.parts
      .filter((p: any) => p.type === 'text')
      .map((p: any) => p.text)
      .join('')

    if (text) {
      enqueue(lastMessage.id, text, sessionId)
    }
  }, [messages, status, ttsEnabled, enqueue, getSessionId, startSession])

  // Save to docs
  useEffect(() => {
    if (!saveToDocsEnabled || status !== 'ready') return

    const lastMessage = messages[messages.length - 1]
    if (!lastMessage || lastMessage.role !== 'assistant') return

    const text = lastMessage.parts
      .filter((p: any) => p.type === 'text')
      .map((p: any) => p.text)
      .join('')

    if (text && text !== lastMessageRef.current) {
      lastMessageRef.current = text
      saveToGoogleDocs(text)
    }
  }, [messages, status, saveToDocsEnabled])

  async function saveToGoogleDocs(content: string) {
    const response = await fetch('/api/docs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: `Poppy Chat - ${new Date().toLocaleString()}`,
        content,
      }),
    })
    const data = await response.json()
    console.log('Saved to Google Docs:', data)
  }

  const handleSubmit = async (message: string) => {
    // Create a new chat if none exists
    if (!currentChatId) {
      const id = crypto.randomUUID()
      try {
        await fetch('/api/chats', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id }),
        })
        setCurrentChatId(id)
        currentChatIdRef.current = id
      } catch (error) {
        console.error('Failed to create chat:', error)
      }
    }
    sendMessage({ text: message })
  }

  const handleExampleClick = (example: string) => {
    handleSubmit(example)
  }

  const toggleVoiceMode = () => {
    if (voiceModeEnabled) {
      setVoiceModeEnabled(false)
      stopListening()
      endSession()
    } else {
      setVoiceModeEnabled(true)
      voiceSessionIdRef.current = startSession()
      setTTSEnabled(true)
    }
  }

  return (
    <div className="flex h-screen bg-background">
      {/* Sidebar */}
      <ChatSidebar
        currentChatId={currentChatId}
        onSelectChat={loadChat}
        onNewChat={createNewChat}
        onDeleteChat={handleDeleteChat}
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />

      {/* Main content */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Header */}
        <header className="sticky top-0 z-50 flex h-14 items-center justify-between border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/60">
          <div className="flex items-center gap-2">
            <span className="text-xl font-semibold">Poppy</span>
            {voiceModeEnabled && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <span className={`h-2 w-2 rounded-full ${isListening ? 'bg-red-500 animate-pulse' : 'bg-gray-400'}`} />
                {isListening ? 'Listening...' : 'Paused'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {/* Model Selector */}
            <Select value={selectedModel} onValueChange={(value) => setSelectedModel(value as ModelId)}>
              <SelectTrigger className="w-[140px] h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(MODELS).map(([id, config]) => (
                  <SelectItem key={id} value={id}>
                    {config.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Voice Mode Toggle */}
            {isSpeechSupported && (
              <Button
                variant={voiceModeEnabled ? "default" : "ghost"}
                size="icon"
                onClick={toggleVoiceMode}
                title={voiceModeEnabled ? "Disable voice mode" : "Enable voice mode"}
                className={voiceModeEnabled ? "bg-red-500 hover:bg-red-600" : ""}
              >
                {voiceModeEnabled ? (
                  <Mic className="h-4 w-4" />
                ) : (
                  <MicOff className="h-4 w-4" />
                )}
              </Button>
            )}
            <Button
              variant={saveToDocsEnabled ? "default" : "ghost"}
              size="icon"
              onClick={() => setSaveToDocsEnabled(!saveToDocsEnabled)}
              title={saveToDocsEnabled ? "Disable auto-save to Docs" : "Enable auto-save to Docs"}
            >
              {saveToDocsEnabled ? (
                <FileText className="h-4 w-4" />
              ) : (
                <FileX className="h-4 w-4" />
              )}
            </Button>
            <Button
              variant={ttsEnabled ? "default" : "ghost"}
              size="icon"
              onClick={() => {
                if (ttsEnabled) {
                  clearQueue()
                }
                setTTSEnabled(!ttsEnabled)
              }}
              title={ttsEnabled ? "Disable TTS" : "Enable TTS"}
            >
              {ttsEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </Button>
          </div>
        </header>

        {/* Chat area */}
        <main className="flex-1 overflow-hidden">
          <div className="mx-auto h-full max-w-3xl px-4">
            <div className="flex h-full flex-col">
              {/* Messages area */}
              <div className="flex-1 overflow-y-auto py-4">
                {messages.length === 0 ? (
                  <EmptyScreen onExampleClick={handleExampleClick} />
                ) : (
                  <ChatMessages
                    messages={messages}
                    isLoading={isLoading}
                  />
                )}
              </div>

              {/* Voice mode indicator */}
              {voiceModeEnabled && (
                <div className="flex items-center justify-center gap-2 py-2 text-sm text-muted-foreground">
                  <span className={`h-3 w-3 rounded-full ${isListening ? 'bg-red-500 animate-pulse' : isAudioPlaying ? 'bg-blue-500 animate-pulse' : 'bg-gray-400'}`} />
                  {isListening ? (
                    <span>
                      {interimTranscript || currentTranscript || 'Speak now...'}
                    </span>
                  ) : isAudioPlaying ? (
                    <span>Playing response...</span>
                  ) : isLoading ? (
                    <span>Thinking...</span>
                  ) : (
                    <span>Voice mode paused</span>
                  )}
                </div>
              )}

              {/* Input area */}
              <div className="sticky bottom-0 bg-background pb-4 pt-2">
                <ChatInput
                  onSubmit={handleSubmit}
                  isLoading={isLoading}
                  placeholder={voiceModeEnabled ? "Voice mode active - speak or type..." : "Ask about your Google Docs..."}
                />
                <p className="mt-2 text-center text-xs text-muted-foreground">
                  {voiceModeEnabled
                    ? "Voice mode: Speak naturally, messages send automatically after you pause"
                    : "Poppy can make mistakes. Verify important information."}
                </p>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
