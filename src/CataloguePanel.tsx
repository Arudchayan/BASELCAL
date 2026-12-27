import { Droppable } from '@hello-pangea/dnd';
import { useMemo, useRef, useState, useImperativeHandle, type Ref } from 'react';
import { withoutDatedClashes } from './catalogueClashes';
import { ChevronDown, Search, Star } from 'lucide-react';
import { COURSES } from './courses';
import { CourseCard } from './CourseCard';
import { courseFullLabel } from './courseLabel';
import type { SemesterId } from './types';
import type { PlannerController } from './usePlannerController';

export type Browse = (module?: string, semester?: SemesterId) => void;

interface Props {
  ref: Ref<Browse>;
  planner: Pick<PlannerController,
  'plan' | 'startTerm' | 'narrowViewport' | 'catalogOpen' | 'setCatalogOpen' | 'catalogCourses' | 'search' | 'setSearch' |
  'moduleFilter' | 'setModuleFilter' | 'priorityFilter' | 'setPriorityFilter' | 'semesterFilter' |
  'setSemesterFilter' | 'semesters' | 'showShortlistOnly' | 'setShowShortlistOnly' | 'wishlistCourses' |
  'compareIds' | 'compareCourses' | 'setCompareNotice' | 'setCompareIds' | 'setShowCompare' |
  'compareNotice' | 'personalNotes' | 'updateNote' | 'setActiveCourseDetails' | 'quickAddCourse' |
  'semShortLabel' | 'preferredSemesterFor' | 'hasActiveFilters' | 'clearCatalogFilters'>;
}

