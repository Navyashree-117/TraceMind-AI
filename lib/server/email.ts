import { config } from './env'

interface Mail {
  to: string
  subject: string
  text: string
}

async function send(mail: Mail) {
  if (config.emailDriver === 'console' || !config.resendApiKey) {
    console.info(`[email:console] to=${mail.to} subject="${mail.subject}"\n${mail.text}`)
    return
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: config.emailFrom,
      to: [mail.to],
      subject: mail.subject,
      text: mail.text,
    }),
  })
  if (!res.ok) {
    console.error('[email] Resend rejected the message', res.status, await res.text().catch(() => ''))
  }
}

export async function sendPasswordResetEmail(to: string, resetUrl: string) {
  await send({
    to,
    subject: 'Reset your TraceMind AI password',
    text: [
      'A password reset was requested for your TraceMind AI account.',
      '',
      `Reset your password within 30 minutes: ${resetUrl}`,
      '',
      'If you did not request this, you can ignore this email.',
    ].join('\n'),
  })
}
