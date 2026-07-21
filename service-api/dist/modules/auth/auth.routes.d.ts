import { Router } from 'express';
/**
 * Auth endpoints. Every handler is a thin translation: validate, call
 * authService, move the result into cookies. No auth decision is made here.
 *
 *   POST /auth/register  201  create account, sign in
 *   POST /auth/login     200  exchange credentials for cookies
 *   POST /auth/refresh   200  rotate the refresh token, reissue both
 *   POST /auth/logout    204  revoke this device's token family
 *   GET  /auth/me        200  the signed-in user
 */
export declare const authRouter: Router;
//# sourceMappingURL=auth.routes.d.ts.map