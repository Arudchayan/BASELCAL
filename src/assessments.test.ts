import { describe, expect, it } from 'vitest';
import { ASSESSMENT_CERTAINTY, assessmentsFor, formatAssessmentDate } from './assessments';

describe('term-scoped assessment listings', () => {
  it('keeps a confirmed written exam after lectures end', () => {
    const listing = assessmentsFor('S-17164', 's2');
    expect(listing.sourceUrl).toBe('https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306389');
    expect(listing.entries).toContainEqual({
      label: 'Written exam', certainty: 'confirmed',
      slots: [{ date: '2027-06-17', time: '10:00–12:00' }],
    });
    expect(ASSESSMENT_CERTAINTY.confirmed).toBe('Confirmed date');
    expect(formatAssessmentDate('2027-06-17')).toBe('17 Jun 2027');
  });

  it('does not upgrade an expected date or present possible windows as appointments', () => {
    const ml = assessmentsFor('ML-17165', 's2');
    expect(ml.sourceUrl).toContain('306398');
    expect(ml.entries).toEqual([{
      label: 'Written exam', certainty: 'expected',
      slots: [{ date: '2027-06-15', time: '14:00–16:00', room: 'Biozentrum, M.E. Müller Saal U1.111' }],
    }]);
    expect(assessmentsFor('ML-17165', 's1').entries[0].certainty).toBe('unconfirmed');
    expect(ASSESSMENT_CERTAINTY.expected).toBe('Expected date');
    expect(assessmentsFor('S-17164', 's2').entries).toContainEqual({
      label: 'Project presentations', certainty: 'window',
      slots: [
        { date: '2027-06-24', time: '09:00–15:00' },
        { date: '2027-06-25', time: '09:00–15:00' },
      ],
    });
    expect(ASSESSMENT_CERTAINTY.window).toBe('Possible windows');
  });

  it('keeps stale and missing dates unconfirmed without inventing slots', () => {
    const privacy = assessmentsFor('S-67924', 's2');
    expect(privacy.sourceUrl).toContain('306387');
    expect(privacy.entries).toEqual([{
      label: 'Assessment dates', certainty: 'unconfirmed',
      note: 'The current listing still refers to last year’s assessments.',
    }]);
    expect(assessmentsFor('unknown-course', 's2').entries[0]).not.toHaveProperty('slots');
    expect(ASSESSMENT_CERTAINTY.unconfirmed).toBe('Unconfirmed');
  });

  it('shows the diffusion-models exam rules without turning the archived exam into a slot', () => {
    const listing = assessmentsFor('ML-77778', 's2');
    expect(listing.sourceUrl).toContain('306367');
    expect(listing.entries).toEqual([{ label: 'Written exam', certainty: 'unconfirmed', note: 'Spring 2027 date, time and room unconfirmed (VV cites 2026). Course registration also registers the exam; no separate retake.' }]);
    expect(listing.registrationUrl).toBeUndefined();
    expect(assessmentsFor('ML-77778', 's4').sourceUrl).toBeUndefined();
  });

  it('does not borrow this offering for another semester', () => {
    for (const semester of ['s1', 's3', 's4'] as const) {
      const other = assessmentsFor('S-17164', semester);
      expect(other.sourceUrl).toBeUndefined();
      expect(other.entries[0].certainty).toBe('unconfirmed');
    }
  });
});

it('retains officially published date-only records with no invented time', () => {
  const algorithms = assessmentsFor('AD-10906', 's2');
  expect(algorithms.entries).toEqual([{
    label: 'Written exam', certainty: 'confirmed',
    slots: [{ date: '2027-06-09', time: null, room: 'Biozentrum U1.101 and U1.131' }],
    note: 'Register for the exam separately in University of Basel Services.',
  }]);
  expect(algorithms.registrationUrl).toBe('https://philnat.unibas.ch/de/examen/');
  const dis = assessmentsFor('S-15729', 's2');
  expect(dis.entries[0]).toMatchObject({ certainty: 'window', slots: ['23','24','25'].map(day => ({ date: `2027-06-${day}`, time: null })) });
  expect(assessmentsFor('AD-10906', 's1').entries[0].certainty).toBe('unconfirmed');
});
