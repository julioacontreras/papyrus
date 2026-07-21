import { authService } from '@folio/auth';
import { ACCESS_COOKIE } from '../utils/cookies.js';
import { HttpError } from '../utils/http-error.js';
/**
 * The only way a request acquires an identity. It reads the signed cookie and
 * nothing else — no `X-User-Id` header, no body field, no query parameter.
 * Downstream handlers may treat `req.user` as trustworthy precisely because
 * this is the sole writer.
 */
export async function requireAuth(req, _res, next) {
    try {
        const token = req.cookies?.[ACCESS_COOKIE];
        if (typeof token !== 'string' || token.length === 0) {
            throw new HttpError(401, 'UNAUTHENTICATED', 'Authentication required');
        }
        const user = await authService.authenticate(token);
        if (user === null) {
            throw new HttpError(401, 'UNAUTHENTICATED', 'Authentication required');
        }
        req.user = user;
        next();
    }
    catch (error) {
        next(error);
    }
}
/** Narrowing helper so handlers do not have to re-check what requireAuth guaranteed. */
export function currentUser(req) {
    if (!req.user) {
        throw new HttpError(401, 'UNAUTHENTICATED', 'Authentication required');
    }
    return req.user;
}
//# sourceMappingURL=require-auth.js.map