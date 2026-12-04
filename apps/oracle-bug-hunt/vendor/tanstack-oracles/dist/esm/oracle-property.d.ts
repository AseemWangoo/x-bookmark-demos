import { default as fc } from 'fast-check';
/** A law and where it comes from. */
export interface OracleLaw {
    /** The promise, stated so that a reader could predict an observation. */
    statement: string;
    /** The contract document and section, or the maintainer decision. */
    authority: string;
    /** What this property does not establish. */
    limits: string;
}
/** One recorded public fact, at the checkpoint where the contract owes it. */
export interface Observation {
    checkpoint: string;
    value: unknown;
}
/** The check's judgment of one history. */
export type Verdict = {
    kind: `pass`;
} | {
    kind: `violation`;
    checkpoint: string;
    difference: string;
    /** The law broken, which shrinking preserves. Defaults to the checkpoint. */
    law?: string;
    /** The observed and owed values, which the failure shows as a diff. */
    values?: {
        actual: unknown;
        expected: unknown;
    };
    /** A driver error that came after the violated checkpoint. */
    cause?: unknown;
};
export declare const pass: Verdict;
export declare function violation(checkpoint: string, difference: string, law?: string, values?: {
    actual: unknown;
    expected: unknown;
}): Verdict;
/**
 * One exact comparison: a violation of `law` at `checkpoint` when `actual` is
 * not deep-equal to `expected`, with both values attached so the failure
 * shows a diff; otherwise undefined, so comparisons chain as
 * `return differs(...) ?? differs(...) ?? pass`. Two data values are equal
 * when they are the same data, whatever order their object keys and Map and
 * Set entries come in: undefined-versus-absent fields and `-0` count, and a
 * prototype does not, so data from another realm equals data built here.
 * Values outside the data domain compare by Node's `isDeepStrictEqual`.
 */
export declare function differs(checkpoint: string, law: string, actual: unknown, expected: unknown, difference?: string): Verdict | undefined;
/**
 * History checking against allowed cuts.
 * A model can often name, in order, the states an observer may see after a
 * step without fixing which of them it sees: a publication may skip a state
 * but never go back to an earlier one. `forwardCut` returns the index of the
 * first cut at or after `from` that equals `observed`, or -1 when the
 * observation is no allowed state ahead of `from`. The caller keeps the
 * returned index as the next `from`.
 */
export declare function forwardCut<TState>(cuts: ReadonlyArray<TState>, observed: TState, from: number, same: (allowed: TState, observed: TState) => boolean): number;
export declare function withinTurns(promise: Promise<unknown>, turns: number): Promise<boolean>;
/**
 * A schedule as plain data. `scheduleFrom(choices)` orders promises the way
 * fast-check's `fc.scheduler()` does, with the same method names, but its
 * decisions are a list of numbers in the history. A task belongs to a queue
 * (its label's text before the first space, unless `queue` names one), and a
 * queue releases its tasks in the order they were scheduled, as a storage
 * engine completes one store's operations in order. At each step the schedule
 * releases the oldest task of queue `choices[step] % queues`, counting the
 * queues that have a pending task in the order they first did, and the oldest
 * task overall once the choices run out. A choice is a nonnegative integer:
 * any other number names no queue, so `scheduleFrom` throws when it is called
 * with one. A history that holds the choices replays exactly, shrinks
 * like any array, can be a fixed or constructed history, and prints as JSON; a
 * `fc.scheduler()` value does none of these (it is consumed as it runs, its
 * clones do not reproduce, and it is never a member of its own language).
 */
export interface DataScheduler {
    /** A promise that settles like `promise`, once the schedule releases it. */
    schedule: <T>(promise: Promise<T> | T, label?: string, queue?: string) => Promise<T>;
    /** Releases one pending task and waits for its continuations. */
    waitOne: () => Promise<void>;
    /** Releases tasks until none is pending, including ones they schedule. */
    waitIdle: () => Promise<void>;
    /** The labels of released tasks, in release order. */
    released: () => ReadonlyArray<string>;
}
export declare function scheduleFrom(choices: ReadonlyArray<number>): DataScheduler;
/**
 * The check found a history whose observations the law does not allow.
 * `actual` and `expected` are the fields Vitest reads to print a diff.
 */
export declare class OracleViolation extends Error {
    name: string;
    actual?: unknown;
    expected?: unknown;
    showDiff?: boolean;
}
/**
 * A model threw on a trace that a driver error or a controlled-clock spin cut
 * short. Models must accept any prefix of a trace, so this is the model's
 * defect, not a verdict about production. Its `cause` is the model's error,
 * and `driverError` the driver's, often production's own crash, which its
 * message also quotes.
 */
