import type {
  DecomposeResponse,
  RecolorResponse,
  RunMode,
  StatusPayload,
  SvgResponse,
  UploadImage,
} from "../../shared/types.ts";

export async function fetchStatus(): Promise<StatusPayload> {
  const response = await fetch("/api/status");
  if (!response.ok) throw new Error(await errorText(response, "Status check failed."));
  return response.json() as Promise<StatusPayload>;
}

export async function postDecompose(body: {
  mode: RunMode;
  fixtureId: string | null;
  image: UploadImage | null;
  width: number | null;
  height: number | null;
}): Promise<DecomposeResponse> {
  const response = await fetch("/api/decompose", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await errorText(response, "Split failed."));
  return response.json() as Promise<DecomposeResponse>;
}

export async function postRecolor(body: {
  mode: RunMode;
  hex: string;
  mimeType: UploadImage["mimeType"];
  dataBase64: string;
  kind: "background" | "foreground" | "text-raster";
  width: number;
  height: number;
  fixtureId: string | null;
}): Promise<RecolorResponse> {
  const response = await fetch("/api/recolor", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await errorText(response, "Model recolour failed."));
  return response.json() as Promise<RecolorResponse>;
}

export async function postSvg(body: {
  mode: RunMode;
  fixtureId: string | null;
  image: UploadImage | null;
  width: number | null;
  height: number | null;
}): Promise<SvgResponse> {
  const response = await fetch("/api/svg", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await errorText(response, "SVG layering failed."));
  return response.json() as Promise<SvgResponse>;
}

async function errorText(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    return body.error ?? fallback;
  } catch {
    return fallback;
  }
}
