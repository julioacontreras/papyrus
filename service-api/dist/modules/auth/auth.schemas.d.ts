import { z } from 'zod';
/**
 * Validation happens at the edge so the service never sees a shape it did not
 * ask for. Kept here rather than in @folio/auth because these are HTTP request
 * contracts — the frontend imports the same rules to validate its forms.
 */
export declare const registerSchema: z.ZodObject<{
    email: z.ZodString;
    password: z.ZodString;
}, "strip", z.ZodTypeAny, {
    email: string;
    password: string;
}, {
    email: string;
    password: string;
}>;
export declare const loginSchema: z.ZodObject<{
    email: z.ZodString;
    password: z.ZodString;
}, "strip", z.ZodTypeAny, {
    email: string;
    password: string;
}, {
    email: string;
    password: string;
}>;
export type RegisterBody = z.infer<typeof registerSchema>;
export type LoginBody = z.infer<typeof loginSchema>;
//# sourceMappingURL=auth.schemas.d.ts.map