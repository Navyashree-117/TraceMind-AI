'use client'

import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { useStore } from '@/lib/store'

export function Backdrop() {
  const pathname = usePathname()
  const isHome = pathname === '/'
  const subtle = useStore((s) => s.settings.backgroundIntensity === 'subtle')

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-background">
      <Image
        src="/images/forensic-backdrop.png"
        alt=""
        fill
        priority
        sizes="100vw"
        className={cn(
          'object-cover transition-opacity duration-700',
          isHome ? (subtle ? 'opacity-70' : 'opacity-100') : subtle ? 'opacity-20' : 'opacity-35',
        )}
      />
      <div
        className={cn(
          'absolute inset-0 transition-opacity duration-700',
          isHome
            ? 'bg-[radial-gradient(ellipse_at_center,rgb(3_5_13/0.15)_0%,rgb(3_5_13/0.55)_60%,rgb(3_5_13/0.9)_100%)]'
            : 'bg-[linear-gradient(180deg,rgb(3_5_13/0.75)_0%,rgb(7_10_22/0.88)_45%,rgb(3_5_13/0.95)_100%)]',
        )}
      />
      {isHome && (
        <div className="scan-line absolute inset-x-0 top-1/2 h-px bg-[linear-gradient(90deg,transparent,rgb(167_139_250/0.7),transparent)] shadow-[0_0_24px_4px_rgb(139_69_255/0.35)]" />
      )}
    </div>
  )
}
