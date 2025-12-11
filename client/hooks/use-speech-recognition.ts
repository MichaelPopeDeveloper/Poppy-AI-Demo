'use client'

import { useState, useEffect, useRef, useCallback } from 'react'

interface SpeechRecognitionEvent extends Event {
  resultIndex: number
  results: SpeechRecognitionResultList
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string
  message?: string
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean
  interimResults: boolean
  lang: string
  start(): void
  stop(): void
  abort(): void
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
}

declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognition
    webkitSpeechRecognition: new () => SpeechRecognition
  }
}

interface UseSpeechRecognitionOptions {
  continuous?: boolean
  interimResults?: boolean
  lang?: string
  onResult?: (transcript: string, isFinal: boolean) => void
  onError?: (error: string) => void
  onSilence?: (finalTranscript: string) => void
  silenceTimeout?: number // ms to wait after speech ends before triggering onSilence
  autoRestart?: boolean // automatically restart listening after silence
}

export function useSpeechRecognition(options: UseSpeechRecognitionOptions = {}) {
  const {
    continuous = false,
    interimResults = true,
    lang = 'en-US',
    onResult,
    onError,
    onSilence,
    silenceTimeout = 1500,
    autoRestart = false,
  } = options

  const [isListening, setIsListening] = useState(false)
  const [isSupported, setIsSupported] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [interimTranscript, setInterimTranscript] = useState('')
  const recognitionRef = useRef<SpeechRecognition | null>(null)
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null)
  const accumulatedTranscriptRef = useRef('')
  const shouldRestartRef = useRef(false)

  useEffect(() => {
    if (typeof window === 'undefined') return

    const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition

    if (!SpeechRecognitionAPI) {
      setIsSupported(false)
      return
    }

    setIsSupported(true)
    const recognition = new SpeechRecognitionAPI()

    recognition.continuous = continuous
    recognition.interimResults = interimResults
    recognition.lang = lang

    recognition.onstart = () => {
      setIsListening(true)
    }

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      // Clear any existing silence timer
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current)
        silenceTimerRef.current = null
      }

      let finalTranscript = ''
      let currentInterim = ''

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        if (result.isFinal) {
          finalTranscript += result[0].transcript
        } else {
          currentInterim += result[0].transcript
        }
      }

      if (finalTranscript) {
        accumulatedTranscriptRef.current += finalTranscript
        setTranscript(prev => prev + finalTranscript)
        onResult?.(finalTranscript, true)

        // Start silence timer after final result
        if (onSilence) {
          silenceTimerRef.current = setTimeout(() => {
            const accumulated = accumulatedTranscriptRef.current.trim()
            if (accumulated) {
              onSilence(accumulated)
              accumulatedTranscriptRef.current = ''
              setTranscript('')
            }
          }, silenceTimeout)
        }
      }

      setInterimTranscript(currentInterim)
      if (currentInterim) {
        onResult?.(currentInterim, false)
      }
    }

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      console.error('Speech recognition error:', event.error)
      onError?.(event.error)
      setIsListening(false)
    }

    recognition.onend = () => {
      setIsListening(false)
      setInterimTranscript('')

      // Auto-restart if enabled and should restart
      if (autoRestart && shouldRestartRef.current) {
        setTimeout(() => {
          try {
            recognition.start()
          } catch (e) {
            // Ignore if already started
          }
        }, 100)
      }
    }

    recognitionRef.current = recognition

    return () => {
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current)
      }
      shouldRestartRef.current = false
      recognition.abort()
    }
  }, [continuous, interimResults, lang, onResult, onError, onSilence, silenceTimeout, autoRestart])

  const startListening = useCallback(() => {
    if (!recognitionRef.current) return

    shouldRestartRef.current = true
    setTranscript('')
    setInterimTranscript('')
    accumulatedTranscriptRef.current = ''

    try {
      recognitionRef.current.start()
    } catch (error) {
      console.error('Failed to start speech recognition:', error)
    }
  }, [])

  const stopListening = useCallback(() => {
    if (!recognitionRef.current) return

    shouldRestartRef.current = false
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = null
    }

    try {
      recognitionRef.current.stop()
    } catch (error) {
      console.error('Failed to stop speech recognition:', error)
    }
  }, [])

  const resetTranscript = useCallback(() => {
    setTranscript('')
    setInterimTranscript('')
  }, [])

  return {
    isListening,
    isSupported,
    transcript,
    interimTranscript,
    startListening,
    stopListening,
    resetTranscript,
  }
}
