import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeSide, RosterPlayer, TeamSide } from '@/lib/player-call/match-types'

/** Ordered phases of the cinematic substitution sequence. */
export type ChangePhase = 'current' | 'energy' | 'out' | 'in' | 'confirm' | 'done'

const PHASE_DURATION: Record<Exclude<ChangePhase, 'done'>, number> = {
  current: 1400,
  energy: 1100,
  out: 950,
  in: 1050,
  confirm: 1800,
}

const PHASES: Exclude<ChangePhase, 'done'>[] = ['current', 'energy', 'out', 'in', 'confirm']

const THEME = {
  BLUE: { accent: '#33a2ff', glow: 'rgba(51,162,255,0.65)', soft: 'rgba(51,162,255,0.22)' },
  RED: { accent: '#ff2b39', glow: 'rgba(255,43,57,0.65)', soft: 'rgba(255,43,57,0.22)' },
} as const

const GOLD = '#f2c14e'

export type PlayerChangeAnimationProps = {
  visible: boolean
  side: ChangeSide
  oldPlayer?: RosterPlayer | null
  newPlayer?: RosterPlayer | null
  oldRedPlayer?: RosterPlayer | null
  newRedPlayer?: RosterPlayer | null
  /** Fired once the whole sequence has finished. */
  onComplete?: () => void
  /** Optional sound hook — audio is never required for the animation to run. */
  onCue?: (cue: 'transition' | 'player-out' | 'player-in' | 'confirm') => void
  reducedMotion?: boolean
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
}

function flagSrc(flag: string) {
  if (!flag) return ''
  if (flag.startsWith('http') || flag.startsWith('/')) return flag
  return `https://flagcdn.com/w80/${flag.toLowerCase()}.png`
}

function Portrait({ player, accent, glow }: { player: RosterPlayer; accent: string; glow: string }) {
  return (
    <div className="relative flex h-[46%] w-full items-end justify-center">
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 h-[110%] w-[80%] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: `radial-gradient(ellipse, ${glow} 0%, transparent 70%)`, filter: 'blur(30px)' }}
      />
      {player.photo ? (
        <img
          src={player.photo}
          alt={player.fullName}
          className="relative h-full w-auto max-w-full select-none object-contain object-bottom"
          style={{ filter: `contrast(1.2) saturate(1.15) drop-shadow(0 0 34px ${glow})` }}
        />
      ) : (
        <div
          className="relative flex aspect-square h-full items-center justify-center rounded-full border-2 font-display text-[6vh] font-black tracking-widest text-white/80"
          style={{ borderColor: accent, background: 'rgba(0,0,0,0.55)', boxShadow: `0 0 60px ${glow} inset` }}
        >
          {initials(player.fullName) || '—'}
        </div>
      )}
    </div>
  )
}

