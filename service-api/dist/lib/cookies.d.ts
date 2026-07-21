import type { Response } from 'express';
import type { TokenPair } from '@folio/auth';
/**
 * Tokens live in httpOnly cookies, never in a body the frontend could store
 * in localStorage. That removes XSS-readable credentials from the design
 * rather than mitigating them.
 */
export declare const ACCESS_COOKIE = "at";
export declare const REFRESH_COOKIE = "rt";
/** Scoped to the refresh endpoint: the browser will not attach it elsewhere. */
export declare const REFRESH_COOKIE_PATH = "/api/auth/refresh";
export declare function setAuthCookies(res: Response, tokens: TokenPair): void;
/** Clearing must repeat path and flags exactly, or the browser keeps the cookie. */
export declare function clearAuthCookies(res: Response): void;
//# sourceMappingURL=cookies.d.ts.map