import { COURSES } from './courses';
import type { getPackRules } from './degrees/registry';

export const TIP_TOPICS = [
  ['ml', 'ML', /\b(?:ml|ai|machine\s+learning|artificial\s+intelligence)\b/i],
  ['math', 'Math', /\b(?:maths?|mathematics|mathematical|theory)\b/i],
  ['admission', 'Auflagen', /\b(?:admission|auflagen?|zulassung|zulassungsbescheid)\b/i],
  ['electives', 'Electives', /\belectives?\b/i],
  ['thesis', 'Thesis', /\b(?:thesis|theses|masterarbeit)\b/i],
  ['total', 'Total', /\b(?:total|(?:120|148)\s*(?:cp|ects|credits?))\b/i],
] as const;
export type TipTopic = typeof TIP_TOPICS[number][0];

/** Exactly one supported topic; generic words are not admission questions. */
export function matchTipTopic(question: string): TipTopic | null {
  const matches = TIP_TOPICS.filter(([, , pattern]) => pattern.test(question));
  return matches.length === 1 ? matches[0][0] : null;
}

const picks = (module: string) => COURSES.filter(c => c.module.includes(module)).slice(0, 3).map(c => c.title).join(', ');

export function tipResponse(topic: TipTopic | null, admissionTarget: number, grandTotal: number, rules: ReturnType<typeof getPackRules>): string {
  switch (topic) {
    case 'ml': return `ML foundation picks: ${picks('Machine Learning')}. Minimum ${rules.ml.target} CP in ML; foundations minimum ${rules.foundationsSum.target} CP.`;
    case 'math': return `Math picks: ${picks('Math')}. Minimum ${rules.math.target} CP in Math.`;
    case 'admission': return `Admission (Auflagen) is student-specific; configured target is ${admissionTarget} CP (0 = none). Check Zulassungsbescheid.`;
    case 'electives': return `Electives must be exactly ${rules.electives.target} CP. Overshoot fails validation.`;
    case 'thesis': return `Thesis block is exactly ${rules.thesis.target} CP (Prep 6 + Thesis 30).`;
    case 'total': return `Required MSc total: exactly ${rules.mscTotal.target} CP; configured grand-total requirement (MSc + admission): ${grandTotal} CP. These are targets, not earned credits.`;
    default: return 'Choose one topic using the buttons below.';
  }
}
