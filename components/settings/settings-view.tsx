'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/components/app/app-providers'
import { ConfirmDialog } from '@/components/app/confirm-dialog'
import { PageContainer, PageHeader, Panel, selectClass } from '@/components/app/page-primitives'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import * as authApi from '@/lib/api/auth'
import { seedDemo } from '@/lib/evidence'
import { useStore } from '@/lib/store'
import type { UserSettings } from '@/lib/types'

export function SettingsView() {
  const { user, setSession, signOut } = useAuth()
  const settings = useStore((s) => s.settings)
  const updateSettings = useStore((s) => s.updateSettings)
  const replaceAll = useStore((s) => s.replaceAll)
  const [name, setName] = useState(user?.name ?? settings.name)
  const [role, setRole] = useState(settings.role)
  const [org, setOrg] = useState(settings.organisation)
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' })
  const [busy, setBusy] = useState(false)

  if (!user) return null

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return toast.error('Name is required.')
    setBusy(true)
    try {
      if (!user!.isDemo) await authApi.updateProfileName(user!.id, name.trim())
      updateSettings({ name: name.trim(), role: role.trim(), organisation: org.trim() })
      await setSession({ ...user!, name: name.trim() })
      toast.success('Profile saved')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save profile.')
    } finally {
      setBusy(false)
    }
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault()
    if (pw.next.length < 8) return toast.error('New password must be at least 8 characters.')
    if (pw.next !== pw.confirm) return toast.error('Passwords do not match.')
    setBusy(true)
    try {
      await authApi.changePassword(user!.id, pw.current, pw.next)
      setPw({ current: '', next: '', confirm: '' })
      toast.success('Password updated')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update password.')
    } finally {
      setBusy(false)
    }
  }

  const toggle = (key: keyof UserSettings, label: string) => (
    <div className="flex items-center justify-between gap-4 py-2">
      <Label htmlFor={key} className="text-sm font-normal text-foreground">{label}</Label>
      <Switch id={key} checked={Boolean(settings[key])} onCheckedChange={(v) => updateSettings({ [key]: v } as Partial<UserSettings>)} />
    </div>
  )

  return (
    <PageContainer className="max-w-4xl">
      <PageHeader eyebrow="Account" title="Settings" description="Profile, security, notifications and workspace data." />

      <Panel title="Profile" className="scroll-mt-24" as="section">
        <form id="profile" onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="s-name">Name</Label>
            <Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="s-email">Email</Label>
            <Input id="s-email" value={user.email} disabled />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="s-role">Role</Label>
            <Input id="s-role" value={role} onChange={(e) => setRole(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="s-org">Organisation</Label>
            <Input id="s-org" value={org} onChange={(e) => setOrg(e.target.value)} autoComplete="organization" />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={busy}>Save profile</Button>
          </div>
        </form>
      </Panel>

      {!user.isDemo && (
        <Panel title="Password">
          <form onSubmit={savePassword} className="grid gap-4 sm:grid-cols-3">
            {(
              [
                ['current', 'Current password', 'current-password'],
                ['next', 'New password', 'new-password'],
                ['confirm', 'Confirm new password', 'new-password'],
              ] as const
            ).map(([k, label, ac]) => (
              <div key={k} className="flex flex-col gap-1.5">
                <Label htmlFor={`pw-${k}`}>{label}</Label>
                <Input id={`pw-${k}`} type="password" autoComplete={ac} value={pw[k]} onChange={(e) => setPw({ ...pw, [k]: e.target.value })} required />
              </div>
            ))}
            <div className="sm:col-span-3">
              <Button type="submit" variant="outline" disabled={busy}>Update password</Button>
            </div>
          </form>
        </Panel>
      )}

      <Panel title="Display & notifications">
        <div id="notifications" className="flex flex-col divide-y divide-border">
          <div className="flex items-center justify-between gap-4 py-2">
            <Label htmlFor="tz" className="text-sm font-normal">Timestamp display</Label>
            <select id="tz" value={settings.timezoneDisplay} onChange={(e) => updateSettings({ timezoneDisplay: e.target.value as 'UTC' | 'Local' })} className={selectClass}>
              <option value="UTC">UTC</option>
              <option value="Local">Local time</option>
            </select>
          </div>
          <div className="flex items-center justify-between gap-4 py-2">
            <Label htmlFor="bg" className="text-sm font-normal">Background intensity</Label>
            <select id="bg" value={settings.backgroundIntensity} onChange={(e) => updateSettings({ backgroundIntensity: e.target.value as 'standard' | 'subtle' })} className={selectClass}>
              <option value="standard">Standard</option>
              <option value="subtle">Subtle</option>
            </select>
          </div>
          {toggle('reduceMotion', 'Reduce motion')}
          {toggle('notifyHighSeverity', 'Notify on high / critical findings')}
          {toggle('notifyEvidenceProcessed', 'Notify when evidence finishes processing')}
          {toggle('notifyReportReady', 'Notify when a report is generated')}
        </div>
      </Panel>

      <Panel title="Workspace data" description="Data is scoped to your account. Deleting cannot be undone.">
        <div className="flex flex-wrap gap-2">
          {user.isDemo && (
            <Button variant="outline" onClick={async () => { await seedDemo(true); toast.success('Demo case restored') }}>
              Reset demo case
            </Button>
          )}
          <ConfirmDialog
            title="Clear all workspace data?"
            description="Deletes every investigation, evidence file, finding review, report and conversation in this workspace."
            confirmLabel="Clear data"
            onConfirm={() => {
              replaceAll({ investigations: [], evidence: [], events: [], reviews: {}, reports: [], activity: [], conversations: {}, rawFiles: {} })
              toast.success('Workspace cleared')
            }}
            trigger={<Button variant="outline">Clear workspace data</Button>}
          />
          {!user.isDemo && (
            <ConfirmDialog
              title="Delete account?"
              description="Your account and its workspace will be permanently removed."
              confirmLabel="Delete account"
              onConfirm={async () => {
                replaceAll({ investigations: [], evidence: [], events: [], reviews: {}, reports: [], activity: [], conversations: {}, rawFiles: {} })
                await authApi.deleteAccount(user.id)
                await signOut()
              }}
              trigger={<Button variant="destructive">Delete account</Button>}
            />
          )}
        </div>
      </Panel>
    </PageContainer>
  )
}
