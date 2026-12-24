import { useStartTerm } from './startTermContext';
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ExternalLink, Home, Library, MapPin, MapPinned, Navigation, Route } from 'lucide-react';
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { collectDaySessions, type TimedSession } from './conflicts';
import {
  UNIVERSITY_LIBRARIES,
  campusPlaceForRoom,
  openStreetMapDirectionsUrl,
  type CampusPlace,
} from './campusLocations';
import { configuredHome } from './studentConfig';
import { HOME_STORAGE_KEY } from './planStorage';
import type { Course, SemesterId } from './types';
import { courseFullLabel } from './courseLabel';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const WALKING_KMH = 4.8;
const STREET_FACTOR = 1.25;

type RouteSession = TimedSession & { place?: CampusPlace };
type LocatedSession = TimedSession & { place: CampusPlace };

type BreakSuggestion = {
  afterIndex: number;
  gapMinutes: number;
  library: CampusPlace;
  walkToMinutes: number;
  walkBackMinutes: number;
  studyMinutes: number;
};

type SavedHome = { lat: number; lng: number };

function compareSessions(a: TimedSession, b: TimedSession): number {
  if (a.start !== b.start) return a.start - b.start;
  if (a.end !== b.end) return a.end - b.end;
  return a.course.title.localeCompare(b.course.title);
}

function hasCampusPlace(session: RouteSession): session is LocatedSession {
  return !!session.place;
}

function hasOverlappingSessions(sessions: TimedSession[]): boolean {
  return sessions.some((session, index) => sessions
    .slice(index + 1)
    .some((next) => session.start < next.end && session.end > next.start));
}

function loadHome(): SavedHome | null {
  try {
    const value = JSON.parse(localStorage.getItem(HOME_STORAGE_KEY) ?? 'null') as SavedHome | null;
    if (value && Number.isFinite(value.lat) && Number.isFinite(value.lng)) return value;
  } catch {
    // ignore corrupt storage
  }
  const fromConfig = configuredHome();
  return fromConfig ? { lat: fromConfig.lat, lng: fromConfig.lng } : null;
}

function distanceKm(a: CampusPlace, b: CampusPlace): number {
  const radius = 6371;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * radius * Math.asin(Math.sqrt(h));
}

function walkingMinutes(a: CampusPlace, b: CampusPlace): number {
  if (a.id === b.id) return 0;
  return Math.max(2, Math.ceil(((distanceKm(a, b) * STREET_FACTOR) / WALKING_KMH) * 60));
}

function minutesLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

function FitRoute({ points }: { points: CampusPlace[] }) {
  const map = useMap();
  // Render-only changes (e.g. arming the home pin) should not reset manual zoom.
  const fitKey = JSON.stringify(points.map(({ lat, lng }) => [lat, lng]));
  useEffect(() => {
    const coordinates = JSON.parse(fitKey) as [number, number][];
    if (!coordinates.length) return;
    if (coordinates.length === 1) {
      map.setView(coordinates[0], 16);
      return;
    }
    map.fitBounds(coordinates, { padding: [28, 28] });
  }, [map, fitKey]);
  return null;
}

function HomePinSetter({ active, onPick }: { active: boolean; onPick: (home: SavedHome) => void }) {
  useMapEvents({
    click(event) {
      if (active) onPick({ lat: event.latlng.lat, lng: event.latlng.lng });
    },
  });
  return null;
}

function suggestLibrary(current: LocatedSession, next: LocatedSession, gapMinutes: number): Omit<BreakSuggestion, 'afterIndex' | 'gapMinutes'> | null {
  const options = UNIVERSITY_LIBRARIES.map((library) => {
    const walkToMinutes = walkingMinutes(current.place, library);
    const walkBackMinutes = walkingMinutes(library, next.place);
    const studyMinutes = gapMinutes - walkToMinutes - walkBackMinutes - 10;
    return { library, walkToMinutes, walkBackMinutes, studyMinutes };
  })
    .filter((option) => option.studyMinutes >= 25)
    .sort((a, b) => b.studyMinutes - a.studyMinutes || a.walkToMinutes - b.walkToMinutes);
  return options[0] ?? null;
}

export function CampusRoutePlanner({ courses, weekMonday, semester }: { courses: Course[]; weekMonday: Date; semester: SemesterId }) {
  const startTerm = useStartTerm();
  const [home, setHome] = useState<SavedHome | null>(loadHome);
  const [isSettingHome, setIsSettingHome] = useState(false);
  // Map stays expanded by default (current UX); the toggle only hides it.
  const [mapVisible, setMapVisible] = useState(true);
  // Compact map height on narrow screens (matches `@media (max-width: 720px)`).
  const [isNarrowMap, setIsNarrowMap] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth <= 720,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 720px)');
    const syncFromMq = (event: MediaQueryListEvent) => setIsNarrowMap(event.matches);
    const syncFromResize = () => setIsNarrowMap(window.innerWidth <= 720);
    setIsNarrowMap(mq.matches);
    mq.addEventListener('change', syncFromMq);
    window.addEventListener('resize', syncFromResize);
    return () => {
      mq.removeEventListener('change', syncFromMq);
      window.removeEventListener('resize', syncFromResize);
    };
  }, []);
  const dailySessions = useMemo(
    () => Object.fromEntries(DAYS.map((day) => [day, collectDaySessions(courses, day, weekMonday, semester, startTerm)
      .sort(compareSessions)
      .map((session) => ({ ...session, place: campusPlaceForRoom(session.room) }))])),
    [courses, weekMonday, semester, startTerm],
  ) as Record<string, RouteSession[]>;

  const availableDays = DAYS.filter((day) => dailySessions[day].length > 0);
  // An empty week removes the map but leaves this planner mounted.
  useEffect(() => {
    if (!availableDays.length) setIsSettingHome(false);
  }, [availableDays.length]);
  const [selectedDay, setSelectedDay] = useState(availableDays[0] ?? 'Monday');
  const activeDay = availableDays.includes(selectedDay) ? selectedDay : (availableDays[0] ?? 'Monday');
  const sessions = dailySessions[activeDay] ?? [];
  const mappedSessions = sessions.filter(hasCampusPlace);
  const unmappedSessions = sessions.filter((session) => !session.place);
  const hasOverlaps = hasOverlappingSessions(sessions);
  const routeAvailable = sessions.length > 0 && mappedSessions.length === sessions.length && !hasOverlaps;

  const suggestions = routeAvailable ? mappedSessions.flatMap((session, index) => {
    const next = mappedSessions[index + 1];
    if (!next) return [];
    const gapMinutes = Math.round((next.start - session.end) * 60);
    if (gapMinutes < 45) return [];
    const suggestion = suggestLibrary(session, next, gapMinutes);
    return suggestion ? [{ ...suggestion, afterIndex: index, gapMinutes }] : [];
  }) : [];

  const suggestionByIndex = new Map(suggestions.map((suggestion) => [suggestion.afterIndex, suggestion]));
  const configHome = configuredHome();
  const isConfigHome = !!home && !!configHome && home.lat === configHome.lat && home.lng === configHome.lng;
  const homePlace: CampusPlace | null = home ? {
    id: 'home',
    name: configHome?.label || 'Home',
    address: isConfigHome
      ? (configHome?.address || 'Location from local student config')
      : 'Custom location stored only in this browser',
    lat: home.lat,
    lng: home.lng,
    kind: 'home',
  } : null;
  const campusRoutePoints = mappedSessions.flatMap((session, index) => {
    const suggestion = suggestionByIndex.get(index);
    return suggestion ? [session.place, suggestion.library] : [session.place];
  });
  const routePoints = routeAvailable && homePlace && campusRoutePoints.length
    ? [homePlace, ...campusRoutePoints, homePlace]
    : routeAvailable ? campusRoutePoints : [];
  const mapPoints = [
    ...(homePlace ? [homePlace] : []),
    ...(routeAvailable ? routePoints : mappedSessions.map((session) => session.place)),
    ...suggestions.map((suggestion) => suggestion.library),
  ];
  const movementMinutes = routeAvailable ? routePoints.slice(0, -1).reduce(
    (sum, point, index) => sum + walkingMinutes(point, routePoints[index + 1]),
    0,
  ) : null;
  const firstSession = mappedSessions[0];
  const lastSession = mappedSessions[mappedSessions.length - 1];

  const saveHome = (value: SavedHome) => {
    localStorage.setItem(HOME_STORAGE_KEY, JSON.stringify(value));
    setHome(value);
    setIsSettingHome(false);
  };

  if (!availableDays.length) {
    return <p className="micro" role="status">No scheduled weekday classes for this week.</p>;
  }

  return (
    <section className="campus-route" aria-labelledby="campus-route-title">
      <div className="campus-route__header">
        <div>
          <span className="eyebrow"><MapPinned size={14} /> Campus route</span>
          <h3 id="campus-route-title">Classes, walks &amp; study breaks</h3>
          <p>Daily stop order with nearby University of Basel libraries during usable gaps.</p>
        </div>
        <div className="campus-route__actions">
          <div className="campus-route__summary">
            {routeAvailable
              ? <><Navigation size={16} /> ≈ {movementMinutes} min walking</>
              : <><AlertTriangle size={16} /> Route unavailable for this day</>}
          </div>
          <button
            type="button"
            className="home-pin-button"
            aria-expanded={mapVisible}
            aria-controls={mapVisible ? 'campus-route-map' : undefined}
            onClick={() => {
              setIsSettingHome(false);
              setMapVisible(!mapVisible);
            }}
          >
            <MapPinned size={14} /> {mapVisible ? 'Hide map' : 'Show map'}
          </button>
          <button
            type="button"
            className={isSettingHome ? 'home-pin-button is-active' : 'home-pin-button'}
            aria-pressed={isSettingHome}
            onClick={() => {
              if (!isSettingHome) setMapVisible(true);
              setIsSettingHome(!isSettingHome);
            }}
          >
            <MapPin size={14} /> {homePlace ? 'Move home pin' : 'Set home pin'}
          </button>
        </div>
      </div>

      <div className={isSettingHome ? 'home-privacy is-active' : 'home-privacy'}>
        <Home size={14} />
        {(isSettingHome
          ? 'Click your home location on the map, or press the pin button again to cancel. The saved pin stays in this browser.'
          : !homePlace
            ? 'Home is optional. Set a pin to include walking time at the start and end of each route. The saved pin stays in this browser.'
            : isConfigHome
              ? 'A home pin from your local student config is included at the start and end of every route. Moving it creates a browser-only override.'
              : 'A custom browser-only home pin is included at the start and end of every route.') +
          ' The map loads OpenStreetMap tiles. Opening Directions shares the route endpoints with OpenStreetMap.'}
      </div>

      {(unmappedSessions.length > 0 || hasOverlaps) && (
        <div className="campus-route__notice" role="status">
          {unmappedSessions.length > 0 && (
            <p>
              <strong>Location not mapped:</strong>{' '}
              {unmappedSessions.map((session) => `${courseFullLabel(session.course)} — ${session.room}`).join('; ')}
            </p>
          )}
          {hasOverlaps && (
            <p>
              <strong>Walking route hidden:</strong> classes overlap on {activeDay}; review the timetable conflict above before planning a walk.
            </p>
          )}
        </div>
      )}

      <div className="campus-route__days" role="tablist" aria-label="Route day">
        {availableDays.map((day, index) => (
          <button
            key={day}
            type="button"
            id={`route-tab-${day}`}
            role="tab"
            aria-label={day}
            aria-selected={activeDay === day}
            aria-controls={`route-panel-${day}`}
            tabIndex={activeDay === day ? 0 : -1}
            className={activeDay === day ? 'is-active' : undefined}
            onClick={() => setSelectedDay(day)}
            onKeyDown={(event) => {
              const count = availableDays.length;
              const next = event.key === 'ArrowRight' ? (index + 1) % count
                : event.key === 'ArrowLeft' ? (index + count - 1) % count
                : event.key === 'Home' ? 0
                : event.key === 'End' ? count - 1 : -1;
              if (next < 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
              event.preventDefault();
              const target = availableDays[next];
              setSelectedDay(target);
              event.currentTarget.ownerDocument.getElementById(`route-tab-${target}`)?.focus();
            }}
          >
            {day.slice(0, 3)}
          </button>
        ))}
      </div>

      {availableDays.filter(day => day !== activeDay).map(day => (
        <div key={day} id={`route-panel-${day}`} role="tabpanel" aria-labelledby={`route-tab-${day}`} hidden />
      ))}
      <div
        className="campus-route__layout"
        id={`route-panel-${activeDay}`}
        role="tabpanel"
        aria-labelledby={`route-tab-${activeDay}`}
        tabIndex={0}
      >
        {mapVisible && (
        <div
          id="campus-route-map"
          className="campus-route__map"
          aria-label={`OpenStreetMap route for ${activeDay}`}
          style={isNarrowMap ? { minHeight: 240 } : undefined}
        >
          <MapContainer
            center={[47.5598, 7.5848]}
            zoom={15}
            scrollWheelZoom={false}
            // Leaflet 1.9's animated-zoom callback can outlive a hidden map.
            zoomAnimation={false}
            style={isNarrowMap ? { height: 240, minHeight: 240 } : undefined}
          >
            <TileLayer
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            />
            <HomePinSetter active={isSettingHome} onPick={saveHome} />
            <FitRoute points={mapPoints} />
            {routePoints.length > 1 && (
              <Polyline positions={routePoints.map((point) => [point.lat, point.lng])} pathOptions={{ color: '#3559e0', weight: 4, opacity: 0.75 }} />
            )}
            {mappedSessions.map((session) => (
              <CircleMarker
                key={`${session.course.id}-${session.time}`}
                center={[session.place.lat, session.place.lng]}
                radius={8}
                pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#3559e0', fillOpacity: 1 }}
              >
                <Popup><strong>{session.course.title}</strong><br />{session.time}<br />{session.place.name}</Popup>
              </CircleMarker>
            ))}
            {homePlace && (
              <CircleMarker
                center={[homePlace.lat, homePlace.lng]}
                radius={9}
                pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#d04b75', fillOpacity: 1 }}
              >
                <Popup><strong>Home</strong><br />{homePlace.address}</Popup>
              </CircleMarker>
            )}
            {suggestions.map((suggestion) => (
              <CircleMarker
                key={`${suggestion.afterIndex}-${suggestion.library.id}`}
                center={[suggestion.library.lat, suggestion.library.lng]}
                radius={7}
                pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#0b8f72', fillOpacity: 1 }}
              >
                <Popup><strong>{suggestion.library.name}</strong><br />Suggested study stop<br />≈ {minutesLabel(suggestion.studyMinutes)} available</Popup>
              </CircleMarker>
            ))}
          </MapContainer>
        </div>
        )}

        <div className="campus-route__timeline">
          {routeAvailable && homePlace && firstSession && (
            <div className="home-route-leg">
              <Home size={15} />
              <span>Start at home · ≈ {walkingMinutes(homePlace, firstSession.place)} min to {firstSession.place.name}</span>
              <a className="route-leg" href={openStreetMapDirectionsUrl(homePlace, firstSession.place)} target="_blank" rel="noreferrer">Directions</a>
            </div>
          )}
          {sessions.map((session, index) => {
            const next = mappedSessions[index + 1];
            const suggestion = suggestionByIndex.get(index);
            return (
              <div key={`${session.course.id}-${session.time}`} className="route-stop">
                <div className="route-stop__marker">{index + 1}</div>
                <div className="route-stop__body">
                  <strong>{session.course.title}</strong>
                  <span>{session.time} · {session.place?.name ?? 'Location not mapped'}</span>
                  <small>{session.place?.address ?? session.room}</small>
                  {suggestion && (
                    <div className="library-break">
                      <Library size={16} />
                      <div>
                        <strong>{minutesLabel(suggestion.gapMinutes)} break: {suggestion.library.name}</strong>
                        <span>
                          Walk ≈ {suggestion.walkToMinutes} min there + {suggestion.walkBackMinutes} min onward · ≈ {minutesLabel(suggestion.studyMinutes)} study time
                        </span>
                        <a href={suggestion.library.url} target="_blank" rel="noreferrer">
                          Library details <ExternalLink size={12} />
                        </a>
                      </div>
                    </div>
                  )}
                  {routeAvailable && session.place && next && (
                    <a
                      className="route-leg"
                      href={openStreetMapDirectionsUrl(suggestion?.library ?? session.place, next.place)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Route size={13} /> Open next walk in OpenStreetMap
                    </a>
                  )}
                </div>
              </div>
            );
          })}
          {routeAvailable && homePlace && lastSession && (
            <div className="home-route-leg">
              <Home size={15} />
              <span>Return home · ≈ {walkingMinutes(lastSession.place, homePlace)} min</span>
              <a className="route-leg" href={openStreetMapDirectionsUrl(lastSession.place, homePlace)} target="_blank" rel="noreferrer">Directions</a>
            </div>
          )}
        </div>
      </div>
      <p className="campus-route__footnote">Walking times are estimates. OpenStreetMap provides the basemap and detailed directions.</p>
    </section>
  );
}
