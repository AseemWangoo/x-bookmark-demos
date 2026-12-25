import type { TraceEvent } from "./trace.ts";

export type AgentStatus = "pending" | "running" | "done" | "error" | "merged";

export type TreeNode = {
  id: string;
  name: string;
  parentId: string | null;
  status: AgentStatus;
  task: string;
  result: string | null;
  label: string;
  children: TreeNode[];
};

export type TreePhase = "idle" | "fanout" | "merged";

export function emptyRoot(label: string): TreeNode {
  return {
    id: "root",
    name: "root",
    parentId: null,
    status: "running",
    task: "Lead task",
    result: null,
    label,
    children: [],
  };
}

export function buildSubagentTree(events: TraceEvent[], fallbackLabel: string): TreeNode {
  const root = emptyRoot(fallbackLabel);
  const nodes = new Map<string, TreeNode>([[root.id, root]]);

  for (const event of events) {
    switch (event.type) {
      case "spawn": {
        const child: TreeNode = {
          id: event.childId,
          name: event.name,
          parentId: event.parentId,
          status: "running",
          task: event.task,
          result: null,
          label: event.label,
          children: [],
        };
        nodes.set(child.id, child);
        const parent = nodes.get(event.parentId) ?? root;
        if (!parent.children.some((item) => item.id === child.id)) {
          parent.children.push(child);
        }
        break;
      }
      case "agent_status": {
        const node = nodes.get(event.agentId);
        if (node) {
          node.status = event.status;
          node.label = event.label;
        }
        break;
      }
      case "merge": {
        const child = nodes.get(event.childId);
        if (child) {
          child.status = "merged";
          child.result = event.result;
          child.label = event.label;
        }
        break;
      }
      case "banner":
      case "model":
      case "kernel":
      case "variables":
      case "meter":
      case "compaction":
      case "final":
        break;
      default: {
        const _exhaustive: never = event;
        return _exhaustive;
      }
    }
  }
  return root;
}

export function treePhase(root: TreeNode): TreePhase {
  if (root.children.length === 0) return "idle";
  const descendants = flatten(root).filter((node) => node.id !== "root");
  if (descendants.length > 0 && descendants.every((node) => node.status === "merged")) {
    return "merged";
  }
  return "fanout";
}

export function flatten(node: TreeNode): TreeNode[] {
  return [node, ...node.children.flatMap(flatten)];
}
