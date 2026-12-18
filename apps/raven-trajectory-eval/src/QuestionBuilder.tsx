import { useState } from "react";

import { Button } from "./components/ui/button.tsx";
import { Input } from "./components/ui/input.tsx";
import { Textarea } from "./components/ui/textarea.tsx";
import { MAX_QUESTIONS } from "./lib/labels.ts";
import {
  PRESETS,
  PRESET_ORDER,
  defaultDrafts,
  type DraftQuestion,
  type Question,
} from "./lib/questions.ts";

export function QuestionBuilder({
  drafts,
  onChange,
}: {
  drafts: DraftQuestion[];
  onChange: (next: DraftQuestion[]) => void;
}) {
  const missing = PRESET_ORDER.filter((id) => !drafts.some((draft) => draft.id === id));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium">Questions</h2>
        <span className="mono text-muted-foreground">
          {drafts.length}/{MAX_QUESTIONS}
        </span>
      </div>
      <ul className="flex flex-col gap-1.5">
        {drafts.map((draft) => (
          <li key={draft.id} className="rounded-lg border border-border px-2 py-1.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm">{draft.question.instructions}</p>
                <p className="mono text-muted-foreground">
                  {draft.id} · {draft.question.type === "score" ? "rubric (score)" : draft.question.type}
                </p>
              </div>
              <Button type="button" variant="ghost" size="xs" onClick={() => onChange(drafts.filter((item) => item.id !== draft.id))}>
                Remove
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {missing.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {missing.map((id) => (
            <Button
              key={id}
              type="button"
              variant="outline"
              size="xs"
              disabled={drafts.length >= MAX_QUESTIONS}
              onClick={() => onChange([...drafts, { id, question: structuredClone(PRESETS[id]) as Question }])}
            >
              {PRESETS[id].instructions}
            </Button>
          ))}
        </div>
      ) : null}
      <CustomQuestion
        disabled={drafts.length >= MAX_QUESTIONS}
        onAdd={(draft) => onChange([...drafts, draft])}
        taken={new Set(drafts.map((draft) => draft.id))}
      />
      {drafts.length === 0 ? (
        <Button type="button" variant="secondary" size="sm" onClick={() => onChange(defaultDrafts())}>
          Restore presets
        </Button>
      ) : null}
    </div>
  );
}

function CustomQuestion({
  disabled,
  taken,
  onAdd,
}: {
  disabled: boolean;
  taken: Set<string>;
  onAdd: (draft: DraftQuestion) => void;
}) {
  const [type, setType] = useState<Question["type"]>("noul");
  const [instructions, setInstructions] = useState("");
  const [options, setOptions] = useState([
    { key: "a", description: "" },
    { key: "b", description: "" },
  ]);
  const [levels, setLevels] = useState(["", ""]);
  const [error, setError] = useState<string | null>(null);

  function add() {
    const text = instructions.trim();
    if (!text) {
      setError("Each question needs instructions.");
      return;
    }
    const id = nextId(taken);
    if (type === "noul") {
      onAdd({ id, question: { type: "noul", instructions: text } });
    } else if (type === "choice") {
      const criteria: Record<string, string> = {};
      for (const option of options) {
        const key = option.key.trim();
        const description = option.description.trim();
        if (!key || !description) {
          setError("Choice questions need 2 to 16 named options.");
          return;
        }
        if (criteria[key]) {
          setError("Choice option keys must be unique.");
          return;
        }
        criteria[key] = description;
      }
      if (Object.keys(criteria).length < 2 || Object.keys(criteria).length > 16) {
        setError("Choice questions need 2 to 16 options.");
        return;
      }
      onAdd({ id, question: { type: "choice", instructions: text, criteria } });
    } else if (type === "score") {
      const criteria = levels.map((level) => level.trim());
      if (criteria.some((level) => level.length === 0) || criteria.length < 2 || criteria.length > 10) {
        setError("Rubric questions need 2 to 10 levels, lowest first.");
        return;
      }
      onAdd({ id, question: { type: "score", instructions: text, criteria } });
    } else {
      const exhaustive: never = type;
      setError(exhaustive);
      return;
    }
    setInstructions("");
    setError(null);
  }

  return (
    <details className="rounded-lg border border-border px-2 py-1.5">
      <summary className="cursor-pointer text-sm font-medium">Custom question</summary>
      <div className="mt-2 flex flex-col gap-2">
        <div className="flex gap-1">
          {(
            [
              ["noul", "Yes/no"],
              ["choice", "Multiple choice"],
              ["score", "Rubric (score)"],
            ] as const
          ).map(([value, label]) => (
            <Button key={value} type="button" size="xs" variant={type === value ? "default" : "outline"} onClick={() => setType(value)}>
              {label}
            </Button>
          ))}
        </div>
        <Textarea value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="Instructions" aria-label="Custom question instructions" />
        {type === "choice" ? (
          <div className="flex flex-col gap-1">
            {options.map((option, index) => (
              <div key={index} className="flex gap-1">
                <Input
                  aria-label={`Option ${index + 1} key`}
                  value={option.key}
                  onChange={(event) => setOptions(options.map((item, itemIndex) => (itemIndex === index ? { ...item, key: event.target.value } : item)))}
                />
                <Input
                  aria-label={`Option ${index + 1} description`}
                  value={option.description}
                  onChange={(event) =>
                    setOptions(options.map((item, itemIndex) => (itemIndex === index ? { ...item, description: event.target.value } : item)))
                  }
                />
              </div>
            ))}
            <div className="flex gap-1">
              <Button type="button" size="xs" variant="outline" disabled={options.length >= 16} onClick={() => setOptions([...options, { key: "", description: "" }])}>
                Add option
              </Button>
              <Button type="button" size="xs" variant="ghost" disabled={options.length <= 2} onClick={() => setOptions(options.slice(0, -1))}>
                Drop option
              </Button>
            </div>
          </div>
        ) : null}
        {type === "score" ? (
          <div className="flex flex-col gap-1">
            {levels.map((level, index) => (
              <Input
                key={index}
                aria-label={`Level ${index + 1}, lowest first`}
                value={level}
                placeholder={`Level ${index + 1}`}
                onChange={(event) => setLevels(levels.map((item, itemIndex) => (itemIndex === index ? event.target.value : item)))}
              />
            ))}
            <div className="flex gap-1">
              <Button type="button" size="xs" variant="outline" disabled={levels.length >= 10} onClick={() => setLevels([...levels, ""])}>
                Add level
              </Button>
              <Button type="button" size="xs" variant="ghost" disabled={levels.length <= 2} onClick={() => setLevels(levels.slice(0, -1))}>
                Drop level
              </Button>
            </div>
          </div>
        ) : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button type="button" size="sm" disabled={disabled} onClick={add}>
          Add question
        </Button>
      </div>
    </details>
  );
}

function nextId(taken: Set<string>): string {
  let n = 1;
  while (taken.has(`custom_${n}`)) n += 1;
  return `custom_${n}`;
}
