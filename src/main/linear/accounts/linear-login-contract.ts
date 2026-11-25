import { z } from 'zod'

export const LinearLoginSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresAt: z.number().positive(),
  clientId: z.string().min(1)
})

export type LinearLogin = z.infer<typeof LinearLoginSchema>
