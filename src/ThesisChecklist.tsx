import type { CompletedCourses } from './planStorage';
import type { PlanState } from './types';
import { thesisChecks, thesisTimeline } from './thesisReadiness';

type Props = {
  plan: PlanState;
  completed: CompletedCourses;
  admission: number;
  target: number;
};

export default function ThesisChecklist({ plan, completed, admission, target }: Props) {
  const { thesis, prep, planned, before } = thesisTimeline(plan);
  const check = thesisChecks(Object.values(plan).flat(), completed);
  const later = planned - before;
  return (
    <section aria-label="Thesis readiness" style={{ marginBottom: 16, padding: '10px 12px', borderRadius: 8, background: 'var(--accent-glow)', color: 'var(--text-secondary)', fontSize: 13, lineHeight: 1.5 }}>
      <strong>Thesis gate:</strong> You’ve marked {check.markedTaught} taught-module CP completed out of {planned} planned.
      <ul style={{ margin: '6px 0', paddingLeft: '1.2em' }}>
        <li><strong>Start (76 CP)</strong> · {check.startShort ? `${check.startShort} CP short` : 'Credit threshold met'}.
          {' '}Prep {check.prep ? 'marked complete' : prep < 0 ? 'missing from plan' : 'not marked complete'}.
          {' '}Fulfil all Auflagen in your admission letter ({admission}/{target} CP marked).
          {admission < target && ` ${target - admission} admission CP outstanding.`}
          {admission > target && ' Check the admission target.'}</li>
        <li><strong>Presentation (84 CP)</strong> · {check.presentationShort ? `${check.presentationShort} CP short` : 'Credit threshold met'}.
          {planned < 84 && ` Add ${84 - planned} taught CP to the plan.`}</li>
      </ul>
      {thesis >= 0 && <p>
        {before} taught-module CP are planned before Semester {thesis + 1}.
        {later > 0 && ` The remaining ${later} taught-module CP are scheduled in Semester ${thesis + 1} or later.`}
        {before < 76 && ` To start on day one, plan ${76 - before} more taught CP before then.`}
        {prep > thesis && ' Move Prep before the thesis.'}
        {prep === thesis && ' Finish Prep before starting the thesis in the same semester.'}
      </p>}
      Get the Prep contract approved before beginning Prep. Confirm eligibility with the University.
      {' '}<a href="https://www.unibas.ch/dam/jcr:d8b53050-7f04-468f-93f5-d432b53617a0/MSG_Data%20Science_01.2026-12-04-08-41-16.pdf#page=2" target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>Study plan, pp. 2–3 (PDF, German)</a>
    </section>
  );
}
