import { AnimatePresence, motion } from 'framer-motion'
import { Moon, Snowflake, Sun } from 'lucide-react'
import { HEADER, SUBTITLE, notes, type Note } from '../data/notes'

interface Props {
  hint: boolean
  day: boolean
  shakes: number
  onShake: () => void
  onToggleDay: () => void
  onOpenNote: (note: Note) => void
}

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-amber-300'

export default function Overlay({ hint, day, shakes, onShake, onToggleDay, onOpenNote }: Props) {
  const button = `cursor-pointer rounded-full transition-colors duration-1000 ${day ? 'glass-day text-slate-800' : 'glass text-white'} ${focusRing}`
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-between pt-[max(1.75rem,calc(env(safe-area-inset-top)+0.75rem))] pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+0.75rem))]">
      <motion.header
        className="text-center"
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1.4, ease: 'easeOut' }}
      >
        <h1
          className={`font-serif text-[2.6rem] leading-none font-medium tracking-wide transition-colors duration-1000 ${day ? 'text-slate-800' : 'text-sky-50'}`}
        >
          {HEADER}
        </h1>
        <p
          className={`mt-2 font-serif text-lg font-medium italic transition-colors duration-1000 ${day ? 'text-slate-700' : 'text-sky-200/90'}`}
        >
          {SUBTITLE}
        </p>
      </motion.header>

      {/* The glowing orbs, reachable by keyboard and screen readers */}
      <nav aria-label="Notes" className="sr-only">
        {notes.map((n) => (
          <button key={n.id} type="button" tabIndex={-1} onClick={() => onOpenNote(n)}>
            {n.title}
          </button>
        ))}
      </nav>

      <motion.div
        className="flex flex-col items-center gap-4"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1.2, delay: 0.5, ease: 'easeOut' }}
      >
        <div className="h-5">
          <AnimatePresence>
            {hint && (
              <motion.p
                className={`text-[0.8rem] tracking-wide transition-colors duration-1000 ${day ? 'text-slate-700' : 'text-slate-300/80'}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, y: [0, -3, 0] }}
                exit={{ opacity: 0, transition: { duration: 0.8 } }}
                transition={{ opacity: { delay: 1.4, duration: 1 }, y: { duration: 3.5, repeat: Infinity, ease: 'easeInOut' } }}
              >
                Drag to rotate • Tap the glowing lights
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <div className="pointer-events-auto flex items-center gap-2.5">
          <motion.button
            type="button"
            onClick={onShake}
            whileTap={{ scale: 0.95 }}
            className={`flex h-12 items-center gap-2.5 px-6 text-[0.95rem] font-medium whitespace-nowrap ${button}`}
          >
            <motion.span animate={{ rotate: shakes * 180 }} transition={{ type: 'spring', stiffness: 60, damping: 9 }}>
              <Snowflake size={18} strokeWidth={1.75} className={day ? 'text-sky-700' : 'text-sky-200'} />
            </motion.span>
            Shake Snow Globe
          </motion.button>
          <motion.button
            type="button"
            onClick={onToggleDay}
            whileTap={{ scale: 0.92 }}
            aria-label="Day mode"
            aria-pressed={day}
            title={day ? 'Switch to night' : 'Switch to day'}
            className={`grid size-12 place-items-center overflow-hidden ${button}`}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={day ? 'sun' : 'moon'}
                initial={{ y: 18, rotate: -50, opacity: 0 }}
                animate={{ y: 0, rotate: 0, opacity: 1 }}
                exit={{ y: -18, rotate: 50, opacity: 0 }}
                transition={{ duration: 0.22 }}
              >
                {day ? (
                  <Sun size={19} strokeWidth={1.9} className="text-amber-700" />
                ) : (
                  <Moon size={18} strokeWidth={1.75} className="text-sky-100" />
                )}
              </motion.span>
            </AnimatePresence>
          </motion.button>
        </div>
      </motion.div>
    </div>
  )
}
