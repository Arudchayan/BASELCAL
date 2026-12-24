import { COURSES } from './courses';
import type { getPackRules } from './degrees/registry';

export const TIP_TOPICS = [
  ['ml', 'ML'], ['math', 'Math'], ['admission', 'Admission (Auflagen)'],
  ['electives', 'Electives'], ['thesis', 'Thesis'], ['total', 'Total requirements'],
] as const;
export type TipTopic = typeof TIP_TOPICS[number][0];

const ALIASES: Record<TipTopic, RegExp> = {
  ml: /\b(?:ml|ai|machine\s+learning|artificial\s+intelligence)\b/i,
  math: /\b(?:maths?|mathematics|mathematical|mathematik|theory)\b/i,
  admission: /\b(?:admission|auflage[n]?|zulassung|zulassungsbescheid)\b/i,
  electives: /\b(?:electives?|wahlfach|wahlfächer)\b/i,
  thesis: /\b(?:thesis|theses|masterarbeit)\b/i,
  total: /\b(?:total|120|148)\b/i,
};

/** Match exactly one supported topic; generic words are not admission questions. */
export function matchTipTopic(question: string): TipTopic | null {
  const matches = TIP_TOPICS.filter(([topic]) => ALIASES[topic].test(question));
  return matches.length === 1 ? matches[0][0] : null;
}

export function isTipTopic(value: string): value is TipTopic {
  return TIP_TOPICS.some(([topic]) => topic === value);
}

export function tipResponse(topic: TipTopic | null, admissionTarget: number, grandTotal: number, rules: ReturnType<typeof getPackRules>): string {
  switch (topic) {
    case 'ml': {
      const picks = COURSES.filter(c => c.module.includes('Machine Learning')).slice(0, 3);
      return `ML foundation picks: ${picks.map(c => c.title).join(', ')}. Required minimum ${rules.ml.target} CP in ML; foundations sum minimum ${rules.foundationsSum.target} CP.`;
    }
    case 'math': {
      const picks = COURSES.filter(c => c.module.includes('Math')).slice(0, 3);
      return `Math picks: ${picks.map(c => c.title).join(', ')}. Required minimum ${rules.math.target} CP in Math.`;
    }
    case 'admission': return `Admission (Auflagen) is student-specific. The configured target is ${admissionTarget} CP (0 means none). Confirm against your Zulassungsbescheid.`;
    case 'electives': return `Electives must be exactly ${rules.electives.target} CP. Overshoot fails validation.`;
    case 'thesis': return `Thesis block is exactly ${rules.thesis.target} CP (Prep 6 + Thesis 30).`;
    case 'total': return `MSc total must be exactly ${rules.mscTotal.target} CP; configured grand-total requirement (MSc + admission): ${grandTotal} CP. These are targets, not earned credits.`;
    default: return 'Choose one topic: ML, Math, Admission (Auflagen), Electives, Thesis, or Total requirements.';
  }
}
