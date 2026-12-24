import { MotionConfig, motion } from 'framer-motion'
import { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import NoteCard from './components/NoteCard'
import Overlay from './components/Overlay'
import type { Note } from './data/notes'
import { askForMotionAccess, useDeviceShake, useDoubleTap } from './lib/gestures'
import { globe, shakeGlobe } from './lib/globe'

// Loaded after the header, so something lovely is on screen immediately.
const SnowGlobe = lazy(() => import('./components/SnowGlobe'))

export default function App() {
  const [note, setNote] = useState<Note | null>(null)
  const [hint, setHint] = useState(true)
  const [day, setDay] = useState(false)
  const [shakes, setShakes] = useState(0)
  const [ready, setReady] = useState(false)

  const interact = useCallback(() => setHint(false), [])
  const close = useCallback(() => setNote(null), [])
  const onReady = useCallback(() => setReady(true), [])
  const open = useCallback((n: Note) => {
    setHint(false)
    setNote(n)
  }, [])
  const shake = useCallback(() => {
    setHint(false)
    setShakes((s) => s + 1)
    shakeGlobe()
    navigator.vibrate?.([25, 40, 25])
  }, [])

  useEffect(() => {
    globe.dayTarget = day ? 1 : 0
    document.documentElement.dataset.mode = day ? 'day' : 'night'
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', day ? '#b8d8f8' : '#040711')
  }, [day])

  const doubleTap = useDoubleTap(shake)
  useDeviceShake(shake)

  return (
    <MotionConfig reducedMotion="user">
      <main className="relative h-[100vh] w-full overflow-hidden supports-[height:100dvh]:h-[100dvh]">
        <motion.div
          className="absolute inset-0 touch-none"
          initial={{ opacity: 0 }}
          animate={{ opacity: ready ? 1 : 0 }}
          transition={{ duration: 1.6, ease: 'easeOut' }}
          {...doubleTap}
        >
          <Suspense fallback={null}>
            <SnowGlobe paused={note !== null} onInteract={interact} onOpenNote={open} onReady={onReady} />
          </Suspense>
        </motion.div>

        <Overlay
          hint={hint}
          day={day}
          shakes={shakes}
          onOpenNote={open}
          onShake={() => {
            askForMotionAccess()
            shake()
          }}
          onToggleDay={() => setDay(!day)}
        />
        <NoteCard note={note} onClose={close} />
      </main>
    </MotionConfig>
  )
}