function PlayerBlock({
  player,
  side,
  animClass,
  caption,
}: {
  player: RosterPlayer
  side: TeamSide
  animClass: string
  caption: string
}) {
  const theme = THEME[side]
  return (
    <div className={`flex h-full w-full flex-col items-center justify-end gap-[1.4vh] ${animClass}`}>
      <Portrait player={player} accent={theme.accent} glow={theme.glow} />

      <div
        className="flex items-center gap-[1vw] rounded-sm px-[1.2vw] py-[0.5vh] font-hud text-[1.5vh] font-bold uppercase tracking-[0.28em]"
        style={{ color: theme.accent, background: `${theme.accent}18`, border: `1px solid ${theme.accent}66` }}
      >
        {caption}
      </div>

      <h3
        className="max-w-[26vw] text-center font-display text-[4.2vh] font-black uppercase leading-[1.05] tracking-[0.04em] text-white"
        style={{ textShadow: `0 0 26px ${theme.glow}, 0 4px 18px rgba(0,0,0,0.9)` }}
      >
        {player.fullName}
      </h3>

      <div className="flex flex-wrap items-center justify-center gap-x-[1.2vw] gap-y-[0.6vh] font-hud text-[1.7vh] uppercase tracking-[0.18em] text-white/70">
        {player.teamName && <span>{player.teamName}</span>}
        {player.clubName && <span style={{ color: GOLD }}>{player.clubName}</span>}
        {player.country && (
          <span className="flex items-center gap-[0.5vw]">
            {flagSrc(player.flag) && (
              <img src={flagSrc(player.flag)} alt="" className="h-[1.6vh] w-auto rounded-[2px]" />
            )}
            {player.country}
          </span>
        )}
        {player.weightCategory && <span>{player.weightCategory}</span>}
        {player.playerNumber > 0 && <span>#{player.playerNumber}</span>}
      </div>
    </div>
  )
}

function Sparks({ color }: { color: string }) {
  const sparks = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        id: i,
        left: 30 + Math.random() * 40,
        top: 25 + Math.random() * 50,
        dx: `${(Math.random() - 0.5) * 900}px`,
        dy: `${(Math.random() - 0.5) * 620}px`,
        size: 2 + Math.random() * 5,
        dur: `${900 + Math.random() * 900}ms`,
        delay: `${Math.random() * 400}ms`,
      })),
    [],
  )
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {sparks.map((s) => (
        <span
          key={s.id}
          className="pcx-spark absolute rounded-full"
          style={
            {
              left: `${s.left}%`,
              top: `${s.top}%`,
              width: s.size,
              height: s.size,
              background: s.id % 3 === 0 ? GOLD : color,
              boxShadow: `0 0 14px ${s.id % 3 === 0 ? GOLD : color}`,
              '--dx': s.dx,
              '--dy': s.dy,
              '--dur': s.dur,
              animationDelay: s.delay,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  )
}

function EnergyBurst({ colors }: { colors: string[] }) {
  return (
    <div className="pointer-events-none absolute inset-0">
      {colors.map((c, i) => (
        <div
          key={c + i}
          className="pcx-shockwave absolute left-1/2 top-1/2 h-[16vh] w-[16vh] rounded-full border-2"
          style={{ borderColor: c, boxShadow: `0 0 60px ${c}`, animationDelay: `${i * 120}ms` }}
        />
      ))}
      <div
        className="pcx-core absolute left-1/2 top-1/2 h-[30vh] w-[30vh] rounded-full"
        style={{
          background: `radial-gradient(circle, #ffffff 0%, ${GOLD} 26%, ${colors[0] ?? GOLD} 55%, transparent 74%)`,
          filter: 'blur(6px)',
        }}
      />
      <div className="absolute inset-y-[38%] left-0 right-0 overflow-hidden">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="pcx-streak absolute inset-y-0 w-[45%]"
            style={{
              background: `linear-gradient(90deg, transparent, ${i === 1 ? GOLD : (colors[i % colors.length] ?? GOLD)}, #ffffff, transparent)`,
              filter: 'blur(10px)',
              opacity: 0.85,
              animationDelay: `${i * 110}ms`,
            }}
          />
        ))}
      </div>
      <Sparks color={colors[0] ?? GOLD} />
    </div>
  )
}

/**
 * Reusable cinematic PLAYER CHANGE overlay. Purely presentational: it renders
 * above whatever match screen is mounted and never touches match state.
 */
