import { RunDetails } from 'fast-check';
export type OracleReplayWitness = {
    property: string;
    seed: number;
    path: string | undefined;
    numRuns: number;
    failed: boolean;
};
/**
 * Record a guarded replay witness for an owner that runs its property with
 * `fc.check`. fast-check calls reporters only from `fc.assert`, so such an
 * owner records its run details itself. It never throws: the owner keeps its
 * own failure analysis.
 */
export declare function recordOracleReplay<T>(property: string, details: RunDetails<T>): void;
/** A completed finite-history comparison has no fast-check RunDetails. */
export declare function recordOracleFiniteReplay(property: string, { seed, path, failed }: {
    seed: number;
    path: string;
    failed: boolean;
}): void;
/**
 * Attach a witness only when the guarded runner's property, seed, and path all
 * match. Constructing fast-check options is not evidence that a property ran.
 * The reporter records fast-check's completed run details, then preserves its
 * native failure formatting and cause policy instead of turning instrumentation
 * into a second assertion engine.
 */
export declare function oracleReplayReporter(property: string, seed: number, path: string): {
    asyncReporter?: <T>(details: RunDetails<T>) => Promise<void>;
    reporter?: <T>(details: RunDetails<T>) => void;
};
