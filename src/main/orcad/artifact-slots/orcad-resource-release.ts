import { z } from 'zod'

const Sha256Schema = z.string().regex(/^[a-f0-9]{64}$/u)
const ReleaseUrlSchema = z.url().refine(
  (value) => {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password && !url.hash
  },
  { message: 'Remote resources require an HTTPS URL without embedded credentials or a fragment' }
)

export const ORCAD_RESOURCE_RELEASE_FILENAME = 'orcad-resources.json'

export const OrcadResourceReleaseSchema = z.object({
  schemaVersion: z.literal(1),
  appVersion: z.string().min(1),
  targets: z
    .record(
      z.string(),
      z.object({
        url: ReleaseUrlSchema,
        archiveSha256: Sha256Schema,
        templateManifestSha256: Sha256Schema
      })
    )
    .refine((targets) => Object.keys(targets).length > 0, {
      message: 'Remote resources require a target'
    })
})

export type OrcadResourceRelease = z.infer<typeof OrcadResourceReleaseSchema>
