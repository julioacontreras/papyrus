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
};
//# sourceMappingURL=env.d.ts.map