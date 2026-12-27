import type { StartTerm } from './semesterCalendar';
import { useState, useEffect, useMemo } from 'react';
import { COURSES } from './courses';
import { matchesSemesterFilter } from './offering';
import { courseSearchText, matchesSearch, normalizeSearch } from './search';
import { allPlannedCourses } from './planStorage';
import {
  eligibleModulesFor, withCourseAllocation,
  type Course,
  type CourseModule,
  type PlanState,
  type SemesterId,
} from './types';
import type { Dispatch,SetStateAction } from 'react';

const CATALOGUE_SEARCH_TEXT = new Map(COURSES.map(course => [course.id, courseSearchText(course)]));

export interface CatalogFilters {
  search: string;
  setSearch: Dispatch<SetStateAction<string>>;
  moduleFilter: string;
  setModuleFilter: Dispatch<SetStateAction<string>>;
  priorityFilter: string;
  setPriorityFilter: Dispatch<SetStateAction<string>>;
  semesterFilter: SemesterId | '';
  setSemesterFilter: Dispatch<SetStateAction<SemesterId | ''>>;
  showShortlistOnly: boolean;
  setShowShortlistOnly: Dispatch<SetStateAction<boolean>>;
  plannedCourseIds: Set<string>;
  plannedProjectGroups: Set<string>;
  catalogCourses: Course[];
  hasActiveFilters: boolean;
  clearCatalogFilters(): void;
}

export function useCatalogFilters(plan: PlanState, shortlist: string[], startTerm: StartTerm): CatalogFilters {
  const [search, setSearch] = useState('');
  const [searchKey, setSearchKey] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [semesterFilter, setSemesterFilter] = useState<SemesterId | ''>('');
  const [showShortlistOnly, setShowShortlistOnly] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setSearchKey(normalizeSearch(search)), 150);
    return () => window.clearTimeout(t);
  }, [search]);
  const plannedCourseIds = useMemo(() => new Set(allPlannedCourses(plan).map((c) => c.id)), [plan]);
  const plannedProjectGroups = useMemo(
    () => new Set(allPlannedCourses(plan).flatMap((c) => c.projectVariantGroup ? [c.projectVariantGroup] : [])),
    [plan],
  );

  const catalogCourses = useMemo(() => {
    const terms = searchKey.split(' ');
    const matches = (COURSES as Course[]).filter((c) => {
      const matchSearch = matchesSearch(CATALOGUE_SEARCH_TEXT.get(c.id), terms);
      const matchModule = moduleFilter ? eligibleModulesFor(c).includes(moduleFilter as CourseModule) : true;
      const matchPriority = priorityFilter ? c.priority === priorityFilter : true;
      const matchShortlist = showShortlistOnly ? shortlist.includes(c.id) : true;
      const matchSemester = matchesSemesterFilter(c, semesterFilter, startTerm);
      const notPlanned = !plannedCourseIds.has(c.id) &&
        (!c.projectVariantGroup || !plannedProjectGroups.has(c.projectVariantGroup));
      return matchSearch && matchModule && matchPriority && matchShortlist && matchSemester && notPlanned;
    });
    return moduleFilter ? matches.map(course => course.module === moduleFilter
      ? course : withCourseAllocation(course, moduleFilter as CourseModule)) : matches;
  }, [searchKey, moduleFilter, priorityFilter, semesterFilter, plannedCourseIds, plannedProjectGroups, showShortlistOnly, shortlist, startTerm]);

  const hasActiveFilters = search.trim() !== '' || moduleFilter !== '' || priorityFilter !== '' ||
    semesterFilter !== '' || showShortlistOnly;
  const clearCatalogFilters = () => {
    setSearch('');
    setSearchKey('');
    setModuleFilter('');
    setPriorityFilter('');
    setSemesterFilter('');
    setShowShortlistOnly(false);
  };
  return {
    search, setSearch, moduleFilter, setModuleFilter, priorityFilter, setPriorityFilter,
    semesterFilter, setSemesterFilter, showShortlistOnly, setShowShortlistOnly,
    plannedCourseIds, plannedProjectGroups, catalogCourses, hasActiveFilters, clearCatalogFilters,
  };
}
