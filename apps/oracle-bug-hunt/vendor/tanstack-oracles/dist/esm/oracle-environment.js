const defaultOracleSettings = {
  prefix: `ORACLE`,
  registry: void 0,
  retired: []
};
let settings = defaultOracleSettings;
let configured = false;
let readDefaults = false;
function oracleSettings() {
  if (!configured) readDefaults = true;
  return settings;
}
function oracleDefaultsRead() {
  return !configured && readDefaults;
}
function installOracleSettings(next, replay) {
  settings = next;
  configuredReplay = replay;
  configured = true;
}
function oracleEnvName(setting) {
  return `${oracleSettings().prefix}_${setting}`;
}
let configuredReplay;
let replayRead = false;
function replayConfig() {
  replayRead = true;
  return configuredReplay ??= readRunConfig(process.env, oracleSettings());
}
function changesReadSelection(next) {
  if (!replayRead || configuredReplay === void 0) return false;
  const read = configuredReplay;
  return read.campaignSeed !== next.campaignSeed || read.replayPath !== next.replayPath || read.replayProperty !== next.replayProperty || read.replayUnit !== next.replayUnit || read.calibration !== next.calibration;
}
function assertRegisteredIn(within, property) {
  if (within.registry !== void 0 && !within.registry.has(property)) {
    throw new Error(`unknown oracle property: ${property}`);
  }
}
function readRunConfig(environment, within) {
  const name = (setting) => `${within.prefix}_${setting}`;
  const seedName = name(`SEED`);
  const pathName = name(`PATH`);
  const propertyName = name(`PROPERTY`);
  const unitName = name(`UNIT`);
  const multiplierName = name(`RUNS_MULTIPLIER`);
  const retired = within.retired.filter(
    (variable) => environment[variable] !== void 0
  );
  if (retired.length > 0) {
    throw new Error(
      `Retired oracle replay variables are set: ${retired.join(`, `)}. Use ${seedName}, ${pathName}, ${propertyName}, and ${unitName} to select a replay, and ${multiplierName} to scale run counts.`
    );
  }
  const multiplierValue = environment[multiplierName] ?? `1`;
  const multiplier = Number(multiplierValue);
  if (multiplierValue.trim() === `` || !Number.isSafeInteger(multiplier) || multiplier < 1) {
    throw new Error(`${multiplierName} must be a positive integer`);
  }
  const calibration = environment[name(`CALIBRATION`)];
  const witness = environment[name(`REPLAY_WITNESS`)];
  const witnessMode = environment[name(`REPLAY_WITNESS_MODE`)];
  const seedValue = environment[seedName];
  const replayPath = environment[pathName];
  const replayProperty = environment[propertyName];
  const replayUnit = environment[unitName];
  const unitNeedsProperty = () => {
    if (replayUnit !== void 0) {
      throw new Error(`${unitName} requires ${propertyName}`);
    }
  };
  if (seedValue === void 0) {
    if (replayPath !== void 0) {
      throw new Error(`${pathName} requires ${seedName}`);
    }
    if (replayProperty !== void 0) {
      throw new Error(`${propertyName} requires ${pathName}`);
    }
    unitNeedsProperty();
    return {
      multiplier,
      calibration,
      witness,
      witnessMode,
      campaignSeed: void 0,
      replayPath: void 0,
      replayProperty: void 0
    };
  }
  const campaignSeed = Number(seedValue);
  if (seedValue.trim() === `` || !Number.isSafeInteger(campaignSeed)) {
    throw new Error(`${seedName} must be an integer`);
  }
  if (replayPath === void 0) {
    if (replayProperty !== void 0) {
      throw new Error(`${propertyName} requires ${pathName}`);
    }
    unitNeedsProperty();
    return {
      multiplier,
      calibration,
      witness,
      witnessMode,
      campaignSeed,
      replayPath: void 0,
      replayProperty: void 0
    };
  }
  if (replayPath.trim() === ``) {
    throw new Error(`${pathName} must be non-empty`);
  }
  if (!/^\d+(?::\d+)*$/.test(replayPath)) {
    throw new Error(
      `${pathName} must contain colon-separated nonnegative integers`
    );
  }
  if (replayProperty === void 0 || replayProperty.trim() === ``) {
    throw new Error(`${pathName} requires ${propertyName}`);
  }
  assertRegisteredIn(within, replayProperty);
  return {
    multiplier,
    calibration,
    witness,
    witnessMode,
    campaignSeed,
    replayPath,
    replayProperty,
    replayUnit
  };
}
export {
  assertRegisteredIn,
  changesReadSelection,
  defaultOracleSettings,
  installOracleSettings,
  oracleDefaultsRead,
  oracleEnvName,
  oracleSettings,
  readRunConfig,
  replayConfig
};
//# sourceMappingURL=oracle-environment.js.map
