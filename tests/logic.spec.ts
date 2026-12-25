import { test, expect } from '@playwright/test';
import { clearPlanStorage, loadExampleOutline } from './helpers';

test.describe('Degree accuracy & storage', () => {
  test('migrates v6 Data Science storage into programme-scoped v7 keys', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        'basel-ds-plan-v6',
        JSON.stringify({ s1: ['ML-45401'], s2: [], s3: [], s4: [] }),
      );
      localStorage.setItem('basel-ds-notes', JSON.stringify({ 'ML-45401': 'Keep' }));
      localStorage.setItem('basel-ds-shortlist', JSON.stringify(['E-58920']));
    });
    await page.goto('/');

    const storage = await page.evaluate(() => ({
      plan: localStorage.getItem('basel-plan-v7:data-science'),
      notes: localStorage.getItem('basel-notes-v7:data-science'),
      shortlist: localStorage.getItem('basel-shortlist-v7:data-science'),
      activeProgramme: localStorage.getItem('basel-active-programme-v1'),
      legacyPlan: localStorage.getItem('basel-ds-plan-v6'),
      legacyNotes: localStorage.getItem('basel-ds-notes'),
      legacyShortlist: localStorage.getItem('basel-ds-shortlist'),
    }));

    expect(storage.plan).toContain('ML-45401');
    expect(storage.notes).toContain('Keep');
    expect(storage.shortlist).toContain('E-58920');
    expect(storage.activeProgramme).toBe('data-science');
    expect(storage.legacyPlan).toBeNull();
    expect(storage.legacyNotes).toBeNull();
    expect(storage.legacyShortlist).toBeNull();
  });

  test('exposes programme-scoped storage helpers without cross-programme leakage', async ({ page }) => {
    await page.goto('/');
    const result = await page.evaluate(async () => {
      const storage = await import('/src/planStorage.ts');
      const empty = { s1: [], s2: [], s3: [], s4: [] };
      storage.savePlanForProgramme('computer-science', empty);
      storage.saveActiveProgrammeId('mathematics');
      return {
        dsKey: storage.planStorageKey('data-science'),
        csKey: storage.planStorageKey('computer-science'),
        csPlan: localStorage.getItem('basel-plan-v7:computer-science'),
        activeProgramme: storage.loadActiveProgrammeId(),
      };
    });

    expect(result.dsKey).toBe('basel-plan-v7:data-science');
    expect(result.csKey).toBe('basel-plan-v7:computer-science');
    expect(result.csPlan).toBe(JSON.stringify({ s1: [], s2: [], s3: [], s4: [] }));
    expect(result.activeProgramme).toBe('mathematics');
  });

  test('wishlist can exceed the current grand-total target but shows overshoot labeling', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Course Discovery/i }).click();
    await expect(page.getByText(/Need exactly\s+120 CP/i)).toBeVisible();

    const starButtons = page.locator('button[aria-label*="wishlist" i]');
    const count = await starButtons.count();
    for (let i = 0; i < Math.min(40, count); i++) {
      await starButtons.nth(i).click({ force: true });
    }

    const header = page.locator('p', { hasText: /Currently wishlisted:/i });
    await expect(header).toBeVisible();
    const text = await header.textContent();
    const cpMatch = text?.match(/Currently wishlisted:\s*(\d+)\s*CP/i);
    expect(cpMatch).toBeTruthy();
    const totalCp = parseInt(cpMatch![1], 10);
    if (totalCp > 120) {
      await expect(page.getByText(/overshoot/i).first()).toBeVisible();
    }
  });

  test('loadJson shape guards fall back; rehydrate does not invent plan state', async ({ page }) => {
    await page.goto('/');
    const result = await page.evaluate(async () => {
      const { loadJson, isNotesRecord, isStringArray, rehydratePlanDetailed } = await import('/src/planStorage.ts');
      localStorage.setItem('trust-notes', JSON.stringify(['not', 'a', 'record']));
      localStorage.setItem('trust-list', JSON.stringify({ oops: true }));
      localStorage.setItem('trust-ok-notes', JSON.stringify({ 'ML-45401': 'keep' }));
      const notes = loadJson('trust-notes', { fallback: true }, isNotesRecord);
      const list = loadJson('trust-list', ['fallback'], isStringArray);
      const okNotes = loadJson('trust-ok-notes', {}, isNotesRecord);
      const garbage = rehydratePlanDetailed({
        s1: [123, null, { nope: true }, 'NOT-A-COURSE', 'ML-45401'],
        s2: 'oops',
        extra: ['ML-45401'],
      });
      return {
        notes,
        list,
        okNotes,
        s1: garbage.plan.s1.map((course) => course.id),
        s2: garbage.plan.s2.map((course) => course.id),
        dropped: garbage.droppedIds,
      };
    });

    expect(result.notes).toEqual({ fallback: true });
    expect(result.list).toEqual(['fallback']);
    expect(result.okNotes).toEqual({ 'ML-45401': 'keep' });
    expect(result.s1).toEqual(['ML-45401']);
    expect(result.s2).toEqual([]);
    expect(result.dropped).toContain('NOT-A-COURSE');
  });

  test('corrupt plan JSON falls back to empty and does not invent courses', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('basel-plan-v7:data-science', '{not-json');
    });
    await page.goto('/');
    const sem1 = page.locator('.semester-grid .glass-panel').filter({ hasText: /Sem 1/ }).first();
    await expect(sem1.getByText(/Drop courses here/i)).toBeVisible();
    await expect(sem1.getByText(/Bioinformatics Algorithms/i)).toHaveCount(0);
    const stored = await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'));
    expect(stored).toBe(JSON.stringify({ s1: [], s2: [], s3: [], s4: [] }));
  });

  test('fresh storage starts with an empty board', async ({ page }) => {
    await page.goto('/');
    await clearPlanStorage(page);
    await page.reload();

    const sem1 = page.locator('.semester-grid .glass-panel').filter({ hasText: /Sem 1/ }).first();
    await expect(sem1.getByText(/Drop courses here/i)).toBeVisible();
    await expect(sem1.getByText(/Bioinformatics Algorithms/i)).toHaveCount(0);
    await expect(page.getByLabel('Admission conditions in CP')).toHaveValue('0');
  });

  test('example outline meets official 120 MSc with no admission package', async ({ page }) => {
    await page.goto('/');
    await loadExampleOutline(page);

    await expect(page.getByText(/MSc ECTS:/i)).toContainText('120 / 120');
    await expect(page.getByText(/All degree buckets satisfied \(120 CP\)/i)).toBeVisible();
    await expect(page.getByLabel('Admission conditions in CP')).toHaveValue('0');
    const sem1 = page.locator('.semester-grid .glass-panel').filter({ hasText: /Sem 1/ }).first();
    await expect(sem1.getByText('Foundations of Distributed Systems')).toBeVisible();
    await expect(sem1.getByText('Analysis I', { exact: true })).toHaveCount(0);
  });

  test('example outline matches sample courses, allocations, and thesis gate', async ({ page }) => {
    await page.goto('/');
    await loadExampleOutline(page);

    const sem1 = page.locator('.semester-grid .glass-panel').filter({ hasText: /Sem 1/ }).first();
    await expect(sem1.getByText(/Foundations of Distributed Systems/i)).toBeVisible();
    await expect(sem1.getByText(/Analysis I/i)).toHaveCount(0);
    const sem2 = page.locator('.semester-grid .glass-panel').filter({ hasText: /Sem 2/ }).first();
    await expect(sem2.getByText(/Machine Learning Project \(12 CP\)/i)).toBeVisible();
    await expect(sem2.getByText(/High Performance Computing|Distributed Information Systems/i)).toHaveCount(0);
    await expect(sem2.getByText('Machine Learning', { exact: true })).toBeVisible();
    await expect(sem2.getByText(/Foundations of Artificial Intelligence/i)).toHaveCount(0);
    await expect(sem2.getByText(/Data Science Project \(12 CP\)/i)).toHaveCount(0);
    await expect(sem2.getByText(/Computer Networks/i)).toBeVisible();
    await expect(sem2.getByText(/Applied Statistics Using R/i)).toHaveCount(0);
    await expect(sem2.getByText(/Machine Intelligence/i)).toHaveCount(0);
    await expect(sem2.getByText(/Principles of Medical Imaging/i)).toHaveCount(0);
    await expect(sem2.getByText(/Causal Inference/i)).toHaveCount(0);
    const sem3 = page.locator('.semester-grid .glass-panel').filter({ hasText: /Sem 3/ }).first();
    await expect(sem3.getByText(/Mathematics of Data Science/i)).toBeVisible();
    await expect(sem3.getByText(/Numerical Methods for Partial Differential Equations/i)).toBeVisible();
    await expect(sem3.getByText(/Modern Reinforcement Learning|From Agents to LLMs/i)).toHaveCount(0);
    await expect(sem3.getByText(/Randomized Algorithms/i)).toHaveCount(0);
    await expect(sem3.getByText(/Inverse Problems/i)).toHaveCount(0);
    await expect(sem3.getByText(/Machine Learning Project \(6 CP\)/i)).toHaveCount(0);
    const sem4 = page.locator('.semester-grid .glass-panel').filter({ hasText: /Sem 4/ }).first();
    await expect(sem4.getByText(/Master’s thesis/i)).toBeVisible();
    await expect(page.getByText(/80 taught-module CP are planned before Semester 4/i)).toBeVisible();
    await expect(page.getByText(/remaining 4 taught-module CP/i)).toBeVisible();
    await expect(page.getByText(/marked 0 taught-module CP completed/i)).toBeVisible();
    await expect(page.getByText('All degree buckets satisfied (120 CP).')).toBeVisible();
    await page.evaluate(() => {
      const plan = JSON.parse(localStorage.getItem('basel-plan-v7:data-science')!);
      const taught = [...plan.s1, ...plan.s2, ...plan.s3]
        .map((item: string | { id: string }) => typeof item === 'string' ? item : item.id)
        .filter((id: string) => id !== 'T-PREP' && id !== 'E-20901');
      localStorage.setItem('basel-completed-v1:data-science', JSON.stringify(Object.fromEntries(taught.map((id: string) => [id, true]))));
    });
    await page.reload();
    await expect(page.getByText(/marked 76 taught-module CP completed/i)).toBeVisible();
    await expect(page.getByText('All degree buckets satisfied (120 CP).')).toBeVisible();
  });

  test('spring-only course in Fall shows offering mismatch', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem(
        'basel-ds-plan-v6',
        JSON.stringify({
          s1: [],
          s2: [],
          s3: ['E-58920'],
          s4: [],
        }),
      );
    });
    await page.reload();
    await expect(page.getByText(/Usually only offered in Spring/i).first()).toBeVisible();
  });

  test('unknown course IDs are dropped on rehydrate', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem(
        'basel-ds-plan-v6',
        JSON.stringify({
          s1: ['NOT-A-REAL-COURSE', 'AD-10489-1'],
          s2: [],
          s3: [],
          s4: [],
        }),
      );
    });
    await page.reload();
    const sem1 = page.locator('.semester-grid .glass-panel').filter({ hasText: /Sem 1/ }).first();
    await expect(sem1.getByText(/Analysis I/i)).toBeVisible();
    await expect(sem1.getByText(/NOT-A-REAL-COURSE/i)).toHaveCount(0);
  });

  test('header shows unofficial planner disclaimer', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText(/not an official University of Basel tool/i)).toBeVisible();
  });

  test('ML-45401 confirmed cross-listing is no longer shown as a dispute', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem(
        'basel-ds-plan-v6',
        JSON.stringify({ s1: ['ML-45401'], s2: [], s3: [], s4: [] }),
      );
    });
    await page.reload();
    await expect(page.getByText(/Disputed module membership/i)).toHaveCount(0);
    await expect(page.locator('.semester-grid').getByText(/Bioinformatics Algorithms/i).first()).toBeVisible();
  });

  test('cross-listed allocation survives v6 persistence', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem(
        'basel-ds-plan-v6',
        JSON.stringify({
          s1: [{ id: 'ML-45401', allocatedModule: 'Electives in Data Science' }],
          s2: [], s3: [], s4: [],
        }),
      );
    });
    await page.reload();

    const allocation = page.getByRole('combobox', { name: /Credit allocation for Bioinformatics Algorithms/i });
    await expect(allocation).toHaveValue('Electives in Data Science');
    await allocation.selectOption('Machine Learning Foundations');
    // Reload only after the changed allocation has reached programme storage.
    await expect.poll(() => page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('basel-plan-v7:data-science') ?? '{}');
      return saved.s1?.find((entry: { id: string }) => entry.id === 'ML-45401')?.allocatedModule;
    })).toBe('Machine Learning Foundations');
    await page.reload();
    await expect(page.getByRole('combobox', { name: /Credit allocation for Bioinformatics Algorithms/i }))
      .toHaveValue('Machine Learning Foundations');
  });

  test('legacy v5 ID plans migrate safely to programme-scoped v7', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.removeItem('basel-ds-plan-v6');
      localStorage.setItem('basel-ds-plan-v5', JSON.stringify({ s1: ['ML-45401'], s2: [], s3: [], s4: [] }));
    });
    await page.reload();
    await expect(page.locator('.semester-grid').getByText(/Bioinformatics Algorithms/i).first()).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('basel-plan-v7:data-science'))).toContain('ML-45401');
    expect(await page.evaluate(() => localStorage.getItem('basel-ds-plan-v5'))).toBeNull();
  });

  test('saved v6 plans are not rewritten by a public example outline', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem('basel-ds-plan-v6', JSON.stringify({
        s1: ['AD-10489-1', 'AD-11037', 'AD-20980', 'AD-62060', 'M-19300', 'ML-45401', 'E-55662', 'E-64323', 'S-15731'],
        s2: ['AD-10489-2', 'AD-11039', 'ML-17165', 'ML-78174', 'E-58920', { id: 'ML-60876', allocatedModule: 'Machine Learning Foundations' }, 'E-53822', 'E-PROJ6', 'ML-PROJ6'],
        s3: ['M-66096', 'M-77777', 'S-45402', 'S-PROJ6', { id: 'ML-67343', allocatedModule: 'Machine Learning Foundations' }, 'T-PREP'],
        s4: ['T-THESIS', 'AD-10906', 'AD-62061'],
      }));
    });
    await page.reload();
    const sem2 = page.locator('.semester-grid .glass-panel').filter({ hasText: /Sem 2/ }).first();
    await expect(sem2.getByText(/Causal Inference/i)).toBeVisible();
    await expect(sem2.getByText(/Foundations of Artificial Intelligence/i)).toHaveCount(0);
    const sem3 = page.locator('.semester-grid .glass-panel').filter({ hasText: /Sem 3/ }).first();
    await expect(sem3.getByText(/Inverse Problems/i).first()).toBeVisible();
    const sem4 = page.locator('.semester-grid .glass-panel').filter({ hasText: /Sem 4/ }).first();
    await expect(sem4.getByText(/Algorithms and Data Structures/i).first()).toBeVisible();
  });

  test('custom v6 plans are never overwritten by default migration', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => localStorage.setItem('basel-ds-plan-v6', JSON.stringify({
      s1: ['ML-45401'], s2: [], s3: [], s4: ['E-58920'],
    })));
    await page.reload();
    const sem1 = page.locator('.semester-grid .glass-panel').filter({ hasText: /Sem 1/ }).first();
    const sem2 = page.locator('.semester-grid .glass-panel').filter({ hasText: /Sem 2/ }).first();
    const sem4 = page.locator('.semester-grid .glass-panel').filter({ hasText: /Sem 4/ }).first();
    await expect(sem1.getByText(/Bioinformatics Algorithms/i)).toBeVisible();
    await expect(sem4.getByText(/Causal Inference/i)).toBeVisible();
    await expect(sem2.getByText(/Foundations of Artificial Intelligence/i)).toHaveCount(0);
  });

  test('allocation-only customizations are not mistaken for a prior default', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => localStorage.setItem('basel-ds-plan-v6', JSON.stringify({
      s1: ['AD-10489-1', 'AD-11037', 'AD-20980', 'AD-62060', 'M-19300', 'ML-45401', 'E-55662', 'E-64323', 'S-15731'],
      s2: ['AD-10489-2', 'AD-11039', 'ML-17165', 'ML-78174', 'E-58920', { id: 'ML-60876', allocatedModule: 'Machine Learning Foundations' }, 'E-53822', 'E-PROJ6', 'ML-PROJ6'],
      s3: ['M-66096', 'M-77777', 'S-45402', 'S-PROJ6', { id: 'ML-67343', allocatedModule: 'Electives in Data Science' }, 'T-PREP'],
      s4: ['T-THESIS', 'AD-10906', 'AD-62061'],
    })));
    await page.reload();
    const sem2 = page.locator('.semester-grid .glass-panel').filter({ hasText: /Sem 2/ }).first();
    await expect(page.locator('.semester-grid').getByText(/Inverse Problems: Computational Aspects and Machine Learning/i).first()).toBeVisible();
    await expect(page.getByRole('combobox', { name: /Credit allocation for Inverse Problems/i }))
      .toHaveValue('Electives in Data Science');
    await expect(sem2.getByText(/Foundations of Artificial Intelligence/i)).toHaveCount(0);
  });

  test('degree registry lists DS enabled and stubs disabled', async ({ page }) => {
    await page.goto('/');
    const result = await page.evaluate(async () => {
      const mod = await import('/src/degrees/registry.ts');
      const list = mod.listProgrammes();
      return {
        ids: list.map((p: { id: string }) => p.id),
        ds: list.find((p: { id: string }) => p.id === 'data-science')?.enabled,
        cs: list.find((p: { id: string }) => p.id === 'computer-science')?.enabled,
        math: list.find((p: { id: string }) => p.id === 'mathematics')?.enabled,
        defaultId: mod.DEFAULT_PROGRAMME_ID,
      };
    });
    expect(result.ids).toEqual(['data-science', 'computer-science', 'mathematics']);
    expect(result.ds).toBe(true);
    expect(result.cs).toBe(false);
    expect(result.math).toBe(false);
    expect(result.defaultId).toBe('data-science');
  });

  test('Auflagen clamp refuses >30 as valid; default 0; grand total is 120+Auflagen', async ({ page }) => {
    await page.goto('/');
    await clearPlanStorage(page);
    await page.reload();

    const math = await page.evaluate(async () => {
      const cfg = await import('/src/studentConfig.ts');
      const engine = await import('/src/degrees/ruleEngine.ts');
      const { DS_RULES } = await import('/src/degrees/dataSciencePack.ts');
      const { COURSES } = await import('/src/courses.ts');
      const { importPlanPayload } = await import('/src/planStorage.ts');
      const admissionCourse = COURSES.find((c) => c.type === 'Admission');
      const rules80 = engine.withAdmissionTarget(DS_RULES, 80);
      const rules31 = engine.withAdmissionTarget(DS_RULES, 31);
      const rules30 = engine.withAdmissionTarget(DS_RULES, 30);
      const rules0 = engine.withAdmissionTarget(DS_RULES, 0);
      const evAdmissionOnly = admissionCourse
        ? engine.evaluatePack([admissionCourse], DS_RULES, 8)
        : null;
      const imported = importPlanPayload({
        version: 3,
        plan: { s1: [], s2: [], s3: [], s4: [] },
        admissionTarget: 80,
      });
      return {
        max: cfg.ADMISSION_TARGET_MAX,
        default: cfg.ADMISSION_TARGET_DEFAULT,
        clamp: {
          nan: cfg.clampAdmission(Number.NaN),
          neg: cfg.clampAdmission(-4),
          zero: cfg.clampAdmission(0),
          twelve: cfg.clampAdmission(12),
          thirty: cfg.clampAdmission(30),
          thirtyOne: cfg.clampAdmission(31),
          eighty: cfg.clampAdmission(80),
        },
        targets: {
          eighty: rules80.admission.target,
          thirtyOne: rules31.admission.target,
          thirty: rules30.admission.target,
          zero: rules0.admission.target,
          grandEighty: rules80.grandTotal.target,
          grandThirty: rules30.grandTotal.target,
          grandZero: rules0.grandTotal.target,
        },
        importedAdmission: imported?.admissionTarget,
        admissionOnly: evAdmissionOnly
          ? {
              admission: evAdmissionOnly.stats.admission,
              math: evAdmissionOnly.stats.math,
              ml: evAdmissionOnly.stats.ml,
              systems: evAdmissionOnly.stats.systems,
              electives: evAdmissionOnly.stats.electives,
              thesis: evAdmissionOnly.stats.thesis,
              mscTotal: evAdmissionOnly.stats.mscTotal,
              grandTarget: evAdmissionOnly.rules.grandTotal.target,
            }
          : null,
      };
    });

    expect(math.max).toBe(30);
    expect(math.default).toBe(0);
    expect(math.clamp).toEqual({
      nan: 0,
      neg: 0,
      zero: 0,
      twelve: 12,
      thirty: 30,
      thirtyOne: 30,
      eighty: 30,
    });
    expect(math.targets.eighty).toBe(30);
    expect(math.targets.thirtyOne).toBe(30);
    expect(math.targets.thirty).toBe(30);
    expect(math.targets.zero).toBe(0);
    expect(math.targets.grandEighty).toBe(150);
    expect(math.targets.grandThirty).toBe(150);
    expect(math.targets.grandZero).toBe(120);
    expect(math.importedAdmission).toBe(30);
    expect(math.admissionOnly).not.toBeNull();
    expect(math.admissionOnly!.math).toBe(0);
    expect(math.admissionOnly!.ml).toBe(0);
    expect(math.admissionOnly!.systems).toBe(0);
    expect(math.admissionOnly!.electives).toBe(0);
    expect(math.admissionOnly!.thesis).toBe(0);
    expect(math.admissionOnly!.mscTotal).toBe(0);
    expect(math.admissionOnly!.grandTarget).toBe(128);
    expect(math.admissionOnly!.admission).toBeGreaterThan(0);

    const input = page.getByLabel('Admission conditions in CP');
    await expect(input).toHaveValue('0');
    await expect(input).toHaveAttribute('max', '30');

    await page.evaluate(() => localStorage.setItem('basel-ds-admission-target', '80'));
    await page.reload();
    await expect(page.getByLabel('Admission conditions in CP')).toHaveValue('30');
    expect(await page.evaluate(() => localStorage.getItem('basel-ds-admission-target'))).toBe('30');

    await loadExampleOutline(page);
    await expect(page.getByLabel('Admission conditions in CP')).toHaveValue('0');
    await expect(page.getByText(/MSc ECTS:/i)).toContainText('120 / 120');
    await expect(page.getByText(/All degree buckets satisfied \(120 CP\)/i)).toBeVisible();

    const auflagen = page.getByLabel('Admission conditions in CP');
    await auflagen.fill('12');
    await expect(auflagen).toHaveValue('12');
    await expect(page.getByText(/currently 12 CP/i)).toBeVisible();
    await expect(page.getByText(/grand 120\/132/i)).toBeVisible();

    await auflagen.fill('31');
    await expect(auflagen).toHaveValue('30');
    expect(await page.evaluate(() => localStorage.getItem('basel-ds-admission-target'))).toBe('30');
    await expect(page.getByText(/currently 30 CP/i)).toBeVisible();
    await expect(page.getByText(/grand 120\/150/i)).toBeVisible();
    await expect(page.getByText(/All degree buckets satisfied \(150 CP\)/i)).toHaveCount(0);
  });

  test('rule engine matches DS facade on empty admission example shape', async ({ page }) => {
    await page.goto('/');
    const result = await page.evaluate(async () => {
      const { evaluatePlan } = await import('/src/degreeRules.ts');
      const { evaluatePack } = await import('/src/degrees/ruleEngine.ts');
      const { DS_RULES } = await import('/src/degrees/dataSciencePack.ts');
      const { COURSES } = await import('/src/courses.ts');
      const example = await import('/src/examplePlan.json');
      const ids = Object.values(example.plan).flat() as string[];
      const courses = ids.map((id) => COURSES.find((c) => c.id === id)).filter(Boolean);
      const facade = evaluatePlan(courses as never[], 0);
      const engine = evaluatePack(courses as never[], DS_RULES, 0);
      return {
        facadeComplete: facade.isComplete,
        engineComplete: engine.isComplete,
        facadeMsc: facade.stats.mscTotal,
        engineMsc: engine.stats.mscTotal,
        sameIssues: JSON.stringify(facade.issues) === JSON.stringify(engine.issues),
      };
    });
    expect(result.facadeComplete).toBe(true);
    expect(result.engineComplete).toBe(true);
    expect(result.facadeMsc).toBe(120);
    expect(result.engineMsc).toBe(120);
    expect(result.sameIssues).toBe(true);
  });

  test('project CP variants cannot be double-counted on rehydrate', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem(
        'basel-ds-plan-v6',
        JSON.stringify({ s1: [], s2: ['ML-PROJ6', 'ML-PROJ12'], s3: [], s4: [] }),
      );
    });
    await page.reload();
    const sem2 = page.locator('.semester-grid .glass-panel').filter({ hasText: /Sem 2/ }).first();
    await expect(sem2.getByText('Machine Learning Project (6 CP)')).toBeVisible();
    await expect(sem2.getByText('Machine Learning Project (12 CP)')).toHaveCount(0);
  });

  test('parses UniCal URLs and maps event ids to Sem 1 catalog courses', async ({ page }) => {
    await page.goto('/');
    const result = await page.evaluate(async () => {
      const {
        parseUnicalUrl,
        mapEventIdsToCourses,
        normalizeEventId,
        sessionActiveInWeek,
        mondayOfWeek,
      } = await import('/src/unical.ts');
      const url =
        'https://unical.unibas.ch/calendar?e=00302796%2C00302775%2C00301992%2C00302622%2C00301984%2C00301990%2C00302761%2C00302113%2C00303302';
      const parsed = parseUnicalUrl(url);
      if (!parsed.ok) return { ok: false as const, error: parsed.error };
      const mapped = mapEventIdsToCourses(parsed.eventIds);
      const weekEarly = mondayOfWeek(new Date(2026, 8, 14)); // Mon 14 Sep
      const weekLater = mondayOfWeek(new Date(2026, 8, 21)); // Mon 21 Sep
      const app = mapped.matched.find((c) => c.id === 'E-64323');
      const appSession = app?.schedule?.[0];
      return {
        ok: true as const,
        count: mapped.matched.length,
        ids: mapped.matched.map((c) => c.id).sort(),
        normalized: normalizeEventId('00302796'),
        unknown: mapped.unknownIds,
        appHiddenEarly: appSession ? !sessionActiveInWeek(appSession, weekEarly) : null,
        appVisibleLater: appSession ? sessionActiveInWeek(appSession, weekLater) : null,
      };
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.count).toBe(9);
    expect(result.normalized).toBe('302796');
    expect(result.unknown).toEqual([]);
    expect(result.ids).toContain('E-64323');
    expect(result.appHiddenEarly).toBe(true);
    expect(result.appVisibleLater).toBe(true);
  });

  test('ICS export uses per-session until dates when present', async ({ page }) => {
    await page.goto('/');
    const ics = await page.evaluate(async () => {
      const { buildIcs } = await import('/src/ics.ts');
      const { COURSES } = await import('/src/courses.ts');
      const course = COURSES.find((c) => c.id === 'E-64323')!;
      const plan = { s1: [course], s2: [], s3: [], s4: [] };
      return buildIcs(plan as never, 'disclaimer', ['s1']);
    });
    expect(ics).toContain('64323');
    // First meeting Mon 21.09.2026, not semester start Mon 14.09.2026
    expect(ics).toContain('DTSTART;TZID=Europe/Zurich:20260921T141500');
    // UNTIL is UTC (RFC 5545 with TZID DTSTART); 14.12.2026 23:59 Zurich = CET → 22:59Z
    expect(ics).toMatch(/UNTIL=20261214T225900Z/);
  });

  test('ICS export can filter to a single course id', async ({ page }) => {
    await page.goto('/');
    const ics = await page.evaluate(async () => {
      const { buildIcs } = await import('/src/ics.ts');
      const { COURSES } = await import('/src/courses.ts');
      const a = COURSES.find((c) => c.id === 'E-64323')!;
      const b = COURSES.find((c) => c.id === 'ML-45401')!;
      const plan = { s1: [a, b], s2: [], s3: [], s4: [] };
      return buildIcs(plan as never, 'disclaimer', { sems: ['s1'], courseIds: ['ML-45401'] });
    });
    expect(ics).toContain('Bioinformatics Algorithms');
    expect(ics).not.toContain('64323');
  });

  test('ICS TRUST: Zurich wall clock, VTIMEZONE, stable UIDs, VALARM does not move DTSTART', async ({ page }) => {
    await page.goto('/');
    const result = await page.evaluate(async () => {
      const { buildIcs } = await import('/src/ics.ts');
      const { COURSES } = await import('/src/courses.ts');
      const lti = COURSES.find((c) => c.id === 'E-69469')!;
      const thesis = COURSES.find((c) => c.id === 'T-THESIS')!;
      const hpc = COURSES.find((c) => c.id === 'S-17164')!;
      const plan = { s1: [lti, thesis], s2: [hpc], s3: [], s4: [] };
      const thesisOnly = { s1: [thesis], s2: [], s3: [], s4: [] };
      const fullA = buildIcs(plan as never, 'disclaimer');
      const fullB = buildIcs(plan as never, 'disclaimer');
      const s1 = buildIcs(plan as never, 'disclaimer', ['s1']);
      const skipped = buildIcs(thesisOnly as never, 'disclaimer');
      const uids = (ics: string) => [...ics.matchAll(/^UID:(.+)$/gm)].map((m) => m[1]);
      const vevents = (ics: string) =>
        ics
          .split('BEGIN:VEVENT')
          .slice(1)
          .map((block) => block.split('END:VEVENT')[0]);
      return {
        fullA,
        fullB,
        s1,
        skipped,
        uidsA: uids(fullA),
        uidsB: uids(fullB),
        events: vevents(fullA),
      };
    });

    expect(result.fullA).toContain('BEGIN:VTIMEZONE');
    expect(result.fullA).toContain('TZID:Europe/Zurich');
    expect(result.fullA).toContain('TZNAME:CET');
    expect(result.fullA).toContain('TZNAME:CEST');
    expect(result.fullA).toContain('TZOFFSETTO:+0100');
    expect(result.fullA).toContain('TZOFFSETTO:+0200');
    expect(result.fullA).not.toMatch(/TZOFFSETTO:[+-](?!0100|0200)\d{4}/);

    // VV 08:15 Tuesday stays 08:15 Basel wall clock — TZID, no trailing Z.
    expect(result.fullA).toContain('DTSTART;TZID=Europe/Zurich:20260915T081500');
    expect(result.fullA).toContain('DTEND;TZID=Europe/Zurich:20260915T100000');
    expect(result.fullA).not.toMatch(/DTSTART;TZID=Europe\/Zurich:\d{8}T\d{6}Z/);
    expect(result.fullA).not.toMatch(/DTEND;TZID=Europe\/Zurich:\d{8}T\d{6}Z/);
    const afterTimezone = result.fullA.split('END:VTIMEZONE').pop() ?? '';
    expect(afterTimezone).not.toMatch(/^DTSTART:/m);
    expect(afterTimezone).not.toMatch(/^DTEND:/m);

    expect(result.fullA).toMatch(/DTSTAMP:\d{8}T\d{6}Z/);
    expect(result.uidsA.length).toBeGreaterThan(0);
    expect(result.uidsA).toEqual(result.uidsB);
    expect(result.uidsA.join('\n')).not.toMatch(/UTC|GMT|TZID|Europe\/Zurich/i);

    for (const event of result.events) {
      expect(event).toMatch(/DTSTART;TZID=Europe\/Zurich:\d{8}T\d{6}\r?\n/);
      expect(event).toContain('BEGIN:VALARM');
      expect(event).toContain('TRIGGER:-PT10M');
      const alarm = event.slice(event.indexOf('BEGIN:VALARM'), event.indexOf('END:VALARM'));
      expect(alarm).not.toContain('DTSTART');
      expect(alarm).not.toContain('DTEND');
    }

    expect(result.s1).toContain('DTSTART;TZID=Europe/Zurich:20260915T081500');
    expect(result.s1).toContain('DTEND;TZID=Europe/Zurich:20260915T100000');
    expect(result.s1).not.toContain('DTSTART;TZID=Europe/Zurich:20270225T091500');
    expect(result.fullA).toContain('DTSTART;TZID=Europe/Zurich:20270225T091500');
    expect(result.fullA).toContain('DTSTART;TZID=Europe/Zurich:20270225T121500');
    expect(result.s1).not.toContain('DTSTART;TZID=Europe/Zurich:20270225T121500');

    expect(result.skipped).toContain('BEGIN:VCALENDAR');
    expect(result.skipped).not.toContain('BEGIN:VEVENT');
  });
});


