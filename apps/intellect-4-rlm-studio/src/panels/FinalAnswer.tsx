import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function FinalAnswer({ answer }: { answer: { text: string; label: string } | null }) {
  return (
    <Card data-panel="answer" className="min-h-36 bg-[#f7f1e8]">
      <CardHeader>
        <CardTitle className="text-base">Final answer</CardTitle>
      </CardHeader>
      <CardContent>
        {answer ? (
          <div className="space-y-2">
            <Badge>{answer.label}</Badge>
            <p className="text-sm leading-6 text-stone-900">{answer.text}</p>
          </div>
        ) : (
          <p className="text-sm text-stone-700">The final answer and its source label appear here when the run finishes.</p>
        )}
      </CardContent>
    </Card>
  );
}
