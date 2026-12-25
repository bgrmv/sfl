import { z } from 'zod';

import { EnumRole } from './constants';

/** The body of `POST /roles`. The site does not call it, so the schema is not shared. */
export const roleInputSchema = z.object({
  name: z.enum(EnumRole),
  description: z.string().trim().max(500).optional(),
});
export type RoleInput = z.infer<typeof roleInputSchema>;
