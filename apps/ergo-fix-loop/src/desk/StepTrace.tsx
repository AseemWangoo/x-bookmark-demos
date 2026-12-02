import { statusLabel, type StepView } from "../../shared/types.ts";

export function StepTrace({
  steps,
  selected,
  onSelect,
}: {
  steps: StepView[];
  selected: number | undefined;
  onSelect: (index: number) => void;
}) {
  if (steps.length === 0) {
    return <p className="text-sm text-muted-foreground">No steps yet.</p>;
  }
  return (
    <ol className="flex flex-col gap-1" data-testid="step-list">
      {steps.map((step) => {
        const pressed = step.index === selected;
        return (
          <li key={step.index}>
            <button
              type="button"
              className={`flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-left text-sm ring-1 ring-foreground/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${pressed ? "bg-muted" : "bg-transparent"}`}
              aria-pressed={pressed}
              onClick={() => onSelect(step.index)}
            >
              <span>Step {step.index}</span>
              <span className={step.status === "tests_passed" ? "text-emerald-300" : step.status === "tests_failed" ? "text-red-300" : ""}>
                {statusLabel(step.status)}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
