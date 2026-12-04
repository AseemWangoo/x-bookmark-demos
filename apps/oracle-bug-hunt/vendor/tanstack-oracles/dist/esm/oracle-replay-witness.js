import { appendFileSync } from "node:fs";
import { defaultReportMessage, asyncDefaultReportMessage } from "fast-check";
import { replayConfig } from "./oracle-environment.js";
function witnessChannel(property, seed, path) {
  let read;
  try {
    read = replayConfig();
  } catch {
    return void 0;
  }
  const { witness, replayProperty, campaignSeed, replayPath } = read;
  return witness !== void 0 && property === replayProperty && seed === campaignSeed && path === replayPath ? witness : void 0;
}
function appendWitness(channel, witness) {
  try {
    appendFileSync(channel, `${JSON.stringify(witness)}
`);
  } catch {
  }
}
function runWitness(property, details) {
  return {
    property,
    seed: details.seed,
    path: details.runConfiguration.path,
    numRuns: details.numRuns,
    failed: details.failed
  };
}
function recordOracleReplay(property, details) {
  const channel = witnessChannel(
    property,
    details.seed,
    details.runConfiguration.path
  );
  if (channel !== void 0)
    appendWitness(channel, runWitness(property, details));
}
function recordOracleFiniteReplay(property, { seed, path, failed }) {
  const channel = witnessChannel(property, seed, path);
  if (channel !== void 0)
    appendWitness(channel, { property, seed, path, numRuns: 1, failed });
}
function oracleReplayReporter(property, seed, path) {
  const channel = witnessChannel(property, seed, path);
  if (channel === void 0) return {};
  const record = (details) => appendWitness(channel, runWitness(property, details));
  const rethrow = (details, message) => {
    if (message === void 0) return;
    const error = new Error(message);
    Object.defineProperty(error, `cause`, {
      value: details.errorInstance,
      configurable: true,
      writable: true
    });
    throw error;
  };
  if (replayConfig().witnessMode === `sync`) {
    return {
      reporter: (details) => {
        record(details);
        rethrow(details, defaultReportMessage(details));
      }
    };
  }
  return {
    asyncReporter: async (details) => {
      record(details);
      rethrow(details, await asyncDefaultReportMessage(details));
    }
  };
}
export {
  oracleReplayReporter,
  recordOracleFiniteReplay,
  recordOracleReplay
};
//# sourceMappingURL=oracle-replay-witness.js.map
