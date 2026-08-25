import { CheckCircle2, Hourglass } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import type { BroadcastState } from "@/lib/player-call/types";

type Props = { state: BroadcastState; reducedMotion?: boolean };

const STATUS: Partial<
  Record<BroadcastState, { text: string; color: string; icon: "hourglass" | "check" }>
> = {
  showRedPlayer: { text: "CALLING RED PLAYER...", color: "#ff2b39", icon: "hourglass" },
  showBluePlayer: { text: "CALLING BLUE PLAYER...", color: "#33a2ff", icon: "hourglass" },
  showBothPlayers: {
    text: "WAITING FOR THE HEAD REFEREE...",
    color: "#f2c14e",
    icon: "hourglass",
  },
  ready: { text: "BOTH PLAYERS ARE READY", color: "#3ad07a", icon: "check" },
};

const COUNTDOWN_FROM = 10;

/** Countdown ring shown while the sequence holds on "Both Players". */
function RefereeCountdown({ color, reduced }: { color: string; reduced: boolean }) {
  const [left, setLeft] = useState(COUNTDOWN_FROM);

  useEffect(() => {
    setLeft(COUNTDOWN_FROM);
    const id = setInterval(() => setLeft((v) => (v > 0 ? v - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, []);

  const pct = left / COUNTDOWN_FROM;

  return (
    <div className="relative flex h-[86px] w-[86px] items-center justify-center">
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90">
        <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="6" />
        <circle
          cx="50"
          cy="50"
          r="44"
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={2 * Math.PI * 44}
          strokeDashoffset={2 * Math.PI * 44 * (1 - pct)}
          style={{ transition: "stroke-dashoffset 1s linear", filter: `drop-shadow(0 0 10px ${color})` }}
        />
      </svg>
      <span
        className={`font-display text-[36px] font-bold leading-none ${left === 0 && !reduced ? "pc-blink" : ""}`}
        style={{ color, textShadow: `0 0 20px ${color}` }}
      >
        {left > 0 ? left : "!"}
      </span>
    </div>
  );
}

/** Centre-screen broadcast message strap (sits over the middle of the canvas). */
export function StatusBar({ state, reducedMotion = false }: Props) {
  const status = STATUS[state];
  const holding = state === "showBothPlayers";
  const isReady = state === "ready";

  return (
    <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center px-8">
      <AnimatePresence mode="wait">
        {status && (
          <motion.div
            key={state}
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={
              isReady && !reducedMotion
                ? { opacity: 1, y: 0, scale: [1, 1.035, 1] }
                : { opacity: 1, y: 0, scale: 1 }
            }
            exit={{ opacity: 0, y: -12, scale: 0.94 }}
            transition={
              isReady && !reducedMotion
                ? { duration: 1.4, repeat: Infinity, ease: "easeInOut" }
                : { duration: reducedMotion ? 0.15 : 0.45, ease: "easeOut" }
            }
            className="relative flex flex-col items-center gap-3 rounded-lg border-[3px] bg-black/80 px-14 py-4 backdrop-blur-md"
            style={{
              borderColor: status.color,
              boxShadow: reducedMotion
                ? `0 0 20px ${status.color}66`
                : `0 0 46px ${status.color}99, 0 0 140px ${status.color}44, inset 0 0 34px ${status.color}22`,
            }}
          >
            {!reducedMotion && (
              <span
                className="pointer-events-none absolute inset-x-[-40%] top-1/2 h-[3px] -translate-y-1/2"
                style={{
                  background: `linear-gradient(90deg, transparent, ${status.color}, transparent)`,
                  filter: "blur(2px)",
                  opacity: 0.7,
                }}
              />
            )}

            <div className="relative flex items-center gap-5">
              {status.icon === "hourglass" ? (
                <Hourglass
                  className={`relative h-8 w-8 ${reducedMotion ? "" : "pc-blink"}`}
                  style={{ color: status.color }}
                />
              ) : (
                <CheckCircle2 className="relative h-9 w-9" style={{ color: status.color }} />
              )}
              <span
                className="relative font-display text-[42px] font-bold uppercase leading-none tracking-[0.14em]"
                style={{ color: status.color, textShadow: `0 0 26px ${status.color}cc` }}
              >
                {status.text}
              </span>
              {status.icon === "check" && (
                <CheckCircle2 className="relative h-9 w-9" style={{ color: status.color }} />
              )}
            </div>

            {holding && (
              <div className="relative flex items-center gap-5">
                <RefereeCountdown color={status.color} reduced={reducedMotion} />
                <span className="font-hud text-[18px] font-bold uppercase tracking-[0.2em] text-white/70">
                  Head referee — press READY to start
                </span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
