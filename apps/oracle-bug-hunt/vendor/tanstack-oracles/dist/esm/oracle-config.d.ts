import { oracleReplayReporter } from './oracle-replay-witness.js';
import { fixedSeedKey } from './oracle-route.js';
import { OracleReplayConfig } from './oracle-environment.js';
type OracleEnvironment = Record<string, string | undefined>;
export type { OracleReplayConfig } from './oracle-environment.js';
export { oracleFixedSeed, oracleRoute, oracleRouteOf } from './oracle-route.js';
export type { OracleRoute } from './oracle-route.js';
/**
 * The options of `configureOracles`, which a project calls once, before its
 * oracles run. Each is optional, and the defaults accept every property id
 * under the `ORACLE` prefix.
 */
export interface OracleConfigurationOptions {
    /**
     * The prefix of every oracle environment variable: `${envPrefix}_SEED`,
     * `${envPrefix}_PATH`, `${envPrefix}_PROPERTY`, `${envPrefix}_UNIT`,
     * `${envPrefix}_RUNS_MULTIPLIER`, `${envPrefix}_CALIBRATION`,
     * `${envPrefix}_REPLAY_WITNESS`, and `${envPrefix}_REPLAY_WITNESS_MODE`. A project with its own prefix keeps its
     * variable names by passing it here.
     *
     * Three names stay fixed whatever the prefix, because tooling reads them
     * across projects rather than a project setting them: `ORACLE_MANIFEST`
     * (a collect-only run records each registration there), and the
     * `ORACLE_SEED` tag that campaigns print in their logs.
     */
    envPrefix?: string;
    /**
     * The property ids that a project's oracles may name. A replay of an id
     * outside the registry, or a property that declares one, fails. Without a
     * registry, every id is accepted.
     */
    registry?: Iterable<string>;
    /**
     * Replay variables that an earlier version of a project read. Nothing reads
     * them now, so a command that still sets one would run the full campaigns
     * and appear to pass. Reading the config rejects them instead.
     */
    retiredVariables?: Iterable<string>;
}
/**
 * Sets the environment prefix, the property registry, and the retired
 * variables for this process, and reads the replay environment under them. A
 * malformed replay environment throws here, so a project that configures its
 * oracles at import fails at import. Everything is checked before anything
 * changes: a call that throws leaves the previous configuration in place. A
 * project calls it before its oracles read their configuration; a first call
 * that changes the defaults after an oracle read them throws. Every read
 * counts: a replay selection, a registry check (an `oracleProperty`
 * registration makes one), and a variable name. Once an oracle read the
 * replay selection, a call that would change it throws (maintainer decision,
 * 2026-11-08); a later call that keeps it replaces the rest of the
 * configuration.
 */
export declare function configureOracles({ envPrefix, registry: propertyIds, retiredVariables: retired, }?: OracleConfigurationOptions): void;
export declare function validateOraclePropertyRegistry(properties: ReadonlyArray<string>): ReadonlySet<string>;
export declare function assertRegisteredOracleProperty(property: string): void;
/**
 * The replay selection and run multiplier. Without an environment, the ones
 * the configuration read, which every replay condition uses; with one, that
 * environment's, read under the configuration in force. The result is a
 * frozen copy, so no caller can change what the replay conditions read.
 */
export declare function readOracleRunConfig(environment?: OracleEnvironment): Readonly<OracleReplayConfig & {
    multiplier: number;
}>;
type OracleRunParameters = {
    numRuns: number;
    seed?: number;
    path?: string;
    /** A seed declared fixed, which `oracleRouteOf` reads. */
    [fixedSeedKey]?: number;
} & ReturnType<typeof oracleReplayReporter>;
export declare function oracleRandomParameters<TExample>(numRuns: number, replay: OracleReplayConfig | number | undefined, property: string | undefined, examples: ReadonlyArray<TExample>): OracleRunParameters & {
    examples: Array<TExample>;
};
export declare function oracleRandomParameters(numRuns: number, replay: OracleReplayConfig | number | undefined, property?: string): OracleRunParameters;
/**
 * Run parameters with examples added. fast-check runs the examples first and
 * counts them in numRuns, so they come on top of the random runs: the
 * examples never displace one. A path replay runs one recorded history, which
 * can be an example.
 */
export declare function withOracleFixedHistories<TParameters extends {
    numRuns: number;
    path?: string;
}, TExample>(parameters: TParameters, examples: ReadonlyArray<TExample>): TParameters & {
    examples: Array<TExample>;
};
/**
 * Replay selection.
 *
 * A path replay runs one property's recorded history. Every other test
 * stands aside, so the replay reports only that history. A seed without a
 * path only reseeds the random campaigns, so every test still runs. These
 * helpers are the only replay conditions that the `oracle/no-disabled` lint
 * rule accepts. Each is false in an ordinary run, so no replay selection can
 * switch an oracle test off there.
 */
/** Whether a path replay is selected. */
export declare function oracleReplayRequested(): boolean;
/**
 * Whether a path replay of a property outside `properties` is selected. A
 * test that serves several properties' replays passes all of them.
 */
export declare function oracleReplaySkips(...properties: ReadonlyArray<string>): boolean;
/**
 * The registration to use for a test that stands aside during another
 * test's replay: its `skip` form while that replay runs, and itself
 * otherwise. Without `properties`, the test stands aside during every path
 * replay. With them, it runs only when no path replay is selected or the
 * replay selects one of them.
 */
export declare function oracleReplayTest<TRegistration extends {
    skip: unknown;
}>(registration: TRegistration, ...properties: ReadonlyArray<string>): TRegistration;
/**
 * The registration for a calibration witness. During a path replay of
 * `property`, the calibration variable selects a mutant that the main
 * property runs against, and the witness for that `fault` checks the
 * failure. The witness runs in ordinary runs and in that calibration replay.
 * It stands aside during every other path replay, where it has nothing to
 * check.
 */
export declare function oracleCalibrationTest<TRegistration extends {
    skip: unknown;
}>(registration: TRegistration, property: string, fault: string): TRegistration;
/** Keeps ordinary CI bounded while allowing long randomized oracle campaigns. */
export declare function oracleRuns(baseRuns: number): number;
/**
 * Reseeds broad randomized properties when a campaign seed is supplied.
 * `examples` run first in every run, on top of the base runs. A site that
 * spreads these options and sets fast-check's `examples` itself runs them
 * inside the base runs instead, so they displace random histories.
 */
export declare function oraclePropertyOptions<TExample>(baseRuns: number, property: string | undefined, options: {
    examples: ReadonlyArray<TExample>;
}): OracleRunParameters & {
    examples: Array<TExample>;
};
export declare function oraclePropertyOptions(baseRuns: number, property?: string): OracleRunParameters;
