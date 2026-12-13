import { z } from 'zod'
import {
  CATEGORIES,
  PRIORITIES,
  REPORT_TYPES,
  STATUSES,
  type FindingClassification,
} from '@/lib/types'

export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address.').max(254)
export const passwordSchema = z.string().min(8, 'Password must be at least 8 characters.').max(200)

export const signUpSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(120),
  email: emailSchema,
  password: passwordSchema,
})

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required.').max(200),
})

export const profileSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(120),
})

export const changePasswordSchema = z.object({
  current: z.string().min(1, 'Current password is required.').max(200),
  next: passwordSchema,
})

export const resetRequestSchema = z.object({ email: emailSchema })
export const resetConfirmSchema = z.object({
  token: z.string().min(20).max(500),
  password: passwordSchema,
})

const investigationInput = {
  title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(120),
  description: z.string().max(2000).default(''),
  category: z.enum([...CATEGORIES] as [string, ...string[]]),
  priority: z.enum([...PRIORITIES] as [string, ...string[]]),
  notes: z.string().max(5000).default(''),
}

export const createInvestigationSchema = z.object(investigationInput)

export const updateInvestigationSchema = z
  .object({
    title: investigationInput.title.optional(),
    description: investigationInput.description.optional(),
    category: investigationInput.category.optional(),
    priority: investigationInput.priority.optional(),
    status: z.enum([...STATUSES] as [string, ...string[]]).optional(),
    notes: investigationInput.notes.optional(),
  })
  .strict()

export const classificationSchema = z.enum([
  'unreviewed',
  'confirmed-suspicious',
  'needs-follow-up',
  'benign',
]) satisfies z.ZodType<FindingClassification>

export const reportTypeSchema = z.enum(REPORT_TYPES)

export const settingsSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    role: z.string().trim().max(80).optional(),
    organisation: z.string().trim().max(160).optional(),
    timezoneDisplay: z.enum(['UTC', 'Local']).optional(),
    notifyHighSeverity: z.boolean().optional(),
    notifyEvidenceProcessed: z.boolean().optional(),
    notifyReportReady: z.boolean().optional(),
    reduceMotion: z.boolean().optional(),
    backgroundIntensity: z.enum(['standard', 'subtle']).optional(),
  })
  .strict()

export const questionSchema = z.object({
  question: z.string().trim().min(2, 'Ask a question.').max(2000),
})

export const timelineQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  type: z.string().trim().max(80).optional(),
  evidenceId: z.string().trim().max(64).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  risk: z.enum(['flagged', 'clear']).optional(),
  limit: z.coerce.number().int().min(1).max(5000).default(5000),
})
