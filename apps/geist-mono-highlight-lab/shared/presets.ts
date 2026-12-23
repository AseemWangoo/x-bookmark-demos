export const PRESET_IDS = ["ts", "py", "rs", "sql", "sh", "json", "prose"] as const;

export type PresetId = (typeof PRESET_IDS)[number];

export type Preset = {
  id: PresetId;
  label: string;
  filename: string;
  note?: string;
  source: string;
};

export const PRESETS: readonly Preset[] = [
  {
    id: "ts",
    label: "TypeScript",
    filename: "pending.ts",
    source: `type Task = { id: number; done: boolean };

// Return open task IDs in order
export function pending(tasks: Task[]) {
  return tasks
    .filter((task) => !task.done)
    .map(({ id }) => id)
    .sort((a, b) => a - b);
}
`,
  },
  {
    id: "py",
    label: "Python",
    filename: "keywords.py",
    source: `from collections import Counter

# Rank words by frequency
def top_words(text, limit=3):
    words = text.lower().split()
    counts = Counter(words)
    return counts.most_common(limit)

print(top_words("red blue red"))
`,
  },
  {
    id: "rs",
    label: "Rust",
    filename: "sum.rs",
    source: `fn main() {
    let input = "10,20,skip,30";
    let total: i32 = input
        .split(',')
        .filter_map(|s| s.parse::<i32>().ok())
        .sum();
    println!("total: {}", total);
}
`,
  },
  {
    id: "sql",
    label: "SQL",
    filename: "revenue.sql",
    source: `SELECT c.name, SUM(o.total) AS revenue
FROM customers AS c
JOIN orders AS o ON o.customer_id = c.id
WHERE o.status = 'paid'
GROUP BY c.id, c.name
HAVING SUM(o.total) > 100
ORDER BY revenue DESC
LIMIT 5;
`,
  },
  {
    id: "sh",
    label: "Bash",
    filename: "deploy.sh",
    source: `#!/usr/bin/env bash
set -euo pipefail

# Build and copy the static lab
root="$(cd "$(dirname "$0")" && pwd)"
cd "$root"
bun install
bun run build
echo "built $(date -u +%Y-%m-%dT%H:%M:%SZ)"
`,
  },
  {
    id: "json",
    label: "JSON",
    filename: "theme.json",
    source: `{
  "name": "geist-mono-highlight-lab",
  "thme": 1,
  "dpth": 100,
  "palette": "light",
  "presets": ["ts", "py", "rs", "sql", "sh", "json"]
}
`,
  },
  {
    id: "prose",
    label: "Prose stress test",
    filename: "notes.txt",
    note: "Prose stress test: shows where the model misreads ordinary words",
    source: `Please return the class notes from the meeting. We will import the data later, if the price is right.

The default plan is to export a short report, then continue with the review. None of these sentences are source code.
`,
  },
];

export function presetById(id: PresetId): Preset {
  const preset = PRESETS.find((item) => item.id === id);
  if (!preset) {
    throw new Error(`Unknown preset: ${id}`);
  }
  return preset;
}
