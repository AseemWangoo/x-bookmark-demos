export type ArchitectureComponent = {
  id: string;
  name: string;
  role: string;
  owner: string;
  talksTo: string[];
  x: number;
  y: number;
  w: number;
  h: number;
};

export const ARCHITECTURE: ArchitectureComponent[] = [
  {
    id: "api-gateway",
    name: "API gateway",
    role: "TLS edge and request routing",
    owner: "platform team",
    talksTo: ["auth-service", "billing-api"],
    x: 48,
    y: 36,
    w: 168,
    h: 72,
  },
  {
    id: "auth-service",
    name: "Auth service",
    role: "session tokens",
    owner: "identity team",
    talksTo: ["api-gateway"],
    x: 280,
    y: 36,
    w: 168,
    h: 72,
  },
  {
    id: "billing-api",
    name: "Billing API",
    role: "invoices and usage",
    owner: "revenue team",
    talksTo: ["ledger-db"],
    x: 48,
    y: 220,
    w: 168,
    h: 72,
  },
  {
    id: "ledger-db",
    name: "Ledger DB",
    role: "append-only money log",
    owner: "revenue team",
    talksTo: ["billing-api"],
    x: 280,
    y: 220,
    w: 168,
    h: 72,
  },
];

export type FunctionCall = {
  call_id: string;
  name: string;
  arguments: string;
};

export type FunctionCallOutputEvent = {
  type: "response.item.create";
  event_id: string;
  item: {
    type: "function_call_output";
    call_id: string;
    output: string;
  };
};

export type ResponseCreateEvent = {
  type: "response.create";
  event_id: string;
};

export const LIVE_TOOLS = [
  {
    type: "function" as const,
    name: "lookup_component",
    description: "Look up a sketched architecture component by id, including role and neighbors.",
    parameters: {
      type: "object",
      properties: {
        id: { type: "string", description: "Component id such as api-gateway or billing-api." },
      },
      required: ["id"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    type: "function" as const,
    name: "lookup_service_owner",
    description: "Look up which team owns a sketched service.",
    parameters: {
      type: "object",
      properties: {
        service: { type: "string", description: "Service id such as api-gateway." },
      },
      required: ["service"],
      additionalProperties: false,
    },
    strict: true,
  },
];

export function componentById(id: string): ArchitectureComponent | undefined {
  return ARCHITECTURE.find((item) => item.id === id);
}

export function extractFunctionCalls(envelope: unknown): FunctionCall[] {
  if (!isRecord(envelope) || envelope.type !== "response.event") return [];
  const nested = envelope.event;
  if (!isRecord(nested) || nested.type !== "response.output_item.done") return [];
  const item = nested.item;
  if (!isRecord(item) || item.type !== "function_call") return [];
  if (typeof item.call_id !== "string" || typeof item.name !== "string") return [];
  const args = typeof item.arguments === "string" ? item.arguments : JSON.stringify(item.arguments ?? {});
  return [{ call_id: item.call_id, name: item.name, arguments: args }];
}

export function runLocalTool(call: FunctionCall): { output: string; pinId: string | null; summary: string } {
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(call.arguments) as Record<string, unknown>;
  } catch {
    parsed = {};
  }
  switch (call.name) {
    case "lookup_component": {
      const id = typeof parsed.id === "string" ? parsed.id : "";
      const component = componentById(id);
      if (!component) {
        return {
          output: JSON.stringify({ error: "unknown component", id }),
          pinId: null,
          summary: `lookup_component(${id || "?"}) → unknown`,
        };
      }
      return {
        output: JSON.stringify({
          id: component.id,
          name: component.name,
          role: component.role,
          owner: component.owner,
          talksTo: component.talksTo,
        }),
        pinId: component.id,
        summary: `lookup_component(${component.id}) → ${component.role}`,
      };
    }
    case "lookup_service_owner": {
      const service = typeof parsed.service === "string" ? parsed.service : "";
      const component = componentById(service);
      if (!component) {
        return {
          output: JSON.stringify({ error: "unknown service", service }),
          pinId: null,
          summary: `lookup_service_owner(${service || "?"}) → unknown`,
        };
      }
      return {
        output: JSON.stringify({ service: component.id, team: component.owner }),
        pinId: component.id,
        summary: `lookup_service_owner(${component.id}) → ${component.owner}`,
      };
    }
    default:
      return {
        output: JSON.stringify({ error: "unknown tool", name: call.name }),
        pinId: null,
        summary: `${call.name} → unknown tool`,
      };
  }
}

export function functionCallOutputEvent(callId: string, output: string, eventId: string): FunctionCallOutputEvent {
  return {
    type: "response.item.create",
    event_id: eventId,
    item: {
      type: "function_call_output",
      call_id: callId,
      output,
    },
  };
}

export function responseCreateEvent(eventId: string): ResponseCreateEvent {
  return { type: "response.create", event_id: eventId };
}

export function calloutAnchor(pinId: string | null): { x: number; y: number } | null {
  if (!pinId) return null;
  const component = componentById(pinId);
  if (!component) return null;
  return { x: component.x, y: component.y + component.h + 6 };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
