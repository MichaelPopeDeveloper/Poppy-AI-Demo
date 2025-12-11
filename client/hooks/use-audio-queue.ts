'use client'

import { useRef, useCallback, useState } from 'react'

interface QueuedAudio {
  id: string
  text: string
  sessionId: string
}

interface UseAudioQueueOptions {
  onPlaybackStart?: () => void
  onPlaybackEnd?: () => void
}

export function useAudioQueue(options: UseAudioQueueOptions = {}) {
  const { onPlaybackStart, onPlaybackEnd } = options

  const [isPlaying, setIsPlaying] = useState(false)
  const queueRef = useRef<QueuedAudio[]>([])
  const isPlayingRef = useRef(false)
  const currentAudioRef = useRef<HTMLAudioElement | null>(null)
  const currentSessionRef = useRef<string | null>(null)
  const playedIdsRef = useRef<Set<string>>(new Set())

  const playNext = useCallback(async () => {
    if (isPlayingRef.current || queueRef.current.length === 0) {
      return
    }

    const next = queueRef.current[0]

    // Skip if this audio is from a different session than current
    if (currentSessionRef.current && next.sessionId !== currentSessionRef.current) {
      queueRef.current.shift()
      playNext()
      return
    }

    // Skip if already played
    if (playedIdsRef.current.has(next.id)) {
      queueRef.current.shift()
      playNext()
      return
    }

    isPlayingRef.current = true
    setIsPlaying(true)
    queueRef.current.shift()
    playedIdsRef.current.add(next.id)
    onPlaybackStart?.()

    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: next.text }),
      })

      if (!response.ok) {
        throw new Error('TTS request failed')
      }

      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const audio = new Audio(url)
      currentAudioRef.current = audio

      await new Promise<void>((resolve, reject) => {
        audio.onended = () => {
          URL.revokeObjectURL(url)
          resolve()
        }
        audio.onerror = () => {
          URL.revokeObjectURL(url)
          reject(new Error('Audio playback failed'))
        }
        audio.play().catch(reject)
      })
    } catch (error) {
      console.error('TTS playback error:', error)
    } finally {
      isPlayingRef.current = false
      currentAudioRef.current = null

      // Check if there's more in the queue
      if (queueRef.current.length > 0) {
        playNext()
      } else {
        setIsPlaying(false)
        onPlaybackEnd?.()
      }
    }
  }, [onPlaybackStart, onPlaybackEnd])

  const enqueue = useCallback((id: string, text: string, sessionId: string) => {
    // Don't enqueue if already played or if session doesn't match
    if (playedIdsRef.current.has(id)) {
      return
    }

    if (currentSessionRef.current && sessionId !== currentSessionRef.current) {
      return
    }

    // Check if already in queue
    if (queueRef.current.some(item => item.id === id)) {
      return
    }

    queueRef.current.push({ id, text, sessionId })
    playNext()
  }, [playNext])

  const startSession = useCallback(() => {
    // Generate a new session ID
    const sessionId = `session-${Date.now()}`
    currentSessionRef.current = sessionId
    // Clear the queue from any previous session
    queueRef.current = []
    // Clear playedIds for new session
    playedIdsRef.current.clear()
    return sessionId
  }, [])

  const endSession = useCallback(() => {
    currentSessionRef.current = null
    // Stop current audio if playing
    if (currentAudioRef.current) {
      currentAudioRef.current.pause()
      currentAudioRef.current = null
    }
    // Clear the queue
    queueRef.current = []
    isPlayingRef.current = false
    setIsPlaying(false)
  }, [])

  const clearQueue = useCallback(() => {
    queueRef.current = []
    if (currentAudioRef.current) {
      currentAudioRef.current.pause()
      currentAudioRef.current = null
    }
    isPlayingRef.current = false
    setIsPlaying(false)
  }, [])

  const getSessionId = useCallback(() => {
    return currentSessionRef.current
  }, [])

  return {
    isPlaying,
    enqueue,
    startSession,
    endSession,
    clearQueue,
    getSessionId,
  }
}
