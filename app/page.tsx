import { ArrowRight, Network, ScanSearch, ShieldAlert } from 'lucide-react'
import Link from 'next/link'
import { CreateInvestigationDialog } from '@/components/app/create-investigation-dialog'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const CAPABILITIES = [
  { icon: ScanSearch, title: 'Evidence analysis', text: 'Parse CSV, JSON and log evidence into a hashed, chronological event record.' },
  { icon: ShieldAlert, title: 'Anomaly detection', text: 'Transparent rules flag failed-login bursts, unfamiliar IPs and unusual transfers.' },
  { icon: Network, title: 'Connection mapping', text: 'Link accounts, IPs and devices that genuinely co-occur across evidence files.' },
]

export default function HomePage() {
  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col">
      <section className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-8 px-4 py-20 text-center">
        <p className="rounded-full border border-violet/40 bg-violet/10 px-4 py-1.5 text-xs font-medium tracking-[0.2em] text-lavender uppercase backdrop-blur-md">
          Cyber investigation & digital forensics
        </p>
        <h1 className="font-serif text-6xl leading-none font-semibold tracking-tight text-balance text-foreground drop-shadow-[0_4px_40px_rgb(118_43_255/0.45)] sm:text-7xl md:text-8xl">
          TraceMind AI
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-pretty text-[#d6d3ea] md:text-xl">
          An AI-powered platform to analyse cyber evidence, detect anomalies and uncover connections across investigations.
        </p>
        <div className="flex flex-col items-center gap-3 sm:flex-row">
          <CreateInvestigationDialog
            trigger={
              <Button className="h-11 gap-2 rounded-full px-6 text-base shadow-[0_0_32px_rgb(118_43_255/0.55)] hover:bg-violet-bright">
                Start Investigation <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            }
          />
          <Link
            href="/dashboard"
            className={cn(buttonVariants({ variant: 'outline' }), 'h-11 rounded-full border-border bg-panel px-6 text-base backdrop-blur-md')}
          >
            Explore Dashboard
          </Link>
        </div>
      </section>

      <section aria-label="Capabilities" className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-3 px-4 pb-16 md:grid-cols-3">
        {CAPABILITIES.map(({ icon: Icon, title, text }) => (
          <div key={title} className="glass flex gap-3 rounded-xl p-4 text-left">
            <Icon className="mt-0.5 size-5 shrink-0 text-lavender" aria-hidden="true" />
            <div className="flex flex-col gap-1">
              <h2 className="text-sm font-semibold text-foreground">{title}</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">{text}</p>
            </div>
          </div>
        ))}
      </section>

      <footer className="border-t border-hairline px-4 py-4 text-center text-xs text-muted-foreground">
        Prototype for demonstration. Data is stored in this browser only and the included case uses synthetic evidence.
      </footer>
    </div>
  )
}