export declare class OracleModelError extends Error {
    name: string;
    driverError?: unknown;
}
/**
 * The same shape with every property read-only, so a literal that a
 * `const` type parameter infers (readonly tuples included) is a valid
 * result of `build`. A function-valued property keeps its type: a mapped
 * type over a function has no keys, so it would accept any value there.
 * The history itself is still a `THistory`.
 */
export type ReadonlyHistory<T> = T extends (...args: Array<never>) => unknown ? T : T extends object ? {
    readonly [K in keyof T]: ReadonlyHistory<T[K]>;
} : T;
/**
 * A history built from a generated one so that it reaches the states the
 * laws need. The driver reports reached states with `observe("reach", state)`.
 */
export interface ConstructedHistory<THistory> {
    name: string;
    enters: ReadonlyArray<string>;
    /**
     * Returns the history, which may be written as a literal: under `const`
     * inference, that literal is read-only (`ReadonlyHistory`).
     */
    build: (generated: THistory) => THistory | ReadonlyHistory<THistory>;
    /**
     * This history's own number of bases drawn from the run's random seed,
     * which replaces the property's `drawnBases` for it: for a history whose
     * one base already takes most of a CI job. A whole number of at least 0.
     */
    drawnBases?: number;
}
/**
 * A declared state: its name, or its name and the production probe that marks
 * it (`package#name`). A probe-bound state's reach is the agreement between
 * the property's `predict` and the probe's entries.
 */
export type DeclaredState = string | {
    name: string;
    probe: string;
};
/** Select one existing history; a binding never searches for another. */
export type CalibrationHistory = {
    constructed: string;
} | {
    fixed: string;
} | {
    enumerated: number | string;
};
/** Clean premises for the two automatic forced-probe controls. */
export interface ProbeHistories {
    /** Inferred from the unique construction entering this state when omitted. */
    entered?: CalibrationHistory;
    /** There is no unique default for a history that does not enter a state. */
    notEntered: CalibrationHistory;
}
export interface GeneratedHistories<THistory> {
    arbitrary: fc.Arbitrary<THistory>;
    /**
     * The declared states the laws depend on (ORC-015). Each must be named by a
     * constructed history, so every campaign reaches it. Each campaign reports
     * how many histories entered each one, including none.
     */
    states?: ReadonlyArray<DeclaredState>;
    /**
     * States that are counted but not required. A reached state outside
     * `states` and `measured` fails, so a misspelled state cannot pass unseen.
     */
    measured?: ReadonlyArray<DeclaredState>;
    /** The base run budget of each campaign, scaled by the run multiplier. */
    runs: number;
    /** One fixed-seed campaign per seed, beside the random campaign. */
    fixedSeeds: ReadonlyArray<number>;
    constructed?: ReadonlyArray<ConstructedHistory<THistory>>;
    /**
     * How many bases each constructed history runs in each campaign: the first
     * `bases` draws of the arbitrary's sample at the campaign's seed plus the
     * history's index, each built into one history. A whole number of at least
     * 1; 5 when absent.
     */
    bases?: number;
    /**
     * How many more bases each constructed history runs in each campaign,
     * after its `bases` fixed ones: draws `bases` to `bases + drawnBases - 1`
     * of the arbitrary's sample at the run's random seed (the seed the random
     * units run and the `ORACLE_SEED` line logs) plus the history's index. So
     * a costly property can keep one fixed base and still vary its others from
     * run to run. A whole number of at least 0; 0 when absent.
     */
    drawnBases?: number;
    fixed?: ReadonlyArray<FixedHistory<THistory>>;
}
/**
 * Every legal history in a fixed order, with the states the laws depend on.
 * Every history runs, so each state in `states` must be entered by at least
 * one of them; the `reach` test checks that and reports how many histories
 * entered each declared state (ORC-015).
 */
