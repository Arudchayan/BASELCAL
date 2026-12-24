import { DS_RULES } from './degrees/dataSciencePack';
import { evaluatePack, type BucketEvaluation } from './degrees/ruleEngine';
import { eligibleModulesFor, SEMESTER_IDS, type Course, type CourseModule, type PlanState } from './types';

type Projection = { impact: string; alternatives: string };
const noAlternatives = 'No additional allocations previewed';

function outcome(bucket: BucketEvaluation): string {
  if (bucket.value < bucket.target) return `${bucket.target - bucket.value} CP short`;
  if (bucket.status === 'overshoot') return `${bucket.value - bucket.target} CP over exact target`;
  return bucket.kind === 'exact' ? 'exact target met' : 'minimum met';
}

/** Compare hypothetical additions against the same board, never against each other.
 * Admission and grand total depend on configurable personal requirements, so only
 * fixed taught/degree buckets are projected here. */
export function courseDegreeImpact(course: Course, plan: PlanState, canAdd: boolean): Projection {
  const board = SEMESTER_IDS.flatMap(sem => plan[sem]);
  if (board.some(item => item.id === course.id)) {
    return { impact: 'Already planned — no additional CP', alternatives: noAlternatives };
  }
  if (course.projectVariantGroup && board.some(item => item.projectVariantGroup === course.projectVariantGroup)) {
    return { impact: 'Project variant already planned — no additional CP', alternatives: noAlternatives };
  }
  if (!canAdd) return { impact: 'Cannot add to this plan — no additional CP', alternatives: noAlternatives };
  if (course.type === 'Admission' || course.module === 'Admission requirement') {
    return {
      impact: `+${course.cp} CP towards your configurable admission requirement; not part of the MSc total.`,
      alternatives: noAlternatives,
    };
  }
  const current = evaluatePack(board, DS_RULES, DS_RULES.admission.target);
  const project = (module: CourseModule) => {
    // A catalogue candidate's default allocation must not inherit an old
    // planned copy's allocation. Alternate module choices stay hypothetical.
    const after = evaluatePack([...board, { ...course, allocatedModule: module }], DS_RULES, DS_RULES.admission.target);
    return after.buckets.flatMap(bucket => {
      if (bucket.key === 'admission' || bucket.key === 'grandTotal' || bucket.value === current.stats[bucket.key]) return [];
      const rule = after.rules[bucket.key as keyof typeof DS_RULES];
      return [`${rule.module ?? bucket.label}: ${current.stats[bucket.key] ?? 0} → ${bucket.value} CP (target ${bucket.target}; ${outcome(bucket)})`];
    }).join('\n');
  };
  const primary = course.module as CourseModule;
  const alternate = [...new Set(eligibleModulesFor(course))].filter(module => module !== primary && module !== 'Admission requirement');
  const impact = project(primary);
  return {
    impact: `Default allocation: ${primary}\n${impact || 'No degree bucket changes'}`,
    alternatives: alternate.map(module => `Hypothetical only — ${module}\n${project(module) || 'No degree bucket changes'}`).join('\n\n') || noAlternatives,
  };
}
