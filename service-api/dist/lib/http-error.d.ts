import type { NextFunction, Request, Response } from 'express';
export declare class HttpError extends Error {
    readonly status: number;
    readonly code: string;
    constructor(status: number, code: string, message: string);
}
export declare function errorHandler(error: unknown, _req: Request, res: Response, next: NextFunction): void;
//# sourceMappingURL=http-error.d.ts.map