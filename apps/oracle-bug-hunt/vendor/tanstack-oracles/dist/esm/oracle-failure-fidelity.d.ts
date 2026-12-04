/**
 * Preserve an oracle's first violated law and checkpoint while fast-check
 * reduces its input (oracle rubric ORC-010). These are test-harness facts, not
 * production state. A different failure is a diagnostic, not a reproduction.
 */
export declare class OracleCheckpointFailure extends Error {
    readonly law: string;
    readonly checkpoint: string;
    constructor(law: string, checkpoint: string, cause: unknown);
}
/** Mark a synchronous comparison; asynchronous driver actions remain separate. */
export declare function atOracleCheckpoint<T>(law: string, checkpoint: string, compare: () => T): T;
interface FailureEvidence {
    fingerprint: string;
    trace: string;
    error: unknown;
}
export declare class OracleFailureReport extends AggregateError {
    readonly original: FailureEvidence;
    readonly reduced: FailureEvidence;
    readonly nonReproducing: ReadonlyArray<FailureEvidence>;
    constructor(original: FailureEvidence, reduced: FailureEvidence, nonReproducing: ReadonlyArray<FailureEvidence>);
}
/** One instance belongs to one campaign, including its shrink attempts. */
export declare function createOracleFailureFidelity<THistory>(describeHistory?: (history: THistory) => string): {
    run(history: THistory, body: () => void | Promise<void>): Promise<void>;
    assert(campaign: () => Promise<void>): Promise<void>;
};
export {};
