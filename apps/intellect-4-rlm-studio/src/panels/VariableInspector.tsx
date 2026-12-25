import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { VariableSnap } from "../../shared/trace.ts";

export function VariableInspector({ variables }: { variables: VariableSnap[] }) {
  return (
    <Card data-panel="variables" className="min-h-48 bg-[#eef3ea]">
      <CardHeader>
        <CardTitle className="text-base">Variable inspector</CardTitle>
      </CardHeader>
      <CardContent>
        {variables.length === 0 ? (
          <p className="text-sm text-stone-700">Names, types, and short reprs appear here after each kernel step.</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-stone-600">
                <th className="py-1 pr-2">Name</th>
                <th className="py-1 pr-2">Type</th>
                <th className="py-1 pr-2">Repr</th>
                <th className="py-1">Label</th>
              </tr>
            </thead>
            <tbody>
              {variables.map((variable) => (
                <tr key={variable.name} className="border-t border-stone-300 align-top">
                  <td className="py-1 pr-2 font-mono">{variable.name}</td>
                  <td className="py-1 pr-2">{variable.type}</td>
                  <td className="py-1 pr-2 font-mono">{variable.repr}</td>
                  <td className="py-1">
                    <Badge variant="outline">{variable.label}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