test('finds only clashes sharing an actual meeting date', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { collectDaySessions, findConflicts, formatConflictWindow } = await import('/src/conflicts.ts');
    const a = (from?: string, until?: string, start = '14:00') => ({ day: 'Wednesday', room: 'Synthetic', time: `${start}–16:00`, from, until });
    const b = (from?: string, until?: string) => ({ day: 'Wednesday', room: 'Synthetic', time: '15:00–17:00', from, until });
    const meet = (left: ReturnType<typeof a>, right: ReturnType<typeof b>) => [
      { id: 'synthetic-a', title: 'A', schedule: [left] },
      { id: 'synthetic-b', title: 'B', schedule: [right] },
    ] as Parameters<typeof findConflicts>[0];
    const week = new Date(2027, 2, 1);
    const touch = meet(a('2027-02-22', '2027-03-03'), b('2027-03-03', '2027-03-31'));
    const later = meet(a('2027-03-04', '2027-03-05'), b('2027-03-04', '2027-03-05'));
    // June 9 is after lectures, but still in the academic semester (ends July 31).
    const afterLectures = meet(a('2027-06-09', '2027-06-09'), b('2027-06-09', '2027-06-09'));
    const outOfTerm = meet(a('2027-08-04', '2027-08-04'), b('2027-08-04', '2027-08-04'));
    return {
      afterLecturesGrid: collectDaySessions(afterLectures, 'Wednesday', new Date(2027, 5, 7), 's2').length,
      outsideSemester: collectDaySessions(outOfTerm, 'Wednesday', new Date(2027, 7, 2), 's2').length,
      disjoint: findConflicts(meet(a('2027-02-22', '2027-03-02'), b('2027-03-04', '2027-03-31')), 's2').length,
      later: findConflicts(later, 's2').length,
      laterGrid: collectDaySessions(later, 'Wednesday', week, 's2').length,
      touch: findConflicts(touch, 's2', week).map((x) => x.dateWindow),
      touchGrid: collectDaySessions(touch, 'Wednesday', week, 's2').length,
      nextWeek: findConflicts(touch, 's2', new Date(2027, 2, 8)).length,
      undated: findConflicts(meet(a(), b()), 's2', week).map((x) => x.dateWindow),
      undatedBeforeTerm: findConflicts(meet(a(), b()), 's2', new Date(2027, 1, 15)).length,
      undatedAfterTerm: collectDaySessions(meet(a(), b()), 'Wednesday', new Date(2027, 6, 5), 's2').length,
      undatedWithoutSemester: findConflicts(meet(a(), b()), undefined, new Date(2027, 6, 5)).length,
      message: formatConflictWindow(findConflicts(touch, 's2')[0].dateWindow),
    };
  });
  expect(result).toEqual({
    afterLecturesGrid: 2, outsideSemester: 0, disjoint: 0, later: 0, laterGrid: 0,
    touch: [{ from: '2027-03-03', until: '2027-03-03' }], touchGrid: 2,
    nextWeek: 0, undated: [null], undatedBeforeTerm: 0, undatedAfterTerm: 0, undatedWithoutSemester: 1, message: '3 Mar',
  });
});
