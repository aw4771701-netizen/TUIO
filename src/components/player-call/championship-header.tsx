
import { CalendarDays, Globe } from 'lucide-react'
import { motion } from 'motion/react'

type Props = {
  eventDate: string
  eventLocation: string
  tournamentName?: string
}

function ShieldMark() {
  return (
    <div className="relative flex h-[72px] w-[62px] items-center justify-center">
      <svg viewBox="0 0 62 72" className="absolute inset-0 h-full w-full drop-shadow-[0_0_10px_rgba(242,193,78,0.6)]">
        <defs>
          <linearGradient id="pc-shield" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffe9a8" />
            <stop offset="45%" stopColor="#f2c14e" />
            <stop offset="100%" stopColor="#a9741f" />
          </linearGradient>
        </defs>
        <path
          d="M31 2 58 12v26c0 18-13 27-27 32C17 65 4 56 4 38V12L31 2Z"
          fill="#0a0d18"
          stroke="url(#pc-shield)"
          strokeWidth="3"
        />
      </svg>
      {/* Taekwondo kick figure */}
      <svg viewBox="0 0 24 24" className="relative h-8 w-8" fill="none" stroke="url(#pc-shield)" strokeWidth="1.6">
        <circle cx="10" cy="4.5" r="2" fill="#f2c14e" stroke="none" />
        <path
          d="M8 8c3 0 5 1 7 3l4 2M8 8l-3 4 3 4M11 9l-2 6 5 3"
          strokeLinecap="round"
          strokeLinejoin="round"
          stroke="#f2c14e"
        />
      </svg>
    </div>
  )
}

export function ChampionshipHeader({ eventDate, eventLocation, tournamentName = "WAB-TKD" }: Props) {
  return (
    <header className="absolute inset-x-0 top-0 z-30 flex items-start justify-between px-10 pt-7">
      {/* Left badge */}
      <motion.div
        initial={{ opacity: 0, x: -30 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.8, delay: 0.3 }}
        className="flex items-center gap-3 rounded-md border border-[#f2c14e]/40 bg-black/50 px-4 py-2 backdrop-blur-md"
        style={{ boxShadow: '0 0 22px rgba(0,0,0,0.6), inset 0 0 12px rgba(242,193,78,0.08)' }}
      >
        <CalendarDays className="h-5 w-5 text-[#f2c14e]" />
        <div className="font-hud leading-tight">
          <div className="text-[15px] font-bold tracking-wide text-white">{eventDate}</div>
          <div className="text-[11px] font-medium uppercase tracking-[0.2em] text-white/60">World Arena</div>
        </div>
      </motion.div>

      {/* Center logo */}
      <motion.div
        initial={{ opacity: 0, y: -24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1, delay: 0.1 }}
        className="flex flex-col items-center"
      >
        <div className="flex items-center gap-4">
          <ShieldMark />
          <div className="flex flex-col leading-[0.9]">
            <span className="pc-metallic max-w-[560px] text-center font-display text-[38px] font-bold tracking-[0.02em]">
              {tournamentName}
            </span>
            <span className="pc-gold-shimmer font-display text-[30px] font-bold tracking-[0.42em]">
              CHAMPIONSHIP
            </span>
          </div>
        </div>
        <div className="mt-1 flex items-center gap-2 text-[#f2c14e]">
          <span className="h-px w-14 bg-gradient-to-r from-transparent to-[#f2c14e]" />
          <span className="text-[13px]">★★★★★</span>
          <span className="h-px w-14 bg-gradient-to-l from-transparent to-[#f2c14e]" />
        </div>
      </motion.div>

      {/* Right badge */}
      <motion.div
        initial={{ opacity: 0, x: 30 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.8, delay: 0.3 }}
        className="flex items-center gap-3 rounded-md border border-[#f2c14e]/40 bg-black/50 px-4 py-2 text-right backdrop-blur-md"
        style={{ boxShadow: '0 0 22px rgba(0,0,0,0.6), inset 0 0 12px rgba(242,193,78,0.08)' }}
      >
        <div className="font-hud leading-tight">
          <div className="text-[15px] font-bold uppercase tracking-wide text-white">
            {eventLocation.split('·')[0]?.trim() || eventLocation}
          </div>
          <div className="text-[11px] font-medium uppercase tracking-[0.2em] text-white/60">
            {eventLocation.split('·')[1]?.trim() || 'International'}
          </div>
        </div>
        <Globe className="h-5 w-5 text-[#f2c14e]" />
      </motion.div>
    </header>
  )
}