export function PlayerChangeAnimation({
  visible,
  side,
  oldPlayer,
  newPlayer,
  oldRedPlayer,
  newRedPlayer,
  onComplete,
  onCue,
  reducedMotion = false,
}: PlayerChangeAnimationProps) {
  const [phase, setPhase] = useState<ChangePhase>('done')
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const cueRef = useRef(onCue)
  const completeRef = useRef(onComplete)
  cueRef.current = onCue
  completeRef.current = onComplete

  useEffect(() => {
    timers.current.forEach(clearTimeout)
    timers.current = []
    if (!visible) {
      setPhase('done')
      return
    }
    setPhase('current')
    let acc = 0
    PHASES.forEach((p, i) => {
      acc += PHASE_DURATION[p] * (reducedMotion ? 0.35 : 1)
      const next = PHASES[i + 1]
      timers.current.push(
        setTimeout(() => {
          if (next) {
            setPhase(next)
            if (next === 'energy') cueRef.current?.('transition')
            if (next === 'out') cueRef.current?.('player-out')
            if (next === 'in') cueRef.current?.('player-in')
            if (next === 'confirm') cueRef.current?.('confirm')
          } else {
            setPhase('done')
            completeRef.current?.()
          }
        }, acc),
      )
    })
    return () => {
      timers.current.forEach(clearTimeout)
      timers.current = []
    }
  }, [visible, reducedMotion, oldPlayer?.playerId, newPlayer?.playerId, oldRedPlayer?.playerId, newRedPlayer?.playerId])

  if (!visible || phase === 'done') return null

  const isDual = side === 'DUAL'
  const bluePair = side === 'BLUE' || isDual ? { out: oldPlayer ?? null, in: newPlayer ?? null } : null
  const redPair =
    side === 'RED'
      ? { out: oldRedPlayer ?? oldPlayer ?? null, in: newRedPlayer ?? newPlayer ?? null }
      : isDual
        ? { out: oldRedPlayer ?? null, in: newRedPlayer ?? null }
        : null

  const colors = isDual
    ? [THEME.BLUE.accent, THEME.RED.accent, GOLD]
    : side === 'RED'
      ? [THEME.RED.accent, GOLD]
      : [THEME.BLUE.accent, GOLD]

  const headline = isDual ? 'DOUBLE PLAYER CHANGE' : side === 'RED' ? 'RED PLAYER CHANGE' : 'BLUE PLAYER CHANGE'
  const confirmLabel = isDual ? 'NEW PLAYERS' : side === 'RED' ? 'NEW RED PLAYER' : 'NEW BLUE PLAYER'

  // Blue leaves to the LEFT / enters from the RIGHT. Red mirrors it.
  const blueClass =
    phase === 'current' ? 'pcx-focus' : phase === 'out' ? 'pcx-out-left' : phase === 'energy' ? '' : 'opacity-0'
  const redClass =
    phase === 'current' ? 'pcx-focus' : phase === 'out' ? 'pcx-out-right' : phase === 'energy' ? '' : 'opacity-0'
  const showOut = phase === 'current' || phase === 'energy' || phase === 'out'
  const showIn = phase === 'in' || phase === 'confirm'

  const columns = isDual ? 'grid-cols-2' : 'grid-cols-1'

  return (
    <div
      className={`fixed inset-0 z-[80] flex items-center justify-center bg-black/88 backdrop-blur-[3px] ${reducedMotion ? 'pc-reduced' : ''}`}
      role="dialog"
      aria-live="polite"
      aria-label={headline}
    >
      <div className="relative aspect-video max-h-full w-full max-w-[1920px] overflow-hidden bg-[#01030a] font-hud">
        {/* premium dark stage lighting */}
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(ellipse at 50% 42%, ${colors[0] ?? GOLD}22 0%, transparent 62%), radial-gradient(ellipse at 50% 100%, ${GOLD}18 0%, transparent 55%), #01030a`,
          }}
        />
        <div className="pc-grain pointer-events-none absolute inset-0 opacity-[0.06]" />

        {/* headline */}
        <div className="absolute inset-x-0 top-[5%] z-30 flex flex-col items-center gap-[1vh]">
          <span className="pcx-label font-hud text-[1.6vh] font-semibold uppercase tracking-[0.5em] text-white/45">
            WAB-TKD · BAR ÉQUIPE CHAMPIONSHIP
          </span>
          <h2 className="pc-gold-shimmer pcx-label font-display text-[4.6vh] font-black uppercase tracking-[0.18em]">
            {phase === 'confirm' ? confirmLabel : headline}
          </h2>
          <div
            className="pcx-bar h-[2px] w-[34vw]"
            style={{ background: `linear-gradient(90deg, transparent, ${GOLD}, transparent)` }}
          />
        </div>

        {/* players */}
        <div className={`absolute inset-x-[6%] bottom-[9%] top-[22%] z-20 grid ${columns} gap-[3vw]`}>
          {bluePair && (
            <div className="relative h-full">
              {showOut && bluePair.out && (
                <div className="absolute inset-0">
                  <PlayerBlock player={bluePair.out} side="BLUE" animClass={blueClass} caption="Player Out" />
                </div>
              )}
              {showIn && bluePair.in && (
                <div className="absolute inset-0">
                  <PlayerBlock player={bluePair.in} side="BLUE" animClass="pcx-in-right" caption="Player In" />
                </div>
              )}
            </div>
          )}
          {redPair && (
            <div className="relative h-full">
              {showOut && redPair.out && (
                <div className="absolute inset-0">
                  <PlayerBlock player={redPair.out} side="RED" animClass={redClass} caption="Player Out" />
                </div>
              )}
              {showIn && redPair.in && (
                <div className="absolute inset-0">
                  <PlayerBlock player={redPair.in} side="RED" animClass="pcx-in-left" caption="Player In" />
                </div>
              )}
            </div>
          )}
        </div>

        {/* energy transition */}
        {phase === 'energy' && (
          <div className="absolute inset-0 z-40">
            <EnergyBurst colors={colors} />
          </div>
        )}

        {/* gold confirmation flash */}
        {phase === 'confirm' && (
          <>
            <div
              className="pcx-flash pointer-events-none absolute inset-0 z-50"
              style={{ background: `radial-gradient(circle at 50% 50%, #fff 0%, ${GOLD} 34%, transparent 72%)` }}
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-[3%] z-50 flex justify-center">
              <span
                className="pcx-label rounded-sm px-[2vw] py-[0.8vh] font-display text-[2vh] font-bold uppercase tracking-[0.4em]"
                style={{ color: GOLD, border: `1px solid ${GOLD}66`, background: `${GOLD}12` }}
              >
                Change Confirmed
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
