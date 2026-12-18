import { evidenceNoteFor, interpretAnswer, type Interpreted } from "./answers.ts";
import { resolveEvidenceSource, type EvidencePassage } from "./evidence.ts";
import type { QuestionMap } from "./questions.ts";
import type { TimelineItem } from "./trajectory.ts";

export type EvidenceChip = {
  itemId: string;
  label: string;
  text: string;
  start?: number;
  end?: number;
  provenance: string;
  score?: number;
};

export type VerdictView = {
  questionId: string;
  instructions: string;
  status: Interpreted["status"];
  headline: string;
  detail: string;
  confidence?: number;
  probabilities?: { label: string; probability: number }[];
  provenance: string;
  evidenceNote: string | null;
  quotes: string[];
  chips: EvidenceChip[];
};

export function buildVerdicts(
  questions: QuestionMap,
  answers: Record<string, unknown>,
  items: TimelineItem[],
  provenance: string,
): VerdictView[] {
  return Object.entries(questions).map(([questionId, question]) => {
    const interpreted = interpretAnswer(answers[questionId], question);
    const chips = interpreted.status === "answered" ? chipsFor(interpreted.passages, items, provenance) : [];
    return {
      questionId,
      instructions: question.instructions,
      status: interpreted.status,
      headline: interpreted.headline,
      detail: interpreted.detail,
      confidence: interpreted.confidence,
      probabilities: interpreted.probabilities,
      provenance,
      evidenceNote: interpreted.status === "answered" ? evidenceNoteFor(interpreted.passages, chips.length) : null,
      quotes: interpreted.passages.map((passage) => passage.text),
      chips,
    };
  });
}

function chipsFor(passages: EvidencePassage[], items: TimelineItem[], provenance: string): EvidenceChip[] {
  const chips: EvidenceChip[] = [];
  for (const passage of passages) {
    for (const source of passage.sources) {
      const item = resolveEvidenceSource(source, items);
      if (!item) continue;
      chips.push({
        itemId: item.id,
        label: `#${item.number} ${item.title}`,
        text: passage.text,
        start: source.start,
        end: source.end,
        provenance,
        score: passage.score,
      });
    }
  }
  return chips;
}
