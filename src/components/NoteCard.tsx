import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect } from 'react'
import type { Note } from '../data/notes'

export default function NoteCard({ note, onClose }: { note: Note | null; onClose: () => void }) {
  useEffect(() => {
    if (!note) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [note, onClose])

  return (
    <AnimatePresence>
      {note && (
        <motion.div
          key={note.id}
          className="absolute inset-0 z-20 grid place-items-center p-8"
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.2 } }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="note-title"
            aria-describedby="note-message"
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-76 rounded-3xl border border-white/20 bg-[#0b1630]/80 px-7 pt-8 pb-8 text-center shadow-2xl shadow-black/50 backdrop-blur-xl"
            initial={{ scale: 0.86, y: 24 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.94, y: 10 }}
            transition={{ type: 'spring', stiffness: 260, damping: 24 }}
          >
            <button
              type="button"
              autoFocus
              onClick={onClose}
              aria-label="Close note"
              className="absolute top-1.5 right-1.5 grid size-11 cursor-pointer place-items-center rounded-full text-white/60 transition-colors outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-amber-200/70"
            >
              <X size={18} strokeWidth={1.75} />
            </button>
            <h2 id="note-title" className="px-4 font-serif text-[1.7rem] leading-tight font-medium text-balance text-sky-100">
              {note.title}
            </h2>
            <p id="note-message" className="mt-3 font-serif text-[1.2rem] leading-snug font-medium text-pretty text-white/90">
              {note.message}
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
