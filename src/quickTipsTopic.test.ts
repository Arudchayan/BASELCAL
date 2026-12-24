import { describe, expect, it } from 'vitest';
import { getPackRules } from './degrees/registry';
import { matchTipTopic, tipResponse, TIP_TOPICS, type TipTopic } from './quickTipsTopic';

const rules = getPackRules('data-science');

describe('Quick Tips deterministic topic selection', () => {
  it.each([
    ['ML', 'ml'], ['AI', 'ml'], ['machine learning', 'ml'], ['artificial intelligence', 'ml'],
    ['math', 'math'], ['mathematics', 'math'], ['theory', 'math'],
    ['admission', 'admission'], ['Auflagen', 'admission'], ['Zulassungsbescheid', 'admission'],
    ['elective', 'electives'], ['How many credits remain for electives?', 'electives'],
    ['Explain thesis', 'thesis'], ['masterarbeit', 'thesis'], ['total', 'total'], ['120 CP', 'total'], ['148 CP', 'total'], ['120 ECTS', 'total'], ['148 credits', 'total'],
    ['email', null], ['train', null], ['HTML', null], ['Raum 120', null], ['120 seats', null], ['148 participants', null], ['120', null], ['148', null], ['explain', null], ['easy', null], ['intro', null],
    ['ML and math', null], ['AI or thesis', null], ['elective total', null], ['', null],
  ] as [string, TipTopic | null][])('routes %s to %s', (message, expected) => {
    expect(matchTipTopic(message)).toBe(expected);
  });

  it('offers the same six explicit topics and asks when uncertain', () => {
    expect(TIP_TOPICS.map(([id]) => id)).toEqual(['ml', 'math', 'admission', 'electives', 'thesis', 'total']);
    for (const [id] of TIP_TOPICS) {
      expect(tipResponse(id, 0, 120, rules)).not.toMatch(/^Choose one topic/);
    }
    expect(tipResponse(null, 0, 120, rules)).toMatch(/^Choose one topic/);
  });

  it.each([0, 28])('labels %i admission CP and grand total as requirements, never actual credits', cp => {
    expect(tipResponse('admission', cp, 120 + cp, rules)).toContain(`configured target is ${cp} CP`);
    expect(tipResponse('total', cp, 120 + cp, rules)).toContain(`configured grand-total requirement (MSc + admission): ${120 + cp} CP`);
    expect(tipResponse('total', cp, 120 + cp, rules)).toContain('targets, not earned credits');
    expect(tipResponse('electives', cp, 120 + cp, rules)).toContain(`exactly ${rules.electives.target} CP`);
    expect(tipResponse('thesis', cp, 120 + cp, rules)).toContain(`exactly ${rules.thesis.target} CP`);
    expect(tipResponse('ml', cp, 120 + cp, rules)).toContain(`Minimum ${rules.ml.target} CP`);
    expect(tipResponse('math', cp, 120 + cp, rules)).toContain(`Minimum ${rules.math.target} CP`);
  });
});
