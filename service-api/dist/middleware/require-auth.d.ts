import type { NextFunction, Request, Response } from 'express';
import type { PublicUser } from '@folio/auth';
declare global {
    namespace Express {
        interface Request {
            user?: PublicUser;
        }
    }
}
/**
 * The only way a request acquires an identity. It reads the signed cookie and
 * nothing else — no `X-User-Id` header, no body field, no query parameter.
 * Downstream handlers may treat `req.user` as trustworthy precisely because
 * this is the sole writer.
 */
export declare function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void>;
/** Narrowing helper so handlers do not have to re-check what requireAuth guaranteed. */
export declare function currentUser(req: Request): PublicUser;
//# sourceMappingURL=require-auth.d.ts.map