export function CataloguePanel({ planner, ref }: Props) {
  const {
    plan, startTerm, narrowViewport, catalogOpen, setCatalogOpen, catalogCourses, search, setSearch, moduleFilter,
    setModuleFilter, priorityFilter, setPriorityFilter, semesterFilter, setSemesterFilter, semesters,
    showShortlistOnly, setShowShortlistOnly, wishlistCourses, compareIds, compareCourses,
    setCompareNotice, setCompareIds, setShowCompare, compareNotice, personalNotes, updateNote,
    setActiveCourseDetails, quickAddCourse, semShortLabel, preferredSemesterFor, hasActiveFilters,
    clearCatalogFilters,
  } = planner;
  const searchRef = useRef<HTMLInputElement>(null);
  const [hideClashes, setHideClashes] = useState(false);
  useImperativeHandle(ref, () => (module = '', semester) => {
    clearCatalogFilters();
    setHideClashes(false);
    setModuleFilter(module);
    setSemesterFilter(semester ?? '');
    setCatalogOpen(true);
    requestAnimationFrame(() => {
      const search = searchRef.current;
      search?.focus({ preventScroll: true });
      search?.closest('details')?.scrollTo(0, 0);
      search?.scrollIntoView({ block: 'center' });
    });
  });

  const visibleCourses = useMemo(() => hideClashes && semesterFilter
    ? withoutDatedClashes(catalogCourses, plan[semesterFilter], semesterFilter, startTerm)
    : catalogCourses, [hideClashes, semesterFilter, catalogCourses, plan, startTerm]);

  return (
    <details
      className="glass-panel no-print catalog-panel"
      open={narrowViewport ? catalogOpen : true}
      onToggle={(e) => setCatalogOpen(e.currentTarget.open)}
    >
      <summary tabIndex={narrowViewport ? 0 : -1} onClick={narrowViewport ? undefined : e => e.preventDefault()} className="catalog-summary" style={{ padding: '16px 16px 0', cursor: 'pointer' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <h2 style={{ fontSize: 16 }}>Course catalog</h2>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <span className="micro-label">{visibleCourses.length} of {COURSES.length} shown</span>
            <ChevronDown size={15} className="catalog-chevron" aria-hidden="true" />
          </span>
        </div>
      </summary>
      <div className="catalog-search">
        <div style={{ position: 'relative' }}>
          <Search size={16} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search courses…"
            aria-label="Search courses"
            style={{ width: '100%', padding: '9px 12px 9px 34px' }}
          />
        </div>
      </div>
      <div style={{ padding: '0 16px 16px', borderBottom: '1px solid var(--border-subtle)' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            aria-label="Filter by module"
            style={{ flex: 1, minWidth: 120, padding: '7px 8px' }}
          >
            <option value="">All modules</option>
            <option value="Admission requirement">Admission Req</option>
            <option value="Mathematical Foundations">Math Foundations</option>
            <option value="Machine Learning Foundations">ML Foundations</option>
            <option value="Systems Foundations">Systems Foundations</option>
            <option value="Electives in Data Science">Electives</option>
            <option value="Thesis">Thesis</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter by priority"
            style={{ flex: 1, minWidth: 100, padding: '7px 8px' }}
          >
            <option value="">All priorities</option>
            <option value="Must">Must</option>
            <option value="Very high">Very high</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
          </select>
          <select
            value={semesterFilter}
            onChange={(e) => { setSemesterFilter(e.target.value as SemesterId | ''); if (!e.target.value) setHideClashes(false); }}
            aria-label="Filter by semester offering"
            style={{ flex: 1, minWidth: 120, padding: '7px 8px' }}
          >
            <option value="">All semesters</option>
            {semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 12.5, color: 'var(--text-secondary)', cursor: 'pointer' }}>
          <input type="checkbox" checked={showShortlistOnly} onChange={(e) => setShowShortlistOnly(e.target.checked)} />
          <Star size={13} /> Wishlist only
        </label>
        <label className="micro" style={{ display: 'block', marginTop: 8 }}>
          <input type="checkbox" checked={hideClashes && !!semesterFilter} disabled={!semesterFilter}
            onChange={e => setHideClashes(e.target.checked)} /> Hide listed dated clashes
        </label>
        <p className="micro">{semesterFilter ? 'Undated or other-term times remain; verify schedules.' : 'Choose a semester to screen clashes.'}</p>
        {showShortlistOnly && wishlistCourses.length > 0 && (
          <fieldset className="course-compare-picker">
            <legend>Compare 2 or 3 wishlist courses</legend>
            <div className="course-compare-options">
              {wishlistCourses.map(course => (
                <label key={course.id}>
                  <input type="checkbox" checked={compareIds.includes(course.id)} onChange={(event) => {
                    const selected = compareCourses.map(({ id }) => id);
                    if (event.target.checked && selected.length >= 3) {
                      setCompareNotice('Choose up to 3 courses. Uncheck one to choose another.');
                      return;
                    }
                    setCompareNotice('');
                    setCompareIds(event.target.checked ? [...selected, course.id] : selected.filter(id => id !== course.id));
                  }} />
                  {course.title} ({course.code})
                </label>
              ))}
            </div>
            <button type="button" className="btn btn--ghost" disabled={compareCourses.length < 2}
              onClick={() => setShowCompare(true)}>Compare selected courses</button>
            <span role="status">{compareNotice}</span>
          </fieldset>
        )}

      </div>
      <Droppable droppableId="catalog">
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className="catalog-list"
            style={{
              padding: 16,
              background: snapshot.isDraggingOver ? 'var(--glass-hover-bg)' : 'transparent',
            }}
          >
            {visibleCourses.map((course, index) => (
              <CourseCard
                key={course.id}
                course={course}
                index={index}
                isPlanned={false}
                noteText={personalNotes[course.id]}
                onNoteChange={(text) => updateNote(course.id, text)}
                onShowDetails={() => setActiveCourseDetails(course)}
                onQuickAdd={() => quickAddCourse(course)}
                quickAddHint={`Add ${courseFullLabel(course)}${course.allocatedModule ? ` · ${course.allocatedModule}` : ''} → ${semShortLabel(semesterFilter || preferredSemesterFor(course))}`}
              />
            ))}
            {provided.placeholder}
            {visibleCourses.length === 0 && (
              <div style={{ padding: '20px 8px', textAlign: 'center' }}>
                <p style={{ margin: '0 0 4px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {hasActiveFilters ? 'No courses match your filters' : 'Everything is planned'}
                </p>
                <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  {hasActiveFilters
                    ? 'Try a different search term or clear the filters below.'
                    : 'Nice — every catalog course is already on your board.'}
                </p>
                {hasActiveFilters && (
                  <button type="button" className="btn btn--ghost" onClick={() => {
                    clearCatalogFilters();
                    setHideClashes(false);
                    searchRef.current?.focus();
                  }}>
                    Clear search & filters
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </Droppable>
    </details>
  );
}
