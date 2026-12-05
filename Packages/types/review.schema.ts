import { z } from 'zod';

export const reviewInputSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(3).max(100),
  body: z.string().trim().min(10).max(2000),
  displayName: z.string().trim().min(2).max(50),
  images: z.array(z.string().url()).max(5),
});

export type ReviewInput = z.infer<typeof reviewInputSchema>;
