import { Router } from 'express';
/**
 * Auth endpoints as the frontend sees them, mounted under /api/auth.
 * Thin translations over @folio/auth's service layer — every auth decision
 * (hashing, rotation, reuse detection) lives in service-auth.
 *
 *   POST /api/auth/register  201  create account, sign in
 *   POST /api/auth/login     200  exchange credentials for cookies
 *   POST /api/auth/refresh   200  rotate the refresh token, reissue both
 *   POST /api/auth/logout    204  revoke this device's token family
 *   GET  /api/auth/me        200  the signed-in user + subscription verdict
 */
export declare const authRouter: Router;
//# sourceMappingURL=auth.routes.d.ts.map