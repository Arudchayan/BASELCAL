// These functions run inside Playwright page.evaluate. Keep them self-contained.

function parseCourseDetail() {
  const tableValues = (root) => {
    const values = {};
    for (const row of root?.querySelectorAll('tr') || []) {
      const cells = [...row.querySelectorAll('th,td')];
      if (cells.length >= 2) values[cells[0].innerText.trim()] = cells[1].innerText.trim();
    }
    return values;
  };
  const event = tableValues(document.querySelector('#event'));
  const conditions = tableValues(document.querySelector('#cond'));
  const performance = tableValues(document.querySelector('#perf'));
  const heading = document.querySelector('h1, h2')?.innerText?.trim() || '';
  const schedule = [...document.querySelectorAll('#room .table-interval tbody tr')]
    .map((row) => {
      const cells = [...row.querySelectorAll('td')].map((cell) => cell.innerText.trim());
      // Keep incomplete data rows visible to the write preflight; do not
      // silently drop the one row that would make a partial refresh unsafe.
      // A lone spanning cell is a note, not a schedule row. Otherwise
      // cadence or room is enough to recognize an incomplete data row.
      if (cells.length < 2 || !cells.slice(0, 4).some(Boolean)) return null;
      const time = (cells[2] || '').replace(/\./g, ':').replace(/\s*[-–—]\s*/g, ' - ');
      return { day: cells[1] || '', time, room: cells[3] || 'see VV' };
    })
    .filter(Boolean);
  return {
    heading,
    frequency: event['Course frequency'] || null,
    lecturers: event.Lecturers || null,
    description: document.querySelector('#desc')?.innerText?.trim() || event.Content || null,
    prerequisites: conditions['Admission requirements'] || event['Admission requirements'] || null,
    language: conditions['Language of instruction'] || null,
    exam: [performance['Assessment format'], performance['Assessment details']].filter(Boolean).join(' — ') || null,
    schedule,
  };
}

function parseManifestDetail() {
  const tableValues = (root) => {
    const values = {};
    for (const row of root?.querySelectorAll('tr') || []) {
      const cells = [...row.querySelectorAll('th,td')];
      if (cells.length >= 2) values[cells[0].innerText.trim()] = cells[1].innerText.trim();
    }
    return values;
  };
  const event = tableValues(document.querySelector('#event'));
  const conditions = tableValues(document.querySelector('#cond'));
  const performance = tableValues(document.querySelector('#perf'));
  const schedule = [...document.querySelectorAll('#room .table-interval tbody tr')]
    .map((row) => {
      const cells = [...row.querySelectorAll('td')].map((cell) => cell.innerText.trim());
      if (cells.length < 4 || !cells[1] || !cells[2]) return null;
      const [start, end] = cells[2].split('-').map((value) => value.trim().replace('.', ':'));
      return { day: cells[1], time: `${start} - ${end}`, room: cells[3] || 'see VV' };
    })
    .filter(Boolean);
  return {
    frequency: event['Course frequency'] || null,
    lecturers: event.Lecturers || null,
    description: document.querySelector('#desc')?.innerText?.trim() || event.Content || null,
    prerequisites: conditions['Admission requirements'] || event['Admission requirements'] || null,
    language: conditions['Language of instruction'] || null,
    exam: [performance['Assessment format'], performance['Assessment details']].filter(Boolean).join(' — ') || null,
    schedule,
  };
}

function parseRefreshSearch(courseCode) {
  return [...document.querySelectorAll('#resultTable tbody tr')].map((tr) => {
    const tds = [...tr.querySelectorAll('td')];
    if (tds.length < 7) return null;
    const titleLink = tds[3].querySelector('a');
    const no = tds[1].innerText.trim();
    const baseCode = no.split('-')[0];
    if (baseCode !== courseCode) return null;
    return {
      semester: tds[0].innerText.replace(/\s+/g, ' ').trim(),
      no,
      format: tds[2].innerText.trim(),
      title: titleLink?.innerText.trim() || tds[3].innerText.trim(),
      detailId: titleLink?.getAttribute('href')?.match(/id=(\d+)/)?.[1] || null,
      lecturers: tds[4].innerText.trim().replace(/\n/g, ', '),
      cp: parseInt(tds[5].innerText.trim(), 10),
    };
  }).filter(Boolean);
}

