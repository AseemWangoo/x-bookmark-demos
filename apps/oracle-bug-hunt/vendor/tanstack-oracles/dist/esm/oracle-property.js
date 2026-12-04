import { AsyncLocalStorage } from "node:async_hooks";
import { appendFileSync } from "node:fs";
import { isDeepStrictEqual, inspect, types } from "node:util";
import fc from "fast-check";
import { describe, it, vi, expect } from "vitest";
import { assertRegisteredOracleProperty, oracleReplayTest, oracleRuns, oraclePropertyOptions, withOracleFixedHistories } from "./oracle-config.js";
import { replayConfig, oracleEnvName } from "./oracle-environment.js";
import { recordOracleReplay } from "./oracle-replay-witness.js";
import { oracleRoute, oracleFixedSeed, oracleRouteOf } from "./oracle-route.js";
const pass = { kind: `pass` };
function violation(checkpoint, difference, law, values) {
  return { kind: `violation`, checkpoint, difference, law, values };
}
function differs(checkpoint, law, actual, expected, difference = `the observed value differs from the owed value`) {
  return sameData(actual, expected) ? void 0 : violation(checkpoint, difference, law, { actual, expected });
}
function sameData(actual, expected) {
  try {
    return encodeData(actual, ``, `compared`, true, false) === encodeData(expected, ``, `compared`, true, false);
  } catch (error) {
    if (!(error instanceof OracleDataError)) throw error;
    return isDeepStrictEqual(actual, expected);
  }
}
function forwardCut(cuts, observed, from, same) {
  for (let index = from; index < cuts.length; index += 1)
    if (same(cuts[index], observed)) return index;
  return -1;
}
const nextTurn = () => new Promise(
  (resolve) => typeof setImmediate === `function` ? setImmediate(resolve) : setTimeout(resolve, 0)
);
function withinTurns(promise, turns) {
  if (!Number.isInteger(turns) || turns < 0)
    throw new Error(
      `withinTurns: ${turns} turns counts no turns; a number of turns is a nonnegative integer`
    );
  const state = { settled: false };
  const done = promise.then(
    () => state.settled = true,
    () => state.settled = true
  );
  const expiry = (async () => {
    for (let turn = 0; turn < turns && !state.settled; turn += 1)
      await nextTurn();
    await void 0;
    return state.settled;
  })();
  return Promise.race([done, expiry]);
}
function scheduleFrom(choices) {
  const misfit = choices.findIndex(
    (choice) => !Number.isInteger(choice) || choice < 0
  );
  if (misfit >= 0)
    throw new Error(
      `scheduleFrom: choice ${String(choices[misfit])} names no queue; a choice is a nonnegative integer`
    );
  const pending = [];
  const released = [];
  let step = 0;
  const settle = nextTurn;
  const waitOne = async () => {
    if (pending.length === 0) return;
    const queues = [...new Set(pending.map((task2) => task2.queue))];
    const choice = choices[step++];
    const at = choice === void 0 ? 0 : pending.findIndex(
      (task2) => task2.queue === queues[choice % queues.length]
    );
    const [task] = pending.splice(at, 1);
    released.push(task.label);
    task.release();
    await settle();
  };
  return {
    schedule: (promise, label = `task ${pending.length}`, queue = label.split(` `)[0]) => new Promise((resolve, reject) => {
      const held = Promise.resolve(promise);
      held.catch(() => {
      });
      pending.push({
        label,
        queue,
        release: () => void held.then(resolve, reject)
      });
    }),
    waitOne,
    waitIdle: async () => {
      await settle();
      while (pending.length > 0) await waitOne();
    },
    released: () => [...released]
  };
}
class OracleViolation extends Error {
  constructor() {
    super(...arguments);
    this.name = `OracleViolation`;
  }
}
class OracleModelError extends Error {
  constructor() {
    super(...arguments);
    this.name = `OracleModelError`;
  }
}
const probeWindows = new AsyncLocalStorage();
globalThis.__oracleProbe = (name, condition) => {
  const window = probeWindows.getStore();
  if (!window) return;
  if (!window.open)
    throw new Error(
      `probe ${name} was called after its history ended. The driver must await the work it starts, so every probe call belongs to one history.`
    );
  window.reached.add(name);
  if (condition) window.entered.add(name);
};
const agreementLaw = `reach agreement`;
const stateName = (state) => typeof state === `string` ? state : state.name;
function oracleProperty(options) {
  assertRegisteredOracleProperty(options.id);
  const { id, histories, owns, work } = options;
  if (owns !== void 0 && !(Array.isArray(owns) && owns.length > 0 && owns.every((entry) => typeof entry === `string`)))
    throw new Error(
      `${id}: \`owns\` must be a non-empty literal list of strings, which the gap report reads statically.`
    );
  const ratio = work?.ratio;
  if (work !== void 0 && !(typeof ratio === `number` && Number.isFinite(ratio) && ratio >= 1))
    throw new Error(
      `${id}: \`work.ratio\` must be a finite number of at least 1, the most work a mutant may do as a multiple of the unmodified code's.`
    );
  const enumerated = Array.isArray(
    histories
  ) ? { enumerated: histories } : `enumerated` in histories ? histories : void 0;
  if (enumerated && options.predict)
    throw new Error(
      `${id}: \`predict\` needs probe-bound states, which only a generated source declares.`
    );
  const foreign = Object.keys(enumerated ?? {}).filter(
    (key) => ![`enumerated`, `states`, `measured`].includes(key)
  );
  if (foreign.length > 0)
    throw new Error(
      `${id}: an enumerated source takes \`enumerated\`, \`states\`, and \`measured\`; \`${foreign.join(`\`, \``)}\` belongs to a generated source.`
    );
  if ([...enumerated?.states ?? [], ...enumerated?.measured ?? []].some(
    (state) => typeof state !== `string`
  ))
    throw new Error(
      `${id}: an enumerated source declares its states by name; a probe-bound state needs a generated source.`
    );
  const generated = histories;
  recordRegistration(id, options.law, enumerated?.enumerated ?? generated);
  const tests = enumerated ? enumeratedTests(options, enumerated) : generatedTests(options, generated);
  describe(id, () => {
    for (const test of tests)
      oracleReplayTest(it, ...test.replays)(
        test.name,
        ({ task, signal }) => {
          oracleRoute(test.route);
          if (work && test.route !== `calibration`)
            globalThis.__oracleWorkBound?.(work.ratio);
          return test.run(task, signal);
        },
        timeoutOf(options)
      );
  });
}
const timeoutOf = (options) => options.timeout ?? 12e4;
const replaySelects = (unit) => replayConfig().replayPath === void 0 || replayConfig().replayUnit === unit;
function assertReplayUnit(id, randomUnits) {
  const { replayPath, replayProperty, replayUnit } = replayConfig();
  if (replayPath === void 0 || replayProperty !== id) return;
  const unitName = oracleEnvName(`UNIT`);
  const units = randomUnits.map((unit) => JSON.stringify(unit)).join(`, `);
  if (randomUnits.length === 0) {
    if (replayUnit !== void 0)
      throw new Error(
        `${id}: ${unitName} names "${replayUnit}", but an enumerated source has no random units to replay.`
      );
    return;
  }
  if (replayUnit === void 0)
    throw new Error(
      `${id}: ${oracleEnvName(`PATH`)} of a generated source requires ${unitName}, the random unit whose path it replays: one of ${units}. A failing unit's replay line prints it.`
    );
  if (!randomUnits.includes(replayUnit))
    throw new Error(
      `${id}: ${unitName} names "${replayUnit}", which is no random unit of this property; its random units are ${units}.`
    );
}
const declaredOf = (source) => source.states || source.measured ? new Set(
  [...source.states ?? [], ...source.measured ?? []].map(stateName)
) : void 0;
function assertDeclared(id, declared, reached) {
  for (const state of reached)
    if (declared !== void 0 && !declared.has(state))
      throw new Error(
        `${id}: a history entered "${state}", which the property does not declare.`
      );
}
const countsText = (counts) => JSON.stringify(
  Object.fromEntries([...counts].sort(([a], [b]) => a < b ? -1 : 1))
);
function enumeratedTests(options, source) {
  const { id } = options;
  const histories = source.enumerated;
  const spacing = Math.max(1, Math.ceil(histories.length / 8));
  const declared = declaredOf(source);
  const entries = /* @__PURE__ */ new Map();
  const named = histories.map((history, index) => {
    const text = encodeData(history, `history ${index}`, `history`);
    return { name: options.label?.(history) ?? text, history };
  });
  const reserved = named.find(
    ({ name }) => name === `reach` || name === `determinism`
  );
  if (reserved)
    throw new Error(
      `${id}: label "${reserved.name}" names a framework test of the property, so its rerun would select both; choose another label.`
    );
  const historyTests = named.map(({ name, history }, index) => ({
    name,
    route: `case`,
    replays: [],
    run: async (task, signal) => {
      entries.set(index, /* @__PURE__ */ new Set());
      const { verdict, reached } = await runOne(options, history);
      if (!signal.aborted) entries.set(index, reached);
      assertDeclared(id, declared, reached);
      if (verdict.kind === `violation`)
        throw failure(options, verdict, history, rerunOf(task));
    }
  }));
  const reachTest = {
    name: `reach`,
    route: `calibration`,
    replays: [],
    run: async () => {
      const counts = new Map([...declared ?? []].map((state) => [state, 0]));
      for (const [index, { history }] of named.entries()) {
        let reached = entries.get(index);
        if (reached === void 0) {
          try {
            reached = (await runOne(options, history)).reached;
          } catch {
            reached = /* @__PURE__ */ new Set();
          }
          assertDeclared(id, declared, reached);
        }
        for (const state of reached)
          if (counts.has(state)) counts.set(state, counts.get(state) + 1);
      }
      const missed = (source.states ?? []).filter(
        (state) => counts.get(state) === 0
      );
      if (missed.length > 0)
        throw new Error(
          `${id}: no enumerated history entered ${missed.join(`, `)}. Every enumerated history runs, so a required state must be entered by at least one of them; a state that is only counted belongs in \`measured\`. Reach: ${countsText(counts)}`
        );
      process.stdout.write(`${id} enumerated reach ${countsText(counts)}
`);
    }
  };
  const tests = [
    ...historyTests,
    ...declared ? [reachTest] : [],
    ...calibrationTests(options, () => named, named),
    determinismTest(
      options,
      `determinism`,
      () => named.filter((_, index) => index % spacing === 0)
    )
  ];
  assertReplayUnit(id, []);
  return tests;
}
let historyTrace;
let clockSpin;
const takeClockSpin = () => {
  const spin = clockSpin;
  clockSpin = void 0;
  return spin;
};
function useOracleClock({
  maxTimers = 1e3
} = {}) {
  const realTimeout = globalThis.setTimeout;
  const realInterval = globalThis.setInterval;
  vi.useFakeTimers({
    toFake: [
      `setTimeout`,
      `clearTimeout`,
      `setInterval`,
      `clearInterval`,
      `Date`
    ]
  });
  let fired = 0;
  const counted = (callback) => (...args) => {
    fired += 1;
    if (fired > maxTimers) {
      clockSpin ??= { at: historyTrace?.length ?? 0, maxTimers };
      return;
    }
    callback(...args);
  };
  const fakeTimeout = globalThis.setTimeout;
  const fakeInterval = globalThis.setInterval;
  globalThis.setTimeout = ((callback, ms, ...args) => fakeTimeout(
    typeof callback === `function` ? counted(callback) : callback,
    ms,
    ...args
  ));
  globalThis.setInterval = ((callback, ms, ...args) => fakeInterval(
    typeof callback === `function` ? counted(callback) : callback,
    ms,
    ...args
  ));
  return {
    release: () => {
      vi.useRealTimers();
      globalThis.setTimeout = realTimeout;
      globalThis.setInterval = realInterval;
      if (historyTrace !== void 0) return;
      const spin = takeClockSpin();
      if (!spin) return;
      globalThis.__oracleVerdict?.({
        property: `useOracleClock`,
        law: `bounded clock`,
        checkpoint: `clock`
      });
      throw new Error(
        `bounded clock: the controlled clock fired more than ${spin.maxTimers} timers: work that never goes quiet (raise maxTimers if a legal test needs more)`
      );
    }
  };
}
async function repeatedRecord(driver, plan) {
  const texts = [];
  const { observations, driverError, probes, spin } = await recordGuarded(
    driver,
    plan,
    void 0,
    texts
  );
  if (driverError) throw driverError.error;
  return [
    ...observations.map(({ checkpoint }, index) => ({
      checkpoint,
      text: texts[index]
    })),
    ...spin ? [{ checkpoint: `clock`, text: String(spin.at) }] : [],
    {
      checkpoint: `probes`,
      text: encodeData(
        {
          reached: [...probes.reached].sort(),
          entered: [...probes.entered].sort()
        },
        `probes`,
        `observation`
      )
    }
  ];
}
function planOf(options, history) {
  return options.resolve ? options.resolve(history) : history;
}
class OracleDataError extends Error {
  constructor() {
    super(...arguments);
    this.name = `OracleDataError`;
  }
}
function encodeData(value, where, what, build = true, ordered = true) {
  const open = /* @__PURE__ */ new Set();
  const done = /* @__PURE__ */ new Map();
  const fail = (path, kind) => {
    throw new OracleDataError(
      `${where}${path === `` ? `` : ` ${path.trimStart()}`}: ${kind} is not ${what} data`
    );
  };
  const at = (path, key) => /^[A-Za-z_$][\w$]*$/.test(key) ? `${path}.${key}` : `${path}[${JSON.stringify(key)}]`;
  const descriptor = Object.getOwnPropertyDescriptor;
  const prototypeOf = Object.getPrototypeOf;
  const data = (property, path, hidden = false) => {
    if (!(`value` in property)) return fail(path, `an accessor`);
    if (!property.enumerable && !hidden) return fail(path, `a hidden property`);
    return property.value;
  };
  const inherited = (object, key, path) => {
    for (let holder = object; holder; holder = prototypeOf(holder)) {
      const property = descriptor(holder, key);
      if (property) return data(property, path, true);
    }
    return void 0;
  };
  const objectPrototype = (prototype) => prototype !== null && prototypeOf(prototype) === null && typeof descriptor(prototype, `hasOwnProperty`)?.value === `function`;
  const constructorOf = (prototype) => {
    const constructor = prototype && descriptor(prototype, `constructor`)?.value;
    return typeof constructor === `function` && types.isProxy(constructor) ? `proxy` : constructor;
  };
  const intrinsic = (prototype, name) => {
    const constructor = constructorOf(prototype);
    return prototype !== null && objectPrototype(prototypeOf(prototype)) && typeof constructor === `function` && descriptor(constructor, `name`)?.value === name;
  };
  const named = (prototype) => {
    const constructor = constructorOf(prototype);
    if (constructor === `proxy`) return `an instance of a proxied class`;
    if (typeof constructor !== `function`)
      return `an object with a custom prototype`;
    const name = descriptor(constructor, `name`)?.value;
    return typeof name === `string` && name !== `` ? name : `an instance of an anonymous class`;
  };
  const joined = (parts) => (ordered ? parts : parts.sort()).join(`,`);
  const fields = (object, path, apart = [], hidden = []) => joined(
    Reflect.ownKeys(object).filter((key) => !apart.includes(key)).map((key) => {
      if (typeof key === `symbol`) return fail(path, `a symbol key`);
      const place = at(path, key);
      const text = encode(
        data(descriptor(object, key), place, hidden.includes(key)),
        place
      );
      return build ? `${JSON.stringify(key)}:${text}` : ``;
    })
  );
  const container = (item, path) => {
    if (types.isProxy(item)) return fail(path, `a proxy`);
    const prototype = prototypeOf(item);
    for (let holder = prototype; holder; holder = prototypeOf(holder))
      if (types.isProxy(holder))
        return fail(path, `an object with a proxy prototype`);
    if (Array.isArray(item)) {
      if (!intrinsic(prototype, `Array`)) return fail(path, named(prototype));
      const length = descriptor(item, `length`).value;
      const extra = Reflect.ownKeys(item)[length + 1];
      if (extra !== void 0)
        return typeof extra === `symbol` ? fail(path, `a symbol key`) : fail(at(path, extra), `a property on an array`);
      const items = [];
      for (let index = 0; index < length; index += 1) {
        const property = descriptor(item, String(index));
        if (!property) return fail(path, `a sparse array`);
        const place = `${path}[${index}]`;
        items.push(encode(data(property, place), place));
      }
      return build ? `[${items.join(`,`)}]` : ``;
    }
    if (types.isMap(item) || types.isSet(item)) {
      const kind = types.isMap(item) ? `Map` : `Set`;
      if (!intrinsic(prototype, kind)) return fail(path, named(prototype));
      const [key] = Reflect.ownKeys(item);
      if (key !== void 0)
        return typeof key === `symbol` ? fail(path, `a symbol key`) : fail(at(path, key), `a property on a ${kind}`);
      const members = types.isMap(item) ? [...Map.prototype.entries.call(item)].map(
        ([entryKey, entry], index) => {
          const keyText = encode(entryKey, `${path} map key ${index}`);
          const entryText = encode(entry, `${path} map value ${index}`);
          return build ? `${keyText}=>${entryText}` : ``;
        }
      ) : [...Set.prototype.values.call(item)].map(
        (entry, index) => encode(entry, `${path} set item ${index}`)
      );
      return build ? `${kind}{${joined(members)}}` : ``;
    }
    if (types.isNativeError(item)) {
      if (typeof DOMException === `function` && item instanceof DOMException)
        return fail(path, `DOMException`);
      const name = encode(
        inherited(item, `name`, at(path, `name`)),
        at(path, `name`)
      );
      const message = encode(
        inherited(item, `message`, at(path, `message`)),
        at(path, `message`)
      );
      const own2 = fields(
        item,
        path,
        [`stack`, `name`, `message`],
        [`cause`, `errors`]
      );
      return build ? `Error(${name},${message}){${own2}}` : ``;
    }
    if (item instanceof Error)
      return fail(path, `an old-style Error without the native brand`);
    if (prototype !== null && !objectPrototype(prototype))
      return fail(path, named(prototype));
    const own = fields(item, path);
    return build ? `{${own}}` : ``;
  };
  const encode = (item, path) => {
    if (typeof item === `string`) return build ? JSON.stringify(item) : ``;
    if (typeof item === `number`)
      return build ? Object.is(item, -0) ? `-0` : String(item) : ``;
    if (typeof item === `bigint`) return build ? `${item}n` : ``;
    if (item === null || item === void 0 || typeof item === `boolean`)
      return build ? String(item) : ``;
    if (typeof item !== `object`) return fail(path, `a ${typeof item}`);
    if (open.has(item)) return fail(path, `a cycle`);
    const known = done.get(item);
    if (known !== void 0) return known;
    open.add(item);
    let text;
    try {
      text = container(item, path);
    } catch (error) {
      if (error instanceof OracleDataError || error instanceof RangeError)
        throw error;
      return fail(path, `an object that cannot be read`);
    }
    open.delete(item);
    done.set(item, text);
    return text;
  };
  try {
    return encode(value, ``);
  } catch (error) {
    if (error instanceof RangeError)
      throw new Error(
        `${where}: the value is deeper or larger than the framework's encoding limit`,
        { cause: error }
      );
    throw error;
  }
}
function snapshotOf(value, copies = /* @__PURE__ */ new Map()) {
  if (typeof value !== `object` || value === null) return value;
  const known = copies.get(value);
  if (known !== void 0) return known;
  const copy = Object.setPrototypeOf(
    Array.isArray(value) ? [] : types.isMap(value) ? /* @__PURE__ */ new Map() : types.isSet(value) ? /* @__PURE__ */ new Set() : types.isNativeError(value) ? Object.defineProperty(new Error(), `stack`, { value: void 0 }) : {},
    Object.getPrototypeOf(value)
  );
  copies.set(value, copy);
  if (types.isMap(value))
    for (const [key, entry] of Map.prototype.entries.call(value))
      Map.prototype.set.call(
        copy,
        snapshotOf(key, copies),
        snapshotOf(entry, copies)
      );
  if (types.isSet(value))
    for (const entry of Set.prototype.values.call(value))
      Set.prototype.add.call(copy, snapshotOf(entry, copies));
  for (const key of Reflect.ownKeys(value)) {
    if (Array.isArray(value) && key === `length`) continue;
    const property = Object.getOwnPropertyDescriptor(value, key);
    Object.defineProperty(
      copy,
      key,
      `value` in property ? { ...property, value: snapshotOf(property.value, copies) } : property
    );
  }
  return copy;
}
function reportText(value) {
  try {
    return encodeData(value, ``, `report`).slice(0, 2e3);
  } catch {
    try {
      return inspect(value, { depth: 6, breakLength: Infinity }).split(`
`).map((line) => line.replace(/^\s+(?:at |\.\.\. ).*?( \{)?$/, `$1`)).filter(Boolean).join(` `).slice(0, 2e3);
    } catch {
      return Object.prototype.toString.call(value);
    }
  }
}
function determinismTest(options, testName, histories) {
  return {
    name: testName,
    route: `calibration`,
    replays: [],
    run: async () => {
      for (const { name, history } of histories()) {
        const plan = planOf(options, history);
        const [first, second] = [
          await repeatedRecord(options.driver, plan),
          await repeatedRecord(options.driver, plan)
        ];
        const length = Math.max(first.length, second.length);
        for (let index = 0; index < length; index += 1) {
          const [a, b] = [first[index], second[index]];
          const [textA, textB] = [
            a ? `${a.checkpoint} ${a.text}` : `nothing`,
            b ? `${b.checkpoint} ${b.text}` : `nothing`
          ];
          if (textA === textB) continue;
          const error = new Error(
            [
              `${options.id}: two runs of "${name}" recorded different traces at observation ${index}${a ? ` ("${a.checkpoint}")` : ``}.`,
              `First run:  ${textA.slice(0, 2e3)}`,
              `Second run: ${textB.slice(0, 2e3)}`,
              `History: ${reportText(history)}`,
              `A driver records relations, such as before and after or same and different, instead of clock readings or random ids.`
            ].join(`
`)
          );
          error.actual = b;
          error.expected = a;
          error.showDiff = true;
          throw error;
        }
      }
    }
  };
}
async function runOne(options, history, driver = options.driver, forced) {
  const plan = planOf(options, history);
  const { observations, driverError, probes, spin } = await recordGuarded(
    driver,
    plan,
    forced
  );
  if (spin) {
    const cut = observations.slice(0, spin.at);
    const clock = violation(
      `clock`,
      `the controlled clock fired more than ${spin.maxTimers} timers in one history: work that never goes quiet (raise maxTimers if a legal history needs more)`,
      `bounded clock`
    );
    const cutShort = spin.at < observations.length || driverError !== void 0;
    const kept = (decided) => driverError && decided.kind === `violation` ? { ...decided, cause: driverError.error } : decided;
    let judged;
    try {
      judged = judge(
        options,
        plan,
        cut,
        void 0,
        probes,
        cutShort ? `a clock spin` : void 0,
        driverError
      );
    } catch (error) {
      if (error instanceof OracleModelError || !cutShort) throw error;
      return { verdict: kept(clock), reached: /* @__PURE__ */ new Set() };
    }
    const { verdict, reached } = judged;
    const recorded = verdict.kind === `violation` && cut.some(({ checkpoint }) => checkpoint === verdict.checkpoint);
    return { verdict: kept(recorded ? verdict : clock), reached };
  }
  return judge(options, plan, observations, driverError, probes);
}
async function recordGuarded(driver, plan, forced, texts) {
  const observations = [];
  let dataError;
  const window = {
    reached: /* @__PURE__ */ new Set(),
    entered: /* @__PURE__ */ new Set(),
    open: true
  };
  const close = () => {
    window.open = false;
    if (forced) {
      window.reached.add(forced.probe);
      if (forced.entered) window.entered.add(forced.probe);
      else window.entered.delete(forced.probe);
    }
    return window;
  };
  historyTrace = observations;
  clockSpin = void 0;
  const settle = () => {
    historyTrace = void 0;
    const spin = takeClockSpin();
    return spin ? { spin } : {};
  };
  let driverError;
  try {
    await probeWindows.run(
      window,
      () => driver(plan, (checkpoint, value) => {
        if (dataError !== void 0) throw dataError;
        const where = `observation ${observations.length} (${JSON.stringify(checkpoint)})`;
        try {
          const text = encodeData(
            value,
            where,
            `observation`,
            texts !== void 0
          );
          texts?.push(text);
        } catch (error) {
          dataError = error;
          throw error;
        }
        const seen = snapshotOf(value);
        observations.push({ checkpoint, value: seen });
        globalThis.__oracleObserve?.(checkpoint, seen);
      })
    );
  } catch (error) {
    driverError = { error };
  }
  const probes = close();
  const settled = settle();
  if (dataError !== void 0) throw dataError;
  return {
    observations,
    ...driverError ? { driverError } : {},
    probes,
    ...settled
  };
}
function judge(options, plan, observations, driverError, probes = { reached: /* @__PURE__ */ new Set(), entered: /* @__PURE__ */ new Set() }, cutBy, later) {
  let expected;
  let verdict;
  let predicted = {};
  try {
    expected = options.model(plan, observations);
  } catch (error) {
    const cut = driverError ? `a driver error` : cutBy;
    if (cut === void 0) throw error;
    const carried = driverError ?? later;
    const thrown = carried === void 0 ? `` : ` The driver's error: ${reportText(carried.error)}`;
    const modelError = new OracleModelError(
      `${options.id}: the model threw on a trace that ${cut} cut short after ${observations.length} observations. A model must accept any prefix of a trace.${thrown}`,
      { cause: error }
    );
    if (carried) modelError.driverError = carried.error;
    throw modelError;
  }
  try {
    verdict = options.check(plan, observations, expected);
    predicted = options.predict?.(plan) ?? {};
  } catch (error) {
    throw driverError ? driverError.error : error;
  }
  if (driverError) {
    const recorded = observations.some(
      ({ checkpoint }) => verdict.kind === `violation` && checkpoint === verdict.checkpoint
    );
    if (verdict.kind === `pass` || !recorded) throw driverError.error;
    verdict = { ...verdict, cause: driverError.error };
  }
  const reached = new Set(
    options.reached?.(plan, observations, expected) ?? observations.filter((entry) => entry.checkpoint === `reach`).map((entry) => String(entry.value))
  );
  for (const [state, probe] of options.probes ?? []) {
    const predicts = predicted[state] === true;
    const entered = probes.entered.has(probe);
    reached.delete(state);
    if (predicts && entered) reached.add(state);
    if (predicts === entered || verdict.kind === `violation`) continue;
    verdict = violation(
      `states`,
      predicts ? `the model predicts that this history enters "${state}", but probe ${probe} ${probes.reached.has(probe) ? `was reached with a false condition` : `was never reached`}` : `probe ${probe} was entered, but the model predicts that this history does not enter "${state}"`,
      agreementLaw
    );
  }
  return { verdict, reached };
}
const lawOf = (verdict) => verdict.law ?? verdict.checkpoint;
function buildConstruction(id, arbitrary, construction, seed, registering = false) {
  return buildBases(id, arbitrary, construction, seed, 1, registering)[0];
}
function buildBases(id, arbitrary, construction, seed, count, registering = false) {
  let histories;
  try {
    histories = fc.sample(arbitrary, { seed, numRuns: count }).map((generated) => construction.build(generated));
  } catch (error) {
    if (!registering) throw error;
    throw new Error(
      `oracleProperty ${id}: constructed history "${construction.name}" threw while it was built for registration: ${error instanceof Error ? error.message : reportText(error)}`,
      { cause: error }
    );
  }
  if (histories.some((history) => !arbitrary.canShrinkWithoutContext(history)))
    throw untakeable(id, `constructed history "${construction.name}" built`);
  return histories;
}
function calibrationSeed(id, name) {
  let seed = 2166136261;
  for (const char of `${id}\0${name}`)
    seed = Math.imul(seed ^ char.codePointAt(0), 16777619);
  return seed | 0;
}
function selectCalibrationHistory(options, calibration, selector, enumerated) {
  const { id } = options;
  const invalid = (reason) => {
    throw new Error(
      `${id}: calibration history selector for "${calibration.name}": ${reason}.`
    );
  };
  if (!selector || typeof selector !== `object` || Object.keys(selector).length !== 1 || !Object.keys(selector).every(
    (key2) => [`constructed`, `fixed`, `enumerated`].includes(key2)
  ))
    return invalid(`expected exactly one of constructed, fixed, or enumerated`);
  const kind = Object.keys(selector)[0];
  const key = selector[kind];
  const source = options.histories;
  if (kind === `enumerated`) {
    if (!enumerated) return invalid(`enumerated requires an enumerated source`);
    const matches = typeof key === `number` ? Number.isInteger(key) && key >= 0 && key < enumerated.length ? [enumerated[key]] : [] : typeof key === `string` ? enumerated.filter(({ name }) => name === key) : [];
    if (matches.length !== 1)
      return invalid(
        `enumerated ${reportText(key)} must identify exactly one history (found ${matches.length})`
      );
    const selected2 = matches[0];
    return {
      name: `enumerated history: ${selected2.name}`,
      enters: [],
      build: () => selected2.history
    };
  }
  if (enumerated) return invalid(`${kind} requires a generated source`);
  const select = (declarations) => {
    const matches = declarations.filter(({ name }) => name === key);
    if (typeof key !== `string` || matches.length !== 1)
      return invalid(
        `${kind} ${reportText(key)} must identify exactly one history (found ${matches.length})`
      );
    return matches[0];
  };
  if (kind === `constructed`) {
    const selected2 = select(source.constructed ?? []);
    const seed = calibrationSeed(id, calibration.name);
    return {
      name: `constructed history: ${selected2.name} (seed ${seed})`,
      enters: selected2.enters,
      build: () => buildConstruction(id, source.arbitrary, selected2, seed)
    };
  }
  const selected = select(source.fixed ?? []);
  return {
    name: `fixed history: ${selected.name}`,
    enters: selected.enters ?? [],
    build: () => selected.history
  };
}
function calibrationRejection(id, calibration) {
  const required = `difference` in calibration ? calibration.difference : void 0;
  const owed = `law "${calibration.law}"${required === void 0 ? `` : ` with a difference that ${typeof required === `string` ? `contains ${JSON.stringify(required)}` : `matches ${String(required)}`}`}`;
  const rejects = (wrong) => {
    if (lawOf(wrong) !== calibration.law || required === void 0)
      return lawOf(wrong) === calibration.law;
    const difference = wrong.difference;
    if (typeof difference !== `string`)
      throw new Error(
        `${id}: calibration "${calibration.name}" requires a difference under law "${calibration.law}", and the check gave a difference that is not text: ${reportText(difference)}. A violation's difference is text.`
      );
    return typeof required === `string` ? difference.includes(required) : difference.search(required) !== -1;
  };
  const reported = (wrong) => lawOf(wrong) === calibration.law ? `difference ${JSON.stringify(wrong.difference)} under law "${calibration.law}"` : `law "${lawOf(wrong)}"`;
  return { owed, rejects, reported };
}
async function runBoundCalibration(options, calibration, selected) {
  const { id } = options;
  const context = `${id}: calibration "${calibration.name}" on ${selected.name}`;
  const failed = (reason, cause) => {
    throw new Error(
      `${context}: ${reason}${cause === void 0 ? `` : `: ${cause instanceof Error ? cause.message : reportText(cause)}`}`,
      { cause }
    );
  };
  const freshPlan = (phase) => {
    try {
      return planOf(options, selected.build());
    } catch (error) {
      return failed(
        `selected ${phase} run failed while building or resolving`,
        error
      );
    }
  };
  const plan = freshPlan(`clean`);
  let clean;
  let actual;
  try {
    clean = await recordGuarded(options.driver, plan);
  } catch (error) {
    return failed(`selected clean run failed`, error);
  }
  if (clean.driverError || clean.spin)
    return failed(
      `selected clean run failed`,
      clean.driverError?.error ?? clean.spin
    );
  try {
    actual = judge(options, plan, clean.observations, void 0, clean.probes);
    assertDeclared(
      id,
      Array.isArray(options.histories) ? void 0 : declaredOf(
        options.histories
      ),
      actual.reached
    );
  } catch (error) {
    return failed(`selected clean run failed`, error);
  }
  if (actual.verdict.kind !== `pass`)
    return failed(
      `selected clean run failed: reported law "${lawOf(actual.verdict)}"`
    );
  const missing = selected.enters.filter((state) => !actual.reached.has(state));
  if (missing.length)
    return failed(`selected history did not enter ${missing.join(`, `)}`);
  if (`forced` in calibration && actual.reached.has(calibration.state) === calibration.forced.entered)
    return failed(
      `selected history did not enter the required opposite clean probe premise`
    );
  let wrong;
  if (`corrupt` in calibration) {
    let corrupted;
    try {
      corrupted = calibration.corrupt(
        snapshotOf(clean.observations),
        plan
      );
    } catch (error) {
      return failed(`selected corruption failed`, error);
    }
    if (corrupted === void 0)
      return failed(`selected corruption did not apply`);
    try {
      wrong = judge(options, plan, corrupted, void 0, clean.probes).verdict;
    } catch (error) {
      return failed(`selected mutant judgment failed`, error);
    }
  } else {
    try {
      wrong = (await runOne(
        options,
        selected.build(),
        `forced` in calibration ? options.driver : calibration.driver,
        `forced` in calibration ? calibration.forced : void 0
      )).verdict;
    } catch (error) {
      return failed(`selected mutant run failed`, error);
    }
  }
  const { owed, rejects, reported } = calibrationRejection(id, calibration);
  try {
    if (wrong.kind === `violation` && rejects(wrong)) return;
  } catch (error) {
    return failed(`selected mutant judgment failed`, error);
  }
  return failed(
    `but the check ${wrong.kind === `pass` ? `passed it` : `reported ${reported(wrong)}`}. It must report ${owed}.`
  );
}
const warnedCalibrationProperties = /* @__PURE__ */ new Set();
function calibrationTests(options, candidates, enumerated) {
  const { id } = options;
  for (const state of Object.keys(options.probeHistories ?? {}))
    if (!options.probes?.has(state))
      throw new Error(
        `${id}: calibration history selector for probe state "${state}": the state is not probe-bound.`
      );
  const forcedCalibrations = [...options.probes ?? []].flatMap(
    ([state, probe]) => {
      const hasBinding = options.probeHistories !== void 0 && Object.hasOwn(options.probeHistories, state);
      const suppliedBinding = hasBinding ? options.probeHistories?.[state] : void 0;
      if (hasBinding && (suppliedBinding === null || typeof suppliedBinding !== `object` || Array.isArray(suppliedBinding)))
        throw new Error(
          `${id}: calibration history selector for probe state "${state}": expected a probe history binding object.`
        );
      const binding = suppliedBinding;
      let enteredHistory = binding?.entered;
      const notEntered = binding?.notEntered;
      if (binding && notEntered === void 0)
        throw new Error(
          `${id}: calibration history selector for probe state "${state}": supply notEntered explicitly.`
        );
      if (binding && enteredHistory === void 0) {
        const constructions = options.histories.constructed ?? [];
        const matching = constructions.filter(
          ({ enters }) => enters.includes(state)
        );
        if (matching.length !== 1)
          throw new Error(
            `${id}: calibration history selector for probe state "${state}": expected one construction entering it (found ${matching.length}); add one or select entered explicitly.`
          );
        enteredHistory = { constructed: matching[0].name };
      }
      return [true, false].map((entered) => ({
        name: `probe ${probe} forced ${entered ? `entered` : `not entered`} (state "${state}")`,
        law: agreementLaw,
        forced: { probe, entered },
        state,
        // The clean premise has the opposite polarity to the forced value.
        history: entered ? binding?.notEntered : enteredHistory
      }));
    }
  );
  for (const { name, difference } of options.calibrations ?? [])
    if (difference !== void 0 && (typeof difference === `string` ? difference === `` : ``.search(difference) !== -1))
      throw new Error(
        `${id}: calibration "${name}" requires difference ${typeof difference === `string` ? `""` : String(difference)}, which the empty difference holds, so it rejects any difference. Require text or a pattern that only the owed difference holds.`
      );
  const calibrations = [...options.calibrations ?? [], ...forcedCalibrations];
  const unbound = calibrations.filter(({ history }) => history === void 0);
  if (process.env.ORACLE_MANIFEST === void 0 && unbound.length && !warnedCalibrationProperties.has(id)) {
    warnedCalibrationProperties.add(id);
    console.warn(
      `${id}: calibrations ${unbound.map(({ name }) => `"${name}"`).join(`, `)} have no history binding; using transitional candidate search. Bind their histories before search is removed.`
    );
  }
  return calibrations.map((calibration) => {
    const selected = calibration.history === void 0 ? void 0 : selectCalibrationHistory(
      options,
      calibration,
      calibration.history,
      enumerated
    );
    return {
      name: `calibration: ${calibration.name}`,
      route: `calibration`,
      replays: [],
      run: async () => {
        if (selected) return runBoundCalibration(options, calibration, selected);
        const { owed, rejects, reported } = calibrationRejection(
          id,
          calibration
        );
        const seen = [];
        for (const { name, history } of candidates()) {
          const plan = planOf(options, history);
          if (`corrupt` in calibration) {
            const { observations, driverError, probes, spin } = await recordGuarded(options.driver, plan);
            const corrupted = calibration.corrupt(observations, plan);
            if (corrupted === void 0) continue;
            if (driverError || spin || judge(options, plan, observations, void 0, probes).verdict.kind !== `pass`)
              continue;
            const wrong = judge(
              options,
              plan,
              corrupted,
              void 0,
              probes
            ).verdict;
            if (wrong.kind === `violation` && rejects(wrong)) return;
            throw new Error(
              `${id}: calibration "${calibration.name}" corrupted the trace of "${name}", but the check ${wrong.kind === `pass` ? `passed it` : `reported ${reported(wrong)}`}. It must report ${owed}.`
            );
          }
          const clean = await recordGuarded(options.driver, plan);
          if (clean.driverError || clean.spin || judge(options, plan, clean.observations, void 0, clean.probes).verdict.kind !== `pass`)
            continue;
          const { verdict } = `forced` in calibration ? await runOne(
            options,
            history,
            options.driver,
            calibration.forced
          ) : await runOne(options, history, calibration.driver);
          if (verdict.kind === `pass`) continue;
          if (rejects(verdict)) return;
          seen.push(`"${name}" reported ${reported(verdict)}`);
        }
        throw new Error(
          `${id}: calibration "${calibration.name}" found no history whose clean trace passes and where the check reports ${owed}${seen.length ? `; ${seen.slice(0, 3).join(`, `)}` : ``}. Add a passing fixed or constructed history that reaches the state its wrong answer changes.`
        );
      }
    };
  });
}
function failure(options, verdict, history, rerun) {
  globalThis.__oracleVerdict?.({
    property: options.id,
    law: lawOf(verdict),
    checkpoint: verdict.checkpoint
  });
  return violationError(options, verdict, history, rerun);
}
function violationError(options, verdict, history, rerun) {
  const { id, law } = options;
  const error = new OracleViolation(
    [
      `${id} violated at checkpoint "${verdict.checkpoint}"${verdict.law ? ` (law: ${verdict.law})` : ``}.`,
      `Law: ${law.statement}`,
      `Difference: ${verdict.difference}`,
      `History: ${reportText(history)}`,
      `Authority: ${law.authority}`,
      `Known limits: ${law.limits}`,
      ...commandLines(`Rerun`, rerun)
    ].join(`
`),
    verdict.cause === void 0 ? void 0 : { cause: verdict.cause }
  );
  if (verdict.values) {
    error.actual = verdict.values.actual;
    error.expected = verdict.values.expected;
    error.showDiff = true;
  }
  return error;
}
function rerunPatternOf(task) {
  const names = [];
  for (let at = task; at; at = at.suite)
    names.unshift(at.name);
  const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, `\\$&`).replace(/["%!\u2018\u2019\u201A\u201B]/g, `.`).split(``).map((c) => {
    const code = c.charCodeAt(0);
    const control = code < 32 || code === 127 || code === 8232 || code === 8233;
    return control ? `\\u${code.toString(16).padStart(4, `0`)}` : c;
  }).join(``);
  return `^${names.map(escape).join(`(?: | > )`)}$`;
}
function rerunOf(task) {
  return commandOf([], void 0, rerunPatternOf(task));
}
function commandOf(env, command, pattern) {
  const psQuoted = (text) => `'${text.replace(/['\u2018\u2019\u201A\u201B]/g, (quote) => quote + quote)}'`;
  const cmdEnv = (value) => /["%!]/.test(value) ? void 0 : value;
  const cmdQuoted = (text) => `"${text}"`;
  const cmdWords = (...parts) => parts.some((part) => part === void 0) ? void 0 : words(parts);
  const words = (parts) => parts.filter((part) => part !== void 0 && part !== ``).join(` `);
  return {
    posix: words([
      ...env.map(
        ([name, value, quote]) => `${name}=${quote ? shellQuoted(value) : value}`
      ),
      command,
      `-t ${shellQuoted(pattern)}`
    ]),
    powershell: words([
      ...env.map(([name, value]) => `$env:${name}=${psQuoted(value)};`),
      command,
      `-t ${psQuoted(pattern)}`
    ]),
    cmd: cmdWords(
      ...env.map(([name, value]) => {
        const quoted = cmdEnv(value);
        return quoted === void 0 ? void 0 : `set "${name}=${quoted}" &&`;
      }),
      // An absent command is nothing in cmd too, not a text without a form.
      command ?? ``,
      `-t ${cmdQuoted(pattern)}`
    )
  };
}
function commandLines(label, command) {
  if (command === void 0) return [];
  return process.platform === `win32` ? [
    `${label} (PowerShell): ${command.powershell}`,
    command.cmd === void 0 ? `${label} (cmd): use the PowerShell line for this name` : `${label} (cmd): ${command.cmd}`
  ] : [`${label}: ${command.posix}`];
}
const shellQuoted = (text) => `'${text.replace(/'/g, `'\\''`)}'`;
const untakeable = (id, history) => new Error(
  `${id}: ${history} a history the arbitrary cannot take back (its \`canShrinkWithoutContext\` is false), so its failures could not shrink. Either the arbitrary cannot generate it, or the history passes through a combinator that cannot map it back. \`.map\` needs an unmapper (its second argument). \`fc.constant\`/\`fc.constantFrom\` take back only primitives or the same object reference, so build objects with \`fc.record\`/\`fc.tuple\` over primitive leaves. \`.chain\`, \`fc.func\`, and \`fc.commands\` cannot take a value back.`
);
function generatedTests(unbound, source) {
  const { id } = unbound;
  const declaredStates = [...source.states ?? [], ...source.measured ?? []];
  const probes = new Map(
    declaredStates.flatMap(
      (state) => typeof state === `string` ? [] : [[state.name, state.probe]]
    )
  );
  if (probes.size > 0 !== (unbound.predict !== void 0))
    throw new Error(
      `${id}: a probe-bound state needs \`predict\`, and \`predict\` needs a probe-bound state. Declare the state as { name, probe }.`
    );
  const options = probes.size > 0 ? { ...unbound, probes } : unbound;
  const bases = source.bases ?? 5;
  if (!(Number.isInteger(bases) && bases >= 1))
    throw new Error(
      `${id}: \`bases\` must be a whole number of at least 1, the number of bases each constructed history runs in a campaign; it is ${reportText(bases)}.`
    );
  const drawnBases = source.drawnBases ?? 0;
  if (!(Number.isInteger(drawnBases) && drawnBases >= 0))
    throw new Error(
      `${id}: \`drawnBases\` must be a whole number of at least 0, the number of bases each constructed history draws from the run's random seed; it is ${reportText(drawnBases)}.`
    );
  for (const construction of source.constructed ?? [])
    if (construction.drawnBases !== void 0 && !(Number.isInteger(construction.drawnBases) && construction.drawnBases >= 0))
      throw new Error(
        `${id}: constructed history "${construction.name}": \`drawnBases\` must be a whole number of at least 0, the number of bases it draws from the run's random seed; it is ${reportText(construction.drawnBases)}.`
      );
  const drawnOf = (index) => source.constructed[index].drawnBases ?? drawnBases;
  const required = (source.states ?? []).map(stateName);
  const constructions = source.constructed ?? [];
  const declared = declaredOf(source);
  const named = new Set(
    constructions.flatMap((construction) => construction.enters)
  );
  const unconstructed = required.filter((state) => !named.has(state));
  if (unconstructed.length > 0)
    throw new Error(
      `${id}: no constructed history enters ${unconstructed.join(`, `)}. A required state needs a constructed history; a state that is only counted belongs in \`measured\`.`
    );
  for (const construction of constructions) {
    const undeclared = construction.enters.filter(
      (state) => declared !== void 0 && !required.includes(state)
    );
    if (undeclared.length > 0)
      throw new Error(
        `${id}: constructed history "${construction.name}" names undeclared states ${undeclared.join(`, `)}.`
      );
  }
  const twice = (names) => names.find((name, at) => names.indexOf(name) !== at);
  const constructedNames = constructions.map(({ name }) => name);
  if (constructedNames.includes(`generated`))
    throw new Error(
      `${id}: constructed history "generated" has the name of a campaign's generated unit, so two tests would share a name. Rename the constructed history.`
    );
  const constructedTwice = twice(constructedNames);
  if (constructedTwice !== void 0)
    throw new Error(
      `${id}: two constructed histories are named "${constructedTwice}", so two tests would share a name. Give each constructed history its own name.`
    );
  const fixedTwice = twice((source.fixed ?? []).map(({ name }) => name));
  if (fixedTwice !== void 0)
    throw new Error(
      `${id}: two fixed histories are named "${fixedTwice}", so two tests would share a name. Give each fixed history its own name.`
    );
  const predicateFor = (constructionOf, counts, shrinkUntil, rerun, violations) => {
    let firstKind;
    const keeps = (kind) => (firstKind ??= kind) === kind;
    return async (history) => {
      if (firstKind !== void 0 && performance.now() >= shrinkUntil) return;
      let outcome;
      try {
        outcome = await runOne(options, history);
      } catch (error2) {
        if (keeps(
          error2 instanceof OracleModelError ? `model` : error2 instanceof OracleDataError ? `data` : `setup`
        ))
          throw error2;
        return;
      }
      const { verdict, reached } = outcome;
      assertDeclared(id, declared, reached);
      for (const state of reached)
        counts.set(state, (counts.get(state) ?? 0) + 1);
      if (verdict.kind === `pass`) {
        const construction = constructionOf.get(history);
        const missing = construction?.enters.filter((state) => !reached.has(state)) ?? [];
        if (missing.length === 0 || !keeps(`constructed-reach`)) return;
        throw new Error(
          `${id}: constructed history "${construction.name}" did not enter ${missing.join(`, `)}. A constructed history must reach every state it names.`
        );
      }
      if (!keeps(`law:${lawOf(verdict)}`)) return;
      const error = failure(options, verdict, history, rerun);
      violations.set(error, { verdict, history });
      throw error;
    };
  };
  const constructedAt = (seed, index, registering = false) => {
    return buildConstruction(
      id,
      source.arbitrary,
      constructions[index],
      seed + index,
      registering
    );
  };
  const constructedBases = (seed, index, runSeed2) => {
    const build = (at, count) => buildBases(id, source.arbitrary, constructions[index], at + index, count);
    const drawn = drawnOf(index);
    if (drawn === 0) return build(seed, bases);
    if (seed === runSeed2) return build(seed, bases + drawn);
    return [
      ...build(seed, bases),
      ...build(runSeed2, bases + drawn).slice(bases)
    ];
  };
  for (const [index, fixed] of (source.fixed ?? []).entries())
    if (!source.arbitrary.canShrinkWithoutContext(fixed.history))
      throw untakeable(id, `fixed history ${index} ("${fixed.name}") is`);
  const firstSeed = source.fixedSeeds[0] ?? 0;
  for (const index of constructions.keys())
    constructedAt(firstSeed, index, true);
  const unitNames = [...constructedNames, `generated`];
  let randomParameters;
  const runSeed = () => (randomParameters ??= oraclePropertyOptions(source.runs, id)).seed;
  const runUnit = async (task, signal, unit, seed, base, random) => {
    const started = performance.now();
    const index = constructedNames.indexOf(unit);
    const constructionOf = /* @__PURE__ */ new Map();
    let drawnFrom;
    const { reporter: _reporter, asyncReporter: _asyncReporter, ...rest } = base;
    let run = rest;
    if (index >= 0) {
      if (!random && drawnOf(index) > 0) drawnFrom = runSeed();
      const histories = constructedBases(seed, index, drawnFrom ?? seed);
      for (const history of histories)
        constructionOf.set(history, constructions[index]);
      run = withOracleFixedHistories(
        run.path === void 0 ? { ...run, numRuns: 0 } : run,
        histories.map((history) => [history])
      );
    }
    oracleRoute(oracleRouteOf(run));
    const counts = new Map(
      [...declared ?? []].map((state) => [state, 0])
    );
    const replayed = { name: `random seed: ${unit}`, suite: task.suite };
    const rerun = random ? void 0 : rerunOf(task);
    const violations = /* @__PURE__ */ new Map();
    const timeout = timeoutOf(options);
    const shrinkUntil = run.path !== void 0 ? -Infinity : timeout > 0 ? started + timeout / 2 : Infinity;
    const details = await fc.check(
      fc.asyncProperty(
        source.arbitrary,
        predicateFor(constructionOf, counts, shrinkUntil, rerun, violations)
      ),
      run
    );
    recordOracleReplay(id, details);
    if (details.failed) {
      const report = await fc.asyncDefaultReportMessage(details);
      const path = details.counterexamplePath;
      const at = path === null ? -1 : Number(path.split(`:`)[0]);
      const drawn = drawnFrom !== void 0 && at >= bases;
      const replay = path === null ? void 0 : commandOf(
        [
          [
            oracleEnvName(`SEED`),
            `${drawn ? drawnFrom : details.seed}`,
            false
          ],
          [oracleEnvName(`PATH`), `${path}`, false],
          [oracleEnvName(`PROPERTY`), id, true],
          [oracleEnvName(`UNIT`), replayed.name, true]
        ],
        `vitest run`,
        rerunPatternOf(replayed)
      );
      const thrown = violations.get(details.errorInstance);
      const cause = random && thrown ? violationError(options, thrown.verdict, thrown.history, replay) : details.errorInstance;
      throw new Error(
        [
          report,
          ...drawn ? [
            `Drawn base: example ${at} is base ${at} of constructed history "${unit}" drawn from the run's random seed ${drawnFrom} (its ORACLE_SEED line), not from seed ${seed}. The counterexample above is its full history, and the Replay line runs it with the run's seed; a rerun draws other bases, so it would hide this failure. Before you rerun, replay this history on the base commit: the Replay line, or the counterexample as a fixed history. If the base fails too, the failure is not this change's: file it with its full history, or find its issue, and do not block on it (R42; base replay is not automated).`
          ] : [],
          ...commandLines(`Rerun`, rerun),
          ...commandLines(`Replay`, replay)
        ].join(`
`),
        { cause }
      );
    }
    if (!signal.aborted)
      process.stdout.write(`${id} ${task.name} reach ${countsText(counts)}
`);
  };
  const fixedUnits = source.fixedSeeds.flatMap(
    (seed) => unitNames.map((unit) => ({
      name: `fixed seed ${seed}: ${unit}`,
      route: `fixed seed`,
      replays: [],
      run: (task, signal) => runUnit(
        task,
        signal,
        unit,
        seed,
        oracleFixedSeed(seed, { numRuns: oracleRuns(source.runs) }),
        false
      )
    }))
  );
  const randomUnits = unitNames.map((unit) => ({
    name: `random seed: ${unit}`,
    route: `random seed`,
    // During a path replay, only the unit the replay names runs.
    replays: replaySelects(`random seed: ${unit}`) ? [id] : [],
    run: (task, signal) => {
      randomParameters ??= oraclePropertyOptions(source.runs, id);
      return runUnit(
        task,
        signal,
        unit,
        randomParameters.seed,
        randomParameters,
        true
      );
    }
  }));
  const fixedTests = (source.fixed ?? []).map((fixed) => ({
    name: `fixed history: ${fixed.name}`,
    route: `fixed history`,
    replays: [],
    run: async (task) => {
      const { verdict, reached } = await runOne(options, fixed.history);
      assertDeclared(id, declared, reached);
      if (verdict.kind === `violation`)
        throw failure(options, verdict, fixed.history, rerunOf(task));
      const missing = (fixed.enters ?? []).filter(
        (state) => !reached.has(state)
      );
      if (missing.length > 0)
        throw new Error(
          `${id}: fixed history "${fixed.name}" did not enter ${missing.join(`, `)}; it entered ${[...reached].sort().join(`, `) || `no declared state`}. A fixed history must reach every state it names.`
        );
    }
  }));
  const namedHistories = () => [
    ...(source.fixed ?? []).map(({ name, history }) => ({
      name: `fixed history: ${name}`,
      history: () => history
    })),
    ...constructions.map(({ name }, index) => ({
      name: `constructed history: ${name}`,
      history: () => constructedAt(firstSeed, index)
    }))
  ];
  const sampled = () => fc.sample(source.arbitrary, { seed: firstSeed, numRuns: 3 });
  const determinism = [
    ...namedHistories(),
    ...[0, 1, 2].map((index) => ({
      name: `generated ${index}`,
      history: () => sampled()[index]
    }))
  ].map(
    ({ name, history }) => determinismTest(options, `determinism: ${name}`, () => [
      { name, history: history() }
    ])
  );
  const calibrations = calibrationTests(options, () => [
    ...namedHistories().map(({ name, history }) => ({
      name,
      history: history()
    })),
    ...fc.sample(source.arbitrary, { seed: firstSeed, numRuns: 100 }).map((history, index) => ({ name: `sample ${index}`, history }))
  ]);
  const tests = [
    ...fixedUnits,
    ...randomUnits,
    ...fixedTests,
    ...calibrations,
    ...determinism
  ];
  assertReplayUnit(
    id,
    randomUnits.map(({ name }) => name)
  );
  return tests;
}
function recordRegistration(id, law, histories) {
  const manifest = process.env.ORACLE_MANIFEST;
  if (manifest === void 0) return;
  appendFileSync(
    manifest,
    `${JSON.stringify({
      id,
      file: relativeTestFile(),
      authority: law.authority,
      histories: Array.isArray(histories) ? histories.length : { runs: histories.runs }
    })}
`
  );
}
function relativeTestFile() {
  return expect.getState().testPath ?? `<test file>`;
}
export {
  OracleDataError,
  OracleModelError,
  OracleViolation,
  differs,
  forwardCut,
  oracleProperty,
  pass,
  scheduleFrom,
  useOracleClock,
  violation,
  withinTurns
};
//# sourceMappingURL=oracle-property.js.map
