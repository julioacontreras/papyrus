export declare const env: {
    readonly port: number;
    readonly nodeEnv: string;
    readonly isProduction: boolean;
    /**
     * Secure cookies require HTTPS, which dev does not have. Defaults to on in
     * production and off elsewhere, rather than to a single value that someone
     * has to remember to flip.
     */
    readonly cookieSecure: boolean;
    /**
     * Dev-only CORS origin for the frontend dev server. In production the
     * frontend is served behind the same origin, so CORS stays off there.
     */
    readonly corsOrigin: string;
    /** service-payments standalone server; billing routes proxy through it. */
    readonly paymentsServiceUrl: string;
};
//# sourceMappingURL=env.d.ts.map