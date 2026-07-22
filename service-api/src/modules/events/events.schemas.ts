import { z } from 'zod'

/** What the frontend's api.track sends: an event name plus free-form props. */
export const trackEventSchema = z
  .object({
    event: z
      .string({ required_error: 'event is required' })
      .trim()
      .min(1, 'event must not be empty')
      .max(100, 'event must be at most 100 characters'),
    props: z.record(z.unknown()).optional(),
  })
  .strict()

export type TrackEventInput = z.infer<typeof trackEventSchema>