export interface EnumeratedHistories<THistory> {
    enumerated: ReadonlyArray<THistory>;
    states?: ReadonlyArray<string>;
    /**
     * States that are counted but not required. A reached state outside
     * `states` and `measured` fails, so a misspelled state cannot pass unseen.
     */
    measured?: ReadonlyArray<string>;
}
/** A named fixed history, such as a fixed regression, and the states it must enter. */
export interface FixedHistory<THistory> {
    name: string;
    history: THistory;
    enters?: ReadonlyArray<string>;
}
/** A wrong answer and the law that must reject it (ORC-006). */
export type Calibration<THistory, TPlan> = {
    name: string;
    /** The law the check must report. */
    law: string;
    /**
     * Text that the violation's difference must contain, or a pattern it must
     * match anywhere; a sticky (`y`) pattern matches only at its start.
     * Without it, any difference under `law` rejects the wrong answer.
     * A requirement that the empty difference holds fails registration.
     */
    difference?: string | RegExp;
    /** Run this history directly, with a stable name-derived construction seed. */
    history?: CalibrationHistory;
} & ({
    /** A corrupted copy of the trace, or undefined when nothing applies. */
    corrupt: (trace: ReadonlyArray<Observation>, plan: TPlan) => ReadonlyArray<Observation> | undefined;
} | {
    /** A mutant driver, such as production configured wrongly. */
    driver: OraclePropertyOptions<THistory, unknown, TPlan>[`driver`];
});
export interface OraclePropertyOptions<THistory, TExpected, TPlan = THistory> {
    /** A stable identifier, used in failures, the manifest, and replay. */
    id: string;
    law: OracleLaw;
    /** Every legal history in a fixed order, with or without declared states, or a generated source. */
    histories: ReadonlyArray<THistory> | EnumeratedHistories<THistory> | GeneratedHistories<THistory>;
    /** A short, unique test name for an enumerated history. */
    label?: (history: THistory) => string;
    /** The plan of concrete actions; required when Plan is not History. */
    resolve?: (history: THistory) => TPlan;
    model: (plan: TPlan, trace: ReadonlyArray<Observation>) => TExpected;
    /** The states the history entered. Defaults to the trace's `reach` values. */
    reached?: (plan: TPlan, trace: ReadonlyArray<Observation>, expected: TExpected) => Iterable<string>;
    driver: (plan: TPlan, observe: (checkpoint: string, value: unknown) => void) => Promise<void> | void;
    check: (plan: TPlan, observations: ReadonlyArray<Observation>, expected: TExpected) => Verdict;
    calibrations?: ReadonlyArray<Calibration<THistory, TPlan>>;
    /**
     * Opt each probe-bound state into direct forced controls. Entirely unbound
     * states retain search with warnings during the consumer migration.
     */
    probeHistories?: Readonly<Record<string, ProbeHistories>>;
    /**
     * Whether the history enters each probe-bound state, from the plan alone:
     * a prediction never sees the trace, so it cannot follow production.
     */
    predict?: (plan: TPlan) => Readonly<Record<string, boolean>>;
    /**
     * Each registered test's limit in milliseconds; 120 seconds by default, and
     * none at 0 or less. Each unit of a campaign stops shrinking at half of it.
     */
    timeout?: number;
    /**
     * The production code this oracle owns: a source path relative to the
     * package (`src/x.ts`), or one of its functions (`src/x.ts#run`,
     * `src/x.ts#Class.method`), whose static call tree it then owns. The gap
     * report reads this list statically, so it must be a non-empty literal
     * list of literal strings; an empty list, or any other value, fails
     * registration (maintainer decision, 2026-11-10: `oracleProperty` takes
     * `owns`).
     */
    owns?: ReadonlyArray<string>;
    /**
     * A work bound (maintainer decision, 2026-11-12: a branch that exists only
     * for speed is owed a cost law). A test's work is the number of site
     * evaluations that its instrumented production code makes, a count, never
     * a time. Under the gap report, a mutant whose work in one of this
     * property's tests is more than `ratio` times the unmodified code's work
     * in that test fails it under law `work bound`, so a mutant that deletes a
     * shortcut, and changes no observation, is killed. A plain Vitest run has
     * no unmodified run to compare with, so there the bound judges nothing.
     * `ratio` is a finite number of at least 1, read to the hundredth; 1
     * rejects any extra work. The bound is the property's, so it judges every
     * test the property registers (each fixed seed's units and the random
     * campaign's), though the gap report's directive names one of them. A
     * test that made a timer or held I/O open, whose work can follow a clock,
     * is not judged.
     */
    work?: {
        ratio: number;
    };
}
declare global {
    var __oracleObserve: ((checkpoint: string, value: unknown) => void) | undefined;
    var __oracleProbe: ((name: string, condition: unknown) => void) | undefined;
    var __oracleVerdict: ((verdict: {
        property: string;
        law: string;
        checkpoint: string;
    }) => void) | undefined;
    var __oracleWorkBound: ((ratio: number) => void) | undefined;
}
export declare function oracleProperty<const THistory, TExpected, TPlan = THistory>(options: OraclePropertyOptions<THistory, TExpected, TPlan>): void;
/**
 * Runs the rest of a driver's history on a controlled clock: timers and
 * `Date` are virtual, and macrotask turns (`setImmediate`) and microtasks
 * stay real, so in-memory work finishes between clock steps. The clock fires
 * at most `maxTimers` timers in the history; past that it stops firing them,
 * which ends a storm of timers that never goes quiet, and the history fails
 * under law `bounded clock`. Raise `maxTimers` for a legal history that needs
 * more. Call `release` in the driver's `finally`. Outside an
 * `oracleProperty` history, no history reports the spin, so `release`
 * reports the verdict itself and throws.
 */
export declare function useOracleClock({ maxTimers, }?: {
    maxTimers?: number;
}): {
    release: () => void;
};
/**
 * A value outside the data domain, in an observation or an enumerated
 * history. Its message names the value's path in the trace and its kind.
 */
export declare class OracleDataError extends Error {
    name: string;
}
