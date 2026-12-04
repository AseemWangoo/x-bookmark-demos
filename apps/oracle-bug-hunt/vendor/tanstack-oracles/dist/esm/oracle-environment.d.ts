type OracleEnvironment = Record<string, string | undefined>;
export type OracleSettings = {
    prefix: string;
    registry: ReadonlySet<string> | undefined;
    retired: ReadonlyArray<string>;
};
export declare const defaultOracleSettings: OracleSettings;
/**
 * The configuration in force. Every read goes through here, so a read before
 * the first configuration marks the defaults as read.
 */
export declare function oracleSettings(): OracleSettings;
/** Whether something read the defaults before any configuration. */
export declare function oracleDefaultsRead(): boolean;
/** Puts a checked configuration, and the replay environment read under it, in force. */
export declare function installOracleSettings(next: OracleSettings, replay: RunConfig): void;
/** The name of one oracle environment variable, such as `SEED`. */
export declare function oracleEnvName(setting: string): string;
export type OracleReplayConfig = {
    campaignSeed: number | undefined;
    replayPath: string | undefined;
    replayProperty: string | undefined;
    /**
     * The random unit a path replay runs, such as `random seed: generated`;
     * every other test of the property stands aside.
     */
    replayUnit?: string | undefined;
};
export type RunConfig = OracleReplayConfig & {
    multiplier: number;
    calibration: string | undefined;
    witness: string | undefined;
    witnessMode: string | undefined;
};
/** The replay environment the configuration read, read now if none did. */
export declare function replayConfig(): RunConfig;
/**
 * Whether `next` would change what an oracle read decided from: the replay
 * selection, or the calibration variable read with it.
 */
export declare function changesReadSelection(next: RunConfig): boolean;
export declare function assertRegisteredIn(within: OracleSettings, property: string): void;
export declare function readRunConfig(environment: OracleEnvironment, within: OracleSettings): RunConfig;
export {};
