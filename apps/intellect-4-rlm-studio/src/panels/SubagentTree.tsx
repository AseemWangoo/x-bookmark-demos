import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { TreeNode, TreePhase } from "../../shared/tree.ts";

export function SubagentTree({ tree, phase }: { tree: TreeNode; phase: TreePhase }) {
  return (
    <Card data-panel="tree" data-tree-state={phase} className="min-h-56 bg-[#f3eef6]">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          Sub-agent call tree
          <Badge variant="outline">{phase}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {tree.children.length === 0 ? (
          <p className="text-sm text-stone-700">The tree fans out when sub-agents spawn and merges back when they report.</p>
        ) : null}
        <TreeBranch node={tree} depth={0} phase={phase} />
      </CardContent>
    </Card>
  );
}

function TreeBranch({ node, depth, phase }: { node: TreeNode; depth: number; phase: TreePhase }) {
  return (
    <div className="tree-node" style={{ marginLeft: depth * 16 }} data-status={node.status}>
      <div className={`tree-card ${phase === "fanout" && node.id !== "root" ? "tree-fan" : ""} ${node.status === "merged" ? "tree-merge" : ""}`}>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <strong>{node.name}</strong>
          <Badge variant="secondary">{node.status}</Badge>
          <Badge variant="outline">{node.label}</Badge>
        </div>
        <p className="mt-1 text-xs text-stone-700">{node.task}</p>
        {node.result ? <p className="mt-1 text-xs text-stone-900">{node.result}</p> : null}
      </div>
      {node.children.map((child) => (
        <TreeBranch key={child.id} node={child} depth={depth + 1} phase={phase} />
      ))}
    </div>
  );
}
