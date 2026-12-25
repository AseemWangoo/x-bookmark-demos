export type PresetId = "cross-document-synthesis" | "structured-data-audit" | "parallel-code-triage" | "custom";

export type Preset = {
  id: PresetId;
  title: string;
  blurb: string;
  prompt: string;
  sampleFiles: string[];
};

export const PRESETS: Preset[] = [
  {
    id: "cross-document-synthesis",
    title: "Cross-document synthesis",
    blurb: "Reconcile three short memos about a fictional library digitization week.",
    prompt:
      "Read the three library memos. Extract each site's scan count, blocker, and next step. Note disagreements. Write a short synthesis a coordinator can send.",
    sampleFiles: ["memo-east.txt", "memo-west.txt", "memo-finance.txt"],
  },
  {
    id: "structured-data-audit",
    title: "Structured data audit",
    blurb: "Audit a tiny sensor CSV against notes that describe the expected schema.",
    prompt:
      "Audit sensors.csv against schema-notes.json. List missing fields, out-of-range values, duplicate ids, and a one-line verdict.",
    sampleFiles: ["sensors.csv", "schema-notes.json"],
  },
  {
    id: "parallel-code-triage",
    title: "Parallel code triage",
    blurb: "Triage three short Python snippets in parallel, then merge the findings.",
    prompt:
      "Triage triage-a.py, triage-b.py, and triage-c.py. For each file, name the bug, the failing input, and a one-line fix. Then merge the three reports.",
    sampleFiles: ["triage-a.py", "triage-b.py", "triage-c.py"],
  },
  {
    id: "custom",
    title: "Custom prompt",
    blurb: "Write your own task. Live mode can use the bundled sample files.",
    prompt: "",
    sampleFiles: [],
  },
];

export function presetById(id: string): Preset {
  const found = PRESETS.find((preset) => preset.id === id);
  return found ?? PRESETS[0]!;
}
