class OracleCheckpointFailure extends Error {
  constructor(law, checkpoint, cause) {
    super(`${law} at ${checkpoint}: ${String(cause)}`, { cause });
    this.law = law;
    this.checkpoint = checkpoint;
    this.name = `OracleCheckpointFailure`;
  }
}
function atOracleCheckpoint(law, checkpoint, compare) {
  try {
    return compare();
  } catch (error) {
    throw new OracleCheckpointFailure(law, checkpoint, error);
  }
}
function primaryFingerprint(error) {
  if (error instanceof AggregateError && error.errors.length > 0)
    return primaryFingerprint(error.errors[0]);
  if (error instanceof OracleCheckpointFailure)
    return JSON.stringify([`comparison`, error.law, error.checkpoint]);
  return JSON.stringify([
    `unmarked`,
    typeof error,
    error instanceof Error ? error.name : null,
    error instanceof Error ? error.message : String(error)
  ]);
}
class OracleFailureReport extends AggregateError {
  constructor(original, reduced, nonReproducing) {
    super([], `Oracle reduction reproduced the original failure`, {
      cause: original.error
    });
    this.original = original;
    this.reduced = reduced;
    this.nonReproducing = nonReproducing;
    Object.defineProperties(this, {
      errors: {
        get: () => [
          original.error,
          ...reduced.error === original.error ? [] : [reduced.error],
          ...nonReproducing.map((failure) => failure.error)
        ]
      },
      message: {
        get: () => `Oracle reduction reproduced the original failure ${original.fingerprint}
Original trace: ${original.trace}
Reduced trace: ${reduced.trace}` + (nonReproducing.length ? `
Non-reproducing reductions: ${nonReproducing.map((failure) => failure.fingerprint).join(`; `)}` : ``)
      }
    });
    this.name = `OracleFailureReport`;
  }
}
function createOracleFailureFidelity(describeHistory = (history) => JSON.stringify(history)) {
  let original;
  let reduced;
  const nonReproducing = [];
  return {
    async run(history, body) {
      const trace = describeHistory(history);
      try {
        await body();
      } catch (error) {
        const failure = { fingerprint: primaryFingerprint(error), trace, error };
        original ??= failure;
        if (failure.fingerprint !== original.fingerprint) {
          nonReproducing.push(failure);
          return;
        }
        reduced = failure;
        throw new OracleFailureReport(original, failure, nonReproducing);
      }
    },
    async assert(campaign) {
      try {
        await campaign();
      } catch (error) {
        if (original === void 0 || reduced === void 0) throw error;
        const report = new OracleFailureReport(
          original,
          reduced,
          nonReproducing
        );
        throw new AggregateError(
          [error, report],
          `${String(error)}
${report.message}`,
          { cause: error }
        );
      }
    }
  };
}
export {
  OracleCheckpointFailure,
  OracleFailureReport,
  atOracleCheckpoint,
  createOracleFailureFidelity
};
//# sourceMappingURL=oracle-failure-fidelity.js.map
