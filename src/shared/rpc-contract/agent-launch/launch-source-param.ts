import { z } from 'zod'

/** Keep launch sources open. older hosts must not reject launches over a newer client’s surface name.
 * Resolve unknown labels leniently where consumed. */
export const LaunchSourceParam = z.string()
