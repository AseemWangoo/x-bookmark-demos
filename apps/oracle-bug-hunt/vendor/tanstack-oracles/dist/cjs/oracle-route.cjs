"use strict";
Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
const fixedSeedKey = /* @__PURE__ */ Symbol.for(
  `@tanstack/oracles/fixed-seed`
);
function oracleFixedSeed(seed, parameters) {
  return { ...parameters, seed, [fixedSeedKey]: seed };
}
function oracleRoute(route) {
  globalThis.__oracleRoute?.(route);
}
function oracleRouteOf(parameters) {
  if (parameters.seed === void 0) return `random seed`;
  if (parameters.path !== void 0) return `fixed history`;
  const declared = parameters[fixedSeedKey];
  return parameters.seed === declared ? `fixed seed` : `random seed`;
}
exports.fixedSeedKey = fixedSeedKey;
exports.oracleFixedSeed = oracleFixedSeed;
exports.oracleRoute = oracleRoute;
exports.oracleRouteOf = oracleRouteOf;
//# sourceMappingURL=oracle-route.cjs.map
