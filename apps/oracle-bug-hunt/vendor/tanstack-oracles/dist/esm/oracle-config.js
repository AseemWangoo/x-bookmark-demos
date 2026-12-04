import { assertRegisteredIn, readRunConfig, defaultOracleSettings, oracleDefaultsRead, changesReadSelection, replayConfig, oracleSettings, installOracleSettings } from "./oracle-environment.js";
import { oracleReplayReporter } from "./oracle-replay-witness.js";
import { fixedSeedKey, oracleFixedSeed } from "./oracle-route.js";
import { oracleRoute, oracleRouteOf } from "./oracle-route.js";
function configureOracles({
  envPrefix = `ORACLE`,
  registry: propertyIds,
  retiredVariables: retired = []
} = {}) {
  if (!/^[A-Z][A-Z0-9_]*$/.test(envPrefix)) {
    throw new Error(
      `configureOracles: envPrefix must be an upper-case name such as ORACLE (letters, digits, and underscores, starting with a letter), not ${JSON.stringify(envPrefix)}`
    );
  }
  const candidate = {
    prefix: envPrefix,
    registry: propertyIds === void 0 ? void 0 : validateOraclePropertyRegistry([...propertyIds]),
    retired: [...retired]
  };
  const replay = readRunConfig(process.env, candidate);
  const changesDefaults = candidate.prefix !== defaultOracleSettings.prefix || candidate.registry !== void 0 || candidate.retired.length > 0;
  if (oracleDefaultsRead() && changesDefaults) {
    throw new Error(
      `configureOracles must run before oracles read their configuration: an oracle already read the defaults (prefix ${defaultOracleSettings.prefix}). Call it before importing the modules that define oracles.`
    );
  }
  if (changesReadSelection(replay)) {
    throw new Error(
      `configureOracles would change the replay selection that oracles already read; tests stood aside, or ran, by that selection. Configure once, before any oracle runs.`
    );
  }
  installOracleSettings(candidate, replay);
}
function validateOraclePropertyRegistry(properties) {
  const registered = /* @__PURE__ */ new Set();
  for (const property of properties) {
    if (registered.has(property)) {
      throw new Error(`duplicate oracle property: ${property}`);
    }
    registered.add(property);
  }
  return registered;
}
function assertRegisteredOracleProperty(property) {
  assertRegisteredIn(oracleSettings(), property);
}
function readOracleRunConfig(environment) {
  const { multiplier, campaignSeed, replayPath, replayProperty, replayUnit } = environment === void 0 ? replayConfig() : readRunConfig(environment, oracleSettings());
  return Object.freeze({
    multiplier,
    campaignSeed,
    replayPath,
    replayProperty,
    replayUnit,
    // A seed the process's replay environment selected is declared fixed,
    // so options built from this configuration name it `fixed seed`.
    ...environment === void 0 && campaignSeed !== void 0 ? { [fixedSeedKey]: campaignSeed } : {}
  });
}
function oracleCampaignSeed(seed, property) {
  const selected = seed ?? Math.floor(Math.random() * 4294967296) - 2147483648;
  console.info(
    `ORACLE_SEED ${JSON.stringify({ property: property ?? null, seed: selected })}`
  );
  return selected;
}
function oracleRandomParameters(numRuns, replay, property, examples) {
  return randomParameters(numRuns, replay, property, examples);
}
function randomParameters(numRuns, replay, property, examples) {
  if (property !== void 0) assertRegisteredOracleProperty(property);
  const { campaignSeed, replayPath, replayProperty } = typeof replay === `object` ? replay : {
    campaignSeed: replay,
    replayPath: void 0,
    replayProperty: void 0
  };
  const selectedSeed = oracleCampaignSeed(campaignSeed, property);
  const declared = typeof replay === `object` && replay[fixedSeedKey] === campaignSeed;
  const parameters = campaignSeed === void 0 ? { numRuns, seed: selectedSeed } : {
    ...declared ? oracleFixedSeed(campaignSeed) : { seed: campaignSeed },
    numRuns,
    // A path replays one recorded counterexample, so the replay runs
    // once. From a path with one segment, fast-check would otherwise
    // run `numRuns` histories that start at that index.
    ...property !== void 0 && replayPath !== void 0 && replayProperty === property ? {
      numRuns: 1,
      path: replayPath,
      ...oracleReplayReporter(property, campaignSeed, replayPath)
    } : {}
  };
  return examples === void 0 ? parameters : withOracleFixedHistories(parameters, examples);
}
function withOracleFixedHistories(parameters, examples) {
  return {
    ...parameters,
    examples: [...examples],
    numRuns: parameters.path === void 0 ? parameters.numRuns + examples.length : parameters.numRuns
  };
}
function oracleReplayRequested() {
  return replayConfig().replayPath !== void 0;
}
function oracleReplaySkips(...properties) {
  for (const property of properties) assertRegisteredOracleProperty(property);
  return replayConfig().replayPath !== void 0 && (replayConfig().replayProperty === void 0 || !properties.includes(replayConfig().replayProperty));
}
function oracleReplayTest(registration, ...properties) {
  const standsAside = properties.length === 0 ? oracleReplayRequested() : oracleReplaySkips(...properties);
  return standsAside ? registration.skip : registration;
}
function oracleCalibrationTest(registration, property, fault) {
  const standsAside = oracleReplaySkips(property) || oracleReplayRequested() && replayConfig().calibration !== fault;
  return standsAside ? registration.skip : registration;
}
function oracleRuns(baseRuns) {
  return baseRuns * replayConfig().multiplier;
}
function oraclePropertyOptions(baseRuns, property, { examples } = {}) {
  return randomParameters(
    oracleRuns(baseRuns),
    readOracleRunConfig(),
    property,
    examples
  );
}
export {
  assertRegisteredOracleProperty,
  configureOracles,
  oracleCalibrationTest,
  oracleFixedSeed,
  oraclePropertyOptions,
  oracleRandomParameters,
  oracleReplayRequested,
  oracleReplaySkips,
  oracleReplayTest,
  oracleRoute,
  oracleRouteOf,
  oracleRuns,
  readOracleRunConfig,
  validateOraclePropertyRegistry,
  withOracleFixedHistories
};
//# sourceMappingURL=oracle-config.js.map
