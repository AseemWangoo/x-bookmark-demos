import { loadSculta, type ScultaEngine, type ScultaObservation } from "sculta-3d/edge";

export type RunResult =
  | { ok: true; observation: ScultaObservation; glb: Uint8Array; part: string }
  | { ok: false; error: string; observation: ScultaObservation | null };

let enginePromise: Promise<ScultaEngine> | null = null;

function getEngine(): Promise<ScultaEngine> {
  if (!enginePromise) {
    enginePromise = loadSculta(fetch("/sculta.wasm")).catch((error: unknown) => {
      enginePromise = null;
      throw error;
    });
  }
  return enginePromise;
}

export async function runPipe(code: string): Promise<RunResult> {
  let engine: ScultaEngine;
  try {
    engine = await getEngine();
  } catch (error) {
    return { ok: false, error: errorText(error), observation: null };
  }
  const session = engine.createSession();
  try {
    const observation = session.eval(code, { strict: true });
    if (!observation.ok) {
      return { ok: false, error: observation.text || "Sculta rejected this pipe.", observation };
    }
    const raw = session.exportBytes("glb");
    const glb = new Uint8Array(raw);
    const part = Object.keys(observation.parts)[0] ?? "part";
    return { ok: true, observation, glb, part };
  } catch (error) {
    return { ok: false, error: errorText(error), observation: null };
  } finally {
    session.free();
  }
}

export function watertightLabel(observation: ScultaObservation): string | null {
  const parts = Object.entries(observation.parts);
  if (parts.length === 0) return null;
  return parts
    .map(([name, invariants]) => `${name} ${invariants.watertight ? "WT=ok" : "WT=open"}`)
    .join(" · ");
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
