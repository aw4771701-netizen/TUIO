
import { useEffect, useRef, useState } from 'react'

/**
 * Scales a fixed 1920x1080 broadcast canvas to fit the viewport
 * while preserving the 16:9 aspect ratio (letterboxed).
 */
export function BroadcastStage({ children }: { children: React.ReactNode }) {
  const [scale, setScale] = useState(1)
  const frame = useRef<number | null>(null)

  useEffect(() => {
    const update = () => {
      if (frame.current) cancelAnimationFrame(frame.current)
      frame.current = requestAnimationFrame(() => {
        const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080)
        setScale(s)
      })
    }
    update()
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('resize', update)
      if (frame.current) cancelAnimationFrame(frame.current)
    }
  }, [])

  return (
    <div className="flex h-screen w-screen items-center justify-center overflow-hidden bg-black">
      <div
        style={{
          width: 1920,
          height: 1080,
          transform: `scale(${scale})`,
          transformOrigin: 'center center',
        }}
      >
        {children}
      </div>
    </div>
  )
}