function parseRefreshDetail() {
  const kvFromTable = (root) => {
    const map = {};
    const table = root?.querySelector('table');
    if (!table) return map;
    [...table.querySelectorAll('tr')].forEach((tr) => {
      const cells = [...tr.querySelectorAll('th,td')];
      if (cells.length >= 2) {
        map[cells[0].innerText.trim()] = cells[1].innerText.trim();
      }
    });
    return map;
  };

  const schedule = [];
  const intervalRows = [...document.querySelectorAll('#room .table-interval tbody tr')];
  intervalRows.forEach((tr) => {
    const cells = [...tr.querySelectorAll('td')].map((td) => td.innerText.trim());
    if (cells.length >= 4) {
      const day = cells[1];
      const time = cells[2];
      const room = cells[3];
      if (day && time) {
        const [start, end] = time.split('-').map((s) => s.trim().replace('.', ':'));
        schedule.push({ day, time: `${start} - ${end}`, room: room || 'see VV' });
      }
    }
  });

  const event = kvFromTable(document.querySelector('#event'));
  const cond = kvFromTable(document.querySelector('#cond'));
  const perf = kvFromTable(document.querySelector('#perf'));
  const admission = cond['Admission requirements'] || event['Admission requirements'] || '';

  return {
    event,
    cond,
    perf,
    admission,
    schedule,
    pageTitle: document.querySelector('h2')?.innerText?.trim() || '',
  };
}

function parseOfficialDetail() {
  const kv = (root) => {
    const map = {};
    const table = root?.querySelector('table');
    if (!table) return map;
    [...table.querySelectorAll('tr')].forEach((tr) => {
      const cells = [...tr.querySelectorAll('th,td')];
      if (cells.length >= 2) map[cells[0].innerText.trim()] = cells[1].innerText.trim();
    });
    return map;
  };
  const h2 = document.querySelector('h2')?.innerText?.trim() || '';
  const codeMatch = h2.match(/^(\d+)/);
  return {
    h2,
    code: codeMatch ? codeMatch[1] : null,
    event: kv(document.querySelector('#event')),
    perf: kv(document.querySelector('#perf')),
    cond: kv(document.querySelector('#cond')),
    description: document.querySelector('#desc')?.innerText?.trim() || '',
  };
}

function parseOfficialSearch(courseCode) {
  return [...document.querySelectorAll('#resultTable tbody tr')]
    .map((tr) => {
      const tds = [...tr.querySelectorAll('td')];
      if (tds.length < 7) return null;
      const titleLink = tds[3].querySelector('a');
      const no = tds[1].innerText.trim();
      if (!no.startsWith(courseCode)) return null;
      return {
        semester: tds[0].innerText.replace(/\s+/g, ' ').trim(),
        no,
        format: tds[2].innerText.trim(),
        title: titleLink?.innerText.trim() || tds[3].innerText.trim(),
        detailId: titleLink?.getAttribute('href')?.match(/id=(\d+)/)?.[1] || null,
        lecturers: tds[4].innerText.trim().replace(/\n/g, ', '),
        cp: parseInt(tds[5].innerText.trim(), 10),
        url: titleLink?.href || null,
      };
    })
    .filter(Boolean);
}

function parseValidationDetail() {
  const tableValues = (root) => {
    const values = {};
    for (const row of root?.querySelectorAll('tr') || []) {
      const cells = [...row.querySelectorAll('th,td')];
      if (cells.length >= 2) values[cells[0].innerText.trim()] = cells[1].innerText.trim();
    }
    return values;
  };
  const event = tableValues(document.querySelector('#event'));
  const conditions = tableValues(document.querySelector('#cond'));
  const schedule = [...document.querySelectorAll('#room .table-interval tbody tr')]
    .map((row) => {
      const cells = [...row.querySelectorAll('td')].map((cell) => cell.innerText.trim());
      if (cells.length < 4 || !cells[1] || !cells[2]) return null;
      const [start, end] = cells[2].split('-').map((value) => value.trim().replace('.', ':'));
      return { day: cells[1], time: `${start} - ${end}`, room: cells[3] || 'see VV' };
    })
    .filter(Boolean);
  return {
    frequency: event['Course frequency'] || null,
    lecturers: event.Lecturers || null,
    language: conditions['Language of instruction'] || null,
    title: document.querySelector('h1, .page-header h1, title')?.innerText?.trim() || null,
    schedule,
  };
}

function parseModuleTree(moduleItem) {
  function parseCourse(text, href) {
    const normalized = text.replace(/\s+/g, ' ').trim();
    const match = normalized.match(/^(\d+)-(\d+) - ([^:]+): (.*?) \((\d+) CP\)(.*)$/);
    if (!match) return { text: normalized, vvId: href?.match(/[?&]id=(\d+)/)?.[1] || null };
    return {
      code: match[1],
      section: match[2],
      format: match[3],
      title: match[4],
      cp: Number(match[5]),
      scheduleSummary: match[6].trim() || null,
      vvId: href?.match(/[?&]id=(\d+)/)?.[1] || null,
    };
  }

  return [...moduleItem.querySelectorAll(':scope > [role="group"] > [role="treeitem"]')].map((child) =>
    parseCourse(child.innerText.trim(), child.querySelector('a[href*="id="]')?.getAttribute('href')),
  );
}

module.exports = { parseModuleTree, parseCourseDetail, parseManifestDetail, parseRefreshSearch, parseRefreshDetail, parseOfficialDetail, parseOfficialSearch, parseValidationDetail };
