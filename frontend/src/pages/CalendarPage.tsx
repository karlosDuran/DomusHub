import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  MapPin,
  Palmtree,
  Plus,
  RefreshCw,
  Repeat,
  Sparkles,
  Trash2,
  Users,
  WifiOff
} from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, Profile } from '../api/client';
import {
  calendarApi,
  CalendarEvent,
  CalendarFeedItem,
  CalendarLayer,
  CalendarSchedule,
  EVENT_CATEGORY_LABELS,
  EventCategory,
  FreeSlotsResponse,
  LAYER_LABELS,
  SCHEDULE_CATEGORY_LABELS,
  ScheduleCategory
} from '../api/calendarMeals';
import { useAuth } from '../context/AuthContext';
import { useOffline } from '../context/OfflineContext';
import { loadCalendarCache, saveCalendarCache } from '../utils/offlineCalendarDb';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { ResponsiveSheet } from '../components/ui/ResponsiveSheet';
import { SegmentedTabs } from '../components/ui/SegmentedTabs';
import { Switch } from '../components/ui/Switch';

type ViewMode = 'day' | 'week' | 'month';

const INPUT_CLASS =
  'w-full min-h-[46px] px-3.5 rounded-xl border border-line-strong bg-subtle text-[16px] sm:text-[14.5px] text-ink placeholder:text-ink-subtle focus:border-ink';

const ALL_LAYERS: CalendarLayer[] = ['schedules', 'events', 'bills', 'task_cutoffs', 'maintenance'];
const SCHEDULE_CATEGORIES: ScheduleCategory[] = ['SCHOOL', 'WORK', 'SPORT', 'MEDICAL', 'OTHER'];
const EVENT_CATEGORIES: EventCategory[] = ['FAMILY', 'OUTING', 'MEDICAL', 'SCHOOL', 'BIRTHDAY', 'OTHER'];
const DOW_SHORT = [
  { num: 1, label: 'L' },
  { num: 2, label: 'M' },
  { num: 3, label: 'X' },
  { num: 4, label: 'J' },
  { num: 5, label: 'V' },
  { num: 6, label: 'S' },
  { num: 7, label: 'D' }
];

function todayMeridaIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Merida',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(iso: string, delta: number): string {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + delta);
  return toIsoDate(d);
}

function getMondayOf(iso: string): string {
  const d = parseIsoDate(iso);
  const dow = d.getDay(); // 0=Sun..6=Sat
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + diff);
  return toIsoDate(d);
}

function getMonthBounds(iso: string): { start: string; end: string; gridStart: string; gridEnd: string } {
  const d = parseIsoDate(iso);
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const gridStart = getMondayOf(toIsoDate(first));
  const lastDow = last.getDay();
  const extra = lastDow === 0 ? 0 : 7 - lastDow;
  const gridEnd = addDays(toIsoDate(last), extra);
  return { start: toIsoDate(first), end: toIsoDate(last), gridStart, gridEnd };
}

function formatDayLong(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  }).format(parseIsoDate(iso));
}

function formatDayShort(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  }).format(parseIsoDate(iso));
}

function formatMonthTitle(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    month: 'long',
    year: 'numeric'
  }).format(parseIsoDate(iso));
}

function formatDuration(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} ${h === 1 ? 'hora' : 'horas'}`;
  return `${h} h ${m} min`;
}

function layerBadgeClass(layer: CalendarLayer): string {
  switch (layer) {
    case 'events':
      return 'bg-accent text-accent-fg border border-accent';
    case 'bills':
      return 'bg-warning-soft text-warning border border-warning/20';
    case 'task_cutoffs':
      return 'bg-danger-soft text-danger border border-danger/20';
    case 'maintenance':
      return 'bg-success-soft text-success border border-success/20';
    default:
      return 'bg-subtle text-ink-muted border border-line';
  }
}

function toMeridaOffsetIso(dateIso: string, timeHm: string): string {
  // America/Merida has permanent UTC-06:00 (no DST since 2022)
  const cleanTime = timeHm.length === 5 ? `${timeHm}:00` : timeHm;
  return `${dateIso}T${cleanTime}-06:00`;
}

export function CalendarPage() {
  const { user } = useAuth();
  const { isOffline, isServerSleeping, retryConnection } = useOffline();

  const [view, setView] = useState<ViewMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'day' : 'week'
  );
  const [anchorDate, setAnchorDate] = useState<string>(todayMeridaIso);
  const [selectedMonthDay, setSelectedMonthDay] = useState<string>(todayMeridaIso);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [activeLayers, setActiveLayers] = useState<CalendarLayer[]>(ALL_LAYERS);

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [feed, setFeed] = useState<CalendarFeedItem[]>([]);
  const [schedules, setSchedules] = useState<CalendarSchedule[]>([]);
  const [eventsMap, setEventsMap] = useState<Record<number, CalendarEvent>>({});
  const [loading, setLoading] = useState(true);
  const [offlineSnapshot, setOfflineSnapshot] = useState(false);
  const [retrying, setRetrying] = useState(false);

  // Event Sheet State
  const [eventSheetOpen, setEventSheetOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evCategory, setEvCategory] = useState<EventCategory>('FAMILY');
  const [evDate, setEvDate] = useState(todayMeridaIso());
  const [evStartTime, setEvStartTime] = useState('18:00');
  const [evEndTime, setEvEndTime] = useState('20:00');
  const [evAllDay, setEvAllDay] = useState(false);
  const [evLocation, setEvLocation] = useState('');
  const [evAllFamily, setEvAllFamily] = useState(true);
  const [evParticipants, setEvParticipants] = useState<number[]>([]);
  const [evNotes, setEvNotes] = useState('');
  const [evSaving, setEvSaving] = useState(false);
  const [confirmDeleteEvent, setConfirmDeleteEvent] = useState(false);

  // Schedules Manager Sheet State
  const [schedulesSheetOpen, setSchedulesSheetOpen] = useState(false);
  const [scheduleFormOpen, setScheduleFormOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<CalendarSchedule | null>(null);
  const [scUserId, setScUserId] = useState<string>('');
  const [scTitle, setScTitle] = useState('');
  const [scCategory, setScCategory] = useState<ScheduleCategory>('SCHOOL');
  const [scDays, setScDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [scStartTime, setScStartTime] = useState('08:00');
  const [scEndTime, setScEndTime] = useState('14:00');
  const [scLocation, setScLocation] = useState('');
  const [scPaused, setScPaused] = useState(false);
  const [scNotes, setScNotes] = useState('');
  const [scSaving, setScSaving] = useState(false);
  const [confirmDeleteSchedule, setConfirmDeleteSchedule] = useState(false);

  // Free Slots Finder Sheet State
  const [freeSheetOpen, setFreeSheetOpen] = useState(false);
  const [freeDate, setFreeDate] = useState(todayMeridaIso());
  const [freeUserIds, setFreeUserIds] = useState<number[]>([]);
  const [freeMinMinutes, setFreeMinMinutes] = useState(60);
  const [freeWindowStart, setFreeWindowStart] = useState('08:00');
  const [freeWindowEnd, setFreeWindowEnd] = useState('22:00');
  const [freeResult, setFreeResult] = useState<FreeSlotsResponse | null>(null);
  const [freeLoading, setFreeLoading] = useState(false);

  const isReadOnlyOffline = offlineSnapshot || isOffline || isServerSleeping;
  const todayIso = todayMeridaIso();

  const visibleRange = useMemo(() => {
    if (view === 'day') {
      return { start: anchorDate, end: anchorDate };
    }
    if (view === 'week') {
      const mon = getMondayOf(anchorDate);
      return { start: mon, end: addDays(mon, 6) };
    }
    const mb = getMonthBounds(anchorDate);
    return { start: mb.gridStart, end: mb.gridEnd };
  }, [view, anchorDate]);

  const loadAll = useCallback(async () => {
    try {
      const [profs, feedItems, scheds, evs] = await Promise.all([
        api.getProfiles(),
        calendarApi.getFeed({
          start: visibleRange.start,
          end: visibleRange.end,
          layers: activeLayers,
          userId: selectedUserId
        }),
        calendarApi.listSchedules(),
        calendarApi.listEvents(visibleRange.start, visibleRange.end)
      ]);
      setProfiles(profs);
      setFeed(feedItems);
      setSchedules(scheds);
      const map: Record<number, CalendarEvent> = {};
      for (const e of evs) map[e.id] = e;
      setEventsMap(map);
      setOfflineSnapshot(false);
      await saveCalendarCache(feedItems, scheds, visibleRange.start, visibleRange.end);
    } catch (err) {
      if (err instanceof ApiError && err.isServerUnavailable) {
        setOfflineSnapshot(true);
        const cached = await loadCalendarCache();
        if (cached.feed.length > 0 || cached.schedules.length > 0) {
          setFeed(cached.feed);
          setSchedules(cached.schedules);
        }
      } else {
        toast.error(err instanceof Error ? err.message : 'No se pudo cargar el calendario.');
      }
    } finally {
      setLoading(false);
    }
  }, [visibleRange.start, visibleRange.end, activeLayers, selectedUserId]);

  // Fast initial offline hydration
  useEffect(() => {
    loadCalendarCache().then((cached) => {
      if (cached.feed.length > 0) {
        setFeed(cached.feed);
        setSchedules(cached.schedules);
        setLoading(false);
      }
    });
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRetryOnline = async () => {
    setRetrying(true);
    const ok = await retryConnection();
    await loadAll();
    setRetrying(false);
    if (ok) toast.success('Calendario sincronizado.');
  };

  const toggleLayer = (layer: CalendarLayer) => {
    setActiveLayers((prev) => {
      if (prev.includes(layer)) {
        if (prev.length === 1) return prev;
        return prev.filter((l) => l !== layer);
      }
      return [...prev, layer];
    });
  };

  const stepRange = (dir: -1 | 1) => {
    if (view === 'day') {
      setAnchorDate((d) => addDays(d, dir));
    } else if (view === 'week') {
      setAnchorDate((d) => addDays(d, dir * 7));
    } else {
      const d = parseIsoDate(anchorDate);
      d.setMonth(d.getMonth() + dir);
      d.setDate(1);
      const next = toIsoDate(d);
      setAnchorDate(next);
      setSelectedMonthDay(next);
    }
  };

  const goToday = () => {
    const t = todayMeridaIso();
    setAnchorDate(t);
    setSelectedMonthDay(t);
  };

  // Group feed items by date (with client-side filtering for offline snapshot safety)
  const itemsByDate = useMemo(() => {
    const map: Record<string, CalendarFeedItem[]> = {};
    for (const item of feed) {
      if (!activeLayers.includes(item.layer)) continue;
      if (selectedUserId && item.layer === 'schedules') {
        if (item.meta?.userId && Number(item.meta.userId) !== selectedUserId) continue;
      }
      if (!map[item.date]) map[item.date] = [];
      map[item.date].push(item);
    }
    return map;
  }, [feed, activeLayers, selectedUserId]);

  const weekDays = useMemo(() => {
    const mon = getMondayOf(anchorDate);
    return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  }, [anchorDate]);

  const monthGridDays = useMemo(() => {
    const { gridStart, gridEnd } = getMonthBounds(anchorDate);
    const days: string[] = [];
    let cur = gridStart;
    while (cur <= gridEnd) {
      days.push(cur);
      cur = addDays(cur, 1);
    }
    return days;
  }, [anchorDate]);

  // Event Form Handlers
  const openNewEvent = (prefillDate?: string, prefillStart?: string, prefillEnd?: string) => {
    if (isReadOnlyOffline) {
      toast.info('Crear eventos requiere conexión con CasaHub.');
      return;
    }
    setEditingEvent(null);
    setEvTitle('');
    setEvCategory('FAMILY');
    setEvDate(prefillDate || anchorDate);
    setEvStartTime(prefillStart || '18:00');
    setEvEndTime(prefillEnd || '20:00');
    setEvAllDay(false);
    setEvLocation('');
    setEvAllFamily(true);
    setEvParticipants(user ? [user.id] : []);
    setEvNotes('');
    setConfirmDeleteEvent(false);
    setEventSheetOpen(true);
  };

  const openEditEvent = (ev: CalendarEvent) => {
    if (isReadOnlyOffline) return;
    setEditingEvent(ev);
    setEvTitle(ev.title);
    setEvCategory(ev.category);
    // Extract Merida local date & HH:mm from ISO
    const startDt = new Date(ev.startAt);
    const endDt = new Date(ev.endAt);
    const dStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Merida',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(startDt);
    const tFmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Merida',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    setEvDate(dStr);
    setEvStartTime(tFmt.format(startDt));
    setEvEndTime(tFmt.format(endDt));
    setEvAllDay(ev.allDay);
    setEvLocation(ev.location || '');
    setEvAllFamily(ev.allFamily);
    setEvParticipants(ev.participantIds || []);
    setEvNotes(ev.notes || '');
    setConfirmDeleteEvent(false);
    setEventSheetOpen(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) {
      toast.error('Ingresa el título del evento.');
      return;
    }
    setEvSaving(true);
    try {
      const startAt = toMeridaOffsetIso(evDate, evAllDay ? '00:00' : evStartTime);
      const endAt = toMeridaOffsetIso(evDate, evAllDay ? '23:59' : evEndTime);
      const payload = {
        title: evTitle.trim(),
        category: evCategory,
        startAt,
        endAt,
        allDay: evAllDay,
        location: evLocation.trim() || null,
        allFamily: evAllFamily,
        participantIds: evAllFamily ? [] : evParticipants,
        notes: evNotes.trim() || null
      };
      if (editingEvent) {
        await calendarApi.updateEvent(editingEvent.id, payload);
        toast.success('Evento actualizado');
      } else {
        await calendarApi.createEvent(payload);
        toast.success('Evento agregado al calendario');
      }
      setEventSheetOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el evento.');
    } finally {
      setEvSaving(false);
    }
  };

  const handleDeleteEvent = async () => {
    if (!editingEvent) return;
    setEvSaving(true);
    try {
      await calendarApi.deleteEvent(editingEvent.id);
      toast.success('Evento eliminado');
      setEventSheetOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar el evento.');
    } finally {
      setEvSaving(false);
    }
  };

  // Schedule Form Handlers
  const openNewSchedule = () => {
    setEditingSchedule(null);
    setScUserId(String(selectedUserId || user?.id || profiles[0]?.id || ''));
    setScTitle('');
    setScCategory('SCHOOL');
    setScDays([1, 2, 3, 4, 5]);
    setScStartTime('07:30');
    setScEndTime('14:00');
    setScLocation('');
    setScPaused(false);
    setScNotes('');
    setConfirmDeleteSchedule(false);
    setScheduleFormOpen(true);
  };

  const openEditSchedule = (s: CalendarSchedule) => {
    setEditingSchedule(s);
    setScUserId(String(s.userId));
    setScTitle(s.title);
    setScCategory(s.category);
    setScDays(s.daysOfWeek);
    setScStartTime(s.startTime.slice(0, 5));
    setScEndTime(s.endTime.slice(0, 5));
    setScLocation(s.location || '');
    setScPaused(s.paused);
    setScNotes(s.notes || '');
    setConfirmDeleteSchedule(false);
    setScheduleFormOpen(true);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scTitle.trim() || !scUserId || scDays.length === 0) {
      toast.error('Completa persona, nombre y al menos un día.');
      return;
    }
    setScSaving(true);
    try {
      const payload = {
        userId: Number(scUserId),
        title: scTitle.trim(),
        category: scCategory,
        daysOfWeek: scDays,
        startTime: scStartTime,
        endTime: scEndTime,
        location: scLocation.trim() || null,
        paused: scPaused,
        notes: scNotes.trim() || null
      };
      if (editingSchedule) {
        await calendarApi.updateSchedule(editingSchedule.id, payload);
        toast.success('Horario fijo actualizado');
      } else {
        await calendarApi.createSchedule(payload);
        toast.success('Horario fijo agregado');
      }
      setScheduleFormOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el horario.');
    } finally {
      setScSaving(false);
    }
  };

  const handleTogglePauseSchedule = async (s: CalendarSchedule) => {
    if (isReadOnlyOffline) return;
    try {
      const updated = await calendarApi.togglePauseSchedule(s.id);
      toast.success(
        updated.paused
          ? `"${updated.title}" pausado por vacaciones`
          : `"${updated.title}" reactivado`
      );
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cambiar el estado.');
    }
  };

  const handleDeleteSchedule = async () => {
    if (!editingSchedule) return;
    setScSaving(true);
    try {
      await calendarApi.deleteSchedule(editingSchedule.id);
      toast.success('Horario eliminado');
      setScheduleFormOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar.');
    } finally {
      setScSaving(false);
    }
  };

  // Free Slots Search
  const runFreeSlots = useCallback(async () => {
    if (isReadOnlyOffline) return;
    setFreeLoading(true);
    try {
      const res = await calendarApi.findFreeSlots({
        date: freeDate,
        userIds: freeUserIds,
        minMinutes: freeMinMinutes,
        windowStart: freeWindowStart,
        windowEnd: freeWindowEnd
      });
      setFreeResult(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudieron calcular espacios libres.');
    } finally {
      setFreeLoading(false);
    }
  }, [freeDate, freeUserIds, freeMinMinutes, freeWindowStart, freeWindowEnd, isReadOnlyOffline]);

  useEffect(() => {
    if (freeSheetOpen) {
      runFreeSlots();
    }
  }, [freeSheetOpen, runFreeSlots]);

  const handleFeedItemClick = (item: CalendarFeedItem) => {
    if (isReadOnlyOffline) return;
    if (item.layer === 'events' && eventsMap[item.sourceId]) {
      openEditEvent(eventsMap[item.sourceId]);
    } else if (item.layer === 'schedules') {
      const sc = schedules.find((s) => s.id === item.sourceId);
      if (sc) {
        openEditSchedule(sc);
      }
    }
  };

  const renderFeedCard = (item: CalendarFeedItem, compact = false) => {
    const clickable =
      !isReadOnlyOffline && (item.layer === 'events' || item.layer === 'schedules');

    return (
      <div
        key={item.id}
        onClick={() => clickable && handleFeedItemClick(item)}
        className={`rounded-xl border border-line bg-surface ${
          compact ? 'p-3' : 'p-3.5 sm:p-4'
        } space-y-2 ${clickable ? 'hover:bg-subtle/70 transition-colors cursor-pointer' : ''}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${layerBadgeClass(
                  item.layer
                )}`}
              >
                {LAYER_LABELS[item.layer]}
              </span>
              <span className="text-[12px] font-semibold text-ink-muted tabular-nums">
                {item.allDay
                  ? 'Todo el día'
                  : item.endTime
                  ? `${item.startTime} – ${item.endTime}`
                  : item.startTime || ''}
              </span>
            </div>

            <div className="text-[14.5px] font-semibold text-ink leading-snug">{item.title}</div>
          </div>

          {item.participants.length > 0 && (
            <div className="flex -space-x-1.5 shrink-0">
              {item.participants.slice(0, 4).map((p) => (
                <Avatar
                  key={p.id}
                  initials={p.avatarInitials}
                  color={p.avatarColor}
                  size="xs"
                />
              ))}
            </div>
          )}
        </div>

        {(item.location || (item.allFamily && item.layer === 'events')) && (
          <div className="flex flex-wrap items-center gap-3 text-[12px] text-ink-muted">
            {item.allFamily && item.layer === 'events' && (
              <span className="inline-flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-ink-subtle" />
                Toda la familia
              </span>
            )}
            {item.location && (
              <span className="inline-flex items-center gap-1 truncate">
                <MapPin className="w-3.5 h-3.5 text-ink-subtle shrink-0" />
                {item.location}
              </span>
            )}
          </div>
        )}

        {!compact && item.notes && (
          <p className="text-[12.5px] text-ink-muted leading-relaxed">{item.notes}</p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.03em] text-ink">
            Calendario Familiar
          </h1>
          <p className="text-[14px] text-ink-muted mt-0.5">
            Horarios fijos, salidas, recibos y espacios libres de los 7.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setFreeDate(view === 'month' ? selectedMonthDay : anchorDate);
              setFreeSheetOpen(true);
            }}
          >
            <Sparkles className="w-4 h-4" />
            <span>Espacios libres</span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setSchedulesSheetOpen(true)}
          >
            <Repeat className="w-4 h-4" />
            <span>Horarios fijos</span>
          </Button>
          <Button type="button" size="sm" onClick={() => openNewEvent()}>
            <Plus className="w-4 h-4" />
            <span>Evento</span>
          </Button>
        </div>
      </div>

      {/* Offline Banner */}
      {isReadOnlyOffline && (
        <div className="surface-card rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-warning/30">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-warning-soft text-warning flex items-center justify-center shrink-0">
              <WifiOff className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-ink">
                Agenda offline — mostrando última sincronización
              </div>
              <div className="text-[12px] text-ink-muted">
                Conéctate a CasaHub para crear o editar eventos y horarios.
              </div>
            </div>
          </div>
          <Button type="button" variant="secondary" size="sm" loading={retrying} onClick={handleRetryOnline}>
            {!retrying && <RefreshCw className="w-3.5 h-3.5" />}
            <span>Reintentar</span>
          </Button>
        </div>
      )}

      {/* Controls Bar: View Tabs + Date Stepper */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SegmentedTabs
          value={view}
          onValueChange={setView}
          layoutId="calendar-view-tabs"
          className="sm:w-72"
          options={[
            { value: 'day', label: 'Día' },
            { value: 'week', label: 'Semana' },
            { value: 'month', label: 'Mes' }
          ]}
        />

        <div className="flex items-center justify-between sm:justify-end gap-2">
          <button
            type="button"
            onClick={() => stepRange(-1)}
            aria-label="Anterior"
            className="pressable w-10 h-10 rounded-xl bg-surface border border-line flex items-center justify-center text-ink hover:bg-subtle cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={goToday}
            className="pressable min-h-[40px] px-3.5 rounded-xl bg-surface border border-line text-[13.5px] font-semibold text-ink hover:bg-subtle capitalize cursor-pointer"
          >
            {view === 'day'
              ? formatDayShort(anchorDate)
              : view === 'week'
              ? `${formatDayShort(weekDays[0])} – ${formatDayShort(weekDays[6])}`
              : formatMonthTitle(anchorDate)}
          </button>

          <button
            type="button"
            onClick={() => stepRange(1)}
            aria-label="Siguiente"
            className="pressable w-10 h-10 rounded-xl bg-surface border border-line flex items-center justify-center text-ink hover:bg-subtle cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Member Filter Strip (All 7 + Todos) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        <button
          type="button"
          onClick={() => setSelectedUserId(null)}
          className={`pressable shrink-0 min-h-[40px] px-3.5 rounded-xl text-[13px] font-semibold border transition-colors cursor-pointer ${
            selectedUserId === null
              ? 'bg-accent text-accent-fg border-accent'
              : 'bg-surface text-ink-muted border-line hover:text-ink hover:bg-subtle'
          }`}
        >
          Todos ({profiles.length || 7})
        </button>

        {profiles.map((p) => {
          const active = selectedUserId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedUserId(active ? null : p.id)}
              className={`pressable shrink-0 min-h-[40px] pl-1.5 pr-3 rounded-xl text-[13px] font-medium border flex items-center gap-2 transition-colors cursor-pointer ${
                active
                  ? 'bg-accent text-accent-fg border-accent font-semibold'
                  : 'bg-surface text-ink-muted border-line hover:text-ink hover:bg-subtle'
              }`}
            >
              <Avatar initials={p.avatarInitials} color={p.avatarColor} size="xs" />
              <span>{p.name.split(' ')[0]}</span>
            </button>
          );
        })}
      </div>

      {/* Layer Toggles */}
      <div className="flex flex-wrap items-center gap-1.5">
        {ALL_LAYERS.map((layer) => {
          const active = activeLayers.includes(layer);
          return (
            <button
              key={layer}
              type="button"
              onClick={() => toggleLayer(layer)}
              className={`pressable min-h-[32px] px-2.5 rounded-lg text-[12px] font-medium border transition-colors cursor-pointer ${
                active
                  ? 'bg-subtle text-ink border-line-strong'
                  : 'bg-transparent text-ink-subtle border-line opacity-60 hover:opacity-100'
              }`}
            >
              {LAYER_LABELS[layer]}
            </button>
          );
        })}
      </div>

      {/* Main Calendar Canvas */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface-card rounded-2xl h-24 animate-pulse bg-subtle/60" />
          ))}
        </div>
      ) : view === 'day' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-ink capitalize">
              {formatDayLong(anchorDate)}
              {anchorDate === todayIso && (
                <span className="ml-2 text-[12px] font-semibold px-2 py-0.5 rounded-md bg-subtle border border-line text-ink-muted">
                  Hoy
                </span>
              )}
            </h2>
            <span className="text-[12.5px] text-ink-muted tabular-nums">
              {(itemsByDate[anchorDate] || []).length} actividades
            </span>
          </div>

          {(itemsByDate[anchorDate] || []).length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center space-y-2.5">
              <div className="w-11 h-11 mx-auto rounded-xl bg-subtle border border-line flex items-center justify-center text-ink-muted">
                <CalendarIcon className="w-5 h-5" />
              </div>
              <div className="text-[15px] font-semibold text-ink">Día libre</div>
              <p className="text-[13px] text-ink-muted max-w-sm mx-auto">
                No hay horarios, salidas ni vencimientos programados para esta fecha.
              </p>
              {!isReadOnlyOffline && (
                <div className="pt-1">
                  <Button type="button" size="sm" onClick={() => openNewEvent(anchorDate)}>
                    <Plus className="w-4 h-4" />
                    <span>Agregar evento</span>
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {(itemsByDate[anchorDate] || []).map((item) => renderFeedCard(item))}
            </div>
          )}
        </div>
      ) : view === 'week' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {weekDays.map((dayIso) => {
            const list = itemsByDate[dayIso] || [];
            const isToday = dayIso === todayIso;
            return (
              <section
                key={dayIso}
                className={`surface-card rounded-2xl p-3.5 flex flex-col gap-2.5 ${
                  isToday ? 'ring-1 ring-ink/30' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-line">
                  <button
                    type="button"
                    onClick={() => {
                      setAnchorDate(dayIso);
                      setView('day');
                    }}
                    className="text-left cursor-pointer hover:underline"
                  >
                    <div className="text-[14px] font-semibold text-ink capitalize">
                      {formatDayShort(dayIso)}
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5">
                    {isToday && (
                      <span className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded bg-accent text-accent-fg">
                        Hoy
                      </span>
                    )}
                    {!isReadOnlyOffline && (
                      <button
                        type="button"
                        onClick={() => openNewEvent(dayIso)}
                        aria-label={`Nuevo evento el ${dayIso}`}
                        className="pressable w-7 h-7 rounded-lg flex items-center justify-center text-ink-subtle hover:bg-subtle hover:text-ink cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {list.length === 0 ? (
                  <p className="text-[12.5px] text-ink-subtle py-3 text-center">Sin pendientes</p>
                ) : (
                  <div className="space-y-2">
                    {list.map((item) => renderFeedCard(item, true))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Month Grid */}
          <div className="surface-card rounded-2xl p-3 sm:p-4 overflow-hidden">
            <div className="grid grid-cols-7 gap-1 mb-2 text-center">
              {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => (
                <div key={d} className="text-[11.5px] font-semibold text-ink-subtle py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {monthGridDays.map((dayIso) => {
                const inMonth = dayIso.slice(0, 7) === anchorDate.slice(0, 7);
                const list = itemsByDate[dayIso] || [];
                const isSelected = dayIso === selectedMonthDay;
                const isToday = dayIso === todayIso;
                const dayNum = Number(dayIso.slice(8, 10));

                return (
                  <button
                    key={dayIso}
                    type="button"
                    onClick={() => setSelectedMonthDay(dayIso)}
                    className={`pressable min-h-[64px] sm:min-h-[82px] p-1.5 rounded-xl border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-subtle border-ink'
                        : 'bg-surface/60 border-line hover:bg-subtle/60'
                    } ${!inMonth ? 'opacity-40' : ''}`}
                  >
                    <span
                      className={`w-6 h-6 rounded-lg text-[12px] font-semibold tabular-nums flex items-center justify-center ${
                        isToday ? 'bg-accent text-accent-fg' : 'text-ink'
                      }`}
                    >
                      {dayNum}
                    </span>

                    {list.length > 0 && (
                      <div className="space-y-0.5 w-full">
                        <div className="hidden sm:block text-[10.5px] font-medium text-ink-muted truncate">
                          {list[0].title}
                        </div>
                        <div className="flex items-center gap-1">
                          {list.slice(0, 3).map((it) => (
                            <span
                              key={it.id}
                              className={`w-1.5 h-1.5 rounded-full ${
                                it.layer === 'events'
                                  ? 'bg-ink'
                                  : it.layer === 'bills'
                                  ? 'bg-warning'
                                  : it.layer === 'task_cutoffs'
                                  ? 'bg-danger'
                                  : 'bg-ink-subtle'
                              }`}
                            />
                          ))}
                          {list.length > 3 && (
                            <span className="text-[10px] text-ink-subtle tabular-nums">
                              +{list.length - 3}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Month Day Detail */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-ink capitalize">
                {formatDayLong(selectedMonthDay)}
              </h2>
              {!isReadOnlyOffline && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => openNewEvent(selectedMonthDay)}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Evento aquí</span>
                </Button>
              )}
            </div>

            {(itemsByDate[selectedMonthDay] || []).length === 0 ? (
              <div className="surface-card rounded-2xl p-5 text-center text-[13px] text-ink-muted">
                Sin actividades registradas este día.
              </div>
            ) : (
              <div className="space-y-2">
                {(itemsByDate[selectedMonthDay] || []).map((item) => renderFeedCard(item))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Event Create / Edit Sheet */}
      <ResponsiveSheet
        open={eventSheetOpen}
        onOpenChange={setEventSheetOpen}
        size="lg"
        title={editingEvent ? 'Editar evento' : 'Nuevo evento o salida'}
        description="Visible en el calendario compartido de CasaHub"
      >
        <form onSubmit={handleSaveEvent} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Título *</label>
              <input
                type="text"
                required
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder="Ej. Cena en casa de los abuelos / Cita dentista"
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Categoría</label>
              <select
                value={evCategory}
                onChange={(e) => setEvCategory(e.target.value as EventCategory)}
                className={INPUT_CLASS}
              >
                {EVENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {EVENT_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Fecha *</label>
              <input
                type="date"
                required
                value={evDate}
                onChange={(e) => setEvDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2 flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-subtle border border-line">
              <span className="text-[13.5px] font-medium text-ink">Evento de todo el día</span>
              <Switch checked={evAllDay} onCheckedChange={setEvAllDay} />
            </div>

            {!evAllDay && (
              <>
                <div className="space-y-1.5">
                  <label className="text-[13px] font-medium text-ink-muted">Inicio</label>
                  <input
                    type="time"
                    required
                    value={evStartTime}
                    onChange={(e) => setEvStartTime(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[13px] font-medium text-ink-muted">Fin</label>
                  <input
                    type="time"
                    required
                    value={evEndTime}
                    onChange={(e) => setEvEndTime(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Lugar (opcional)</label>
              <input
                type="text"
                value={evLocation}
                onChange={(e) => setEvLocation(e.target.value)}
                placeholder="Ej. Altabrisa, Centro, Clínica..."
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2 space-y-2.5">
              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-subtle border border-line">
                <div>
                  <div className="text-[13.5px] font-semibold text-ink">Toda la familia (los 7)</div>
                  <div className="text-[12px] text-ink-muted">
                    Desactívalo para elegir solo quiénes asisten
                  </div>
                </div>
                <Switch checked={evAllFamily} onCheckedChange={setEvAllFamily} />
              </div>

              {!evAllFamily && (
                <div className="flex flex-wrap gap-2">
                  {profiles.map((p) => {
                    const selected = evParticipants.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          setEvParticipants((prev) =>
                            selected ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                          )
                        }
                        className={`pressable min-h-[38px] pl-1.5 pr-3 rounded-xl border text-[13px] font-medium flex items-center gap-2 cursor-pointer ${
                          selected
                            ? 'bg-accent text-accent-fg border-accent'
                            : 'bg-surface text-ink-muted border-line'
                        }`}
                      >
                        <Avatar initials={p.avatarInitials} color={p.avatarColor} size="xs" />
                        <span>{p.name.split(' ')[0]}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Notas</label>
              <textarea
                rows={2}
                value={evNotes}
                onChange={(e) => setEvNotes(e.target.value)}
                placeholder="Detalles, quién lleva coche, qué llevar..."
                className={`${INPUT_CLASS} py-2.5 min-h-[72px]`}
              />
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-2">
            {editingEvent ? (
              confirmDeleteEvent ? (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    loading={evSaving}
                    onClick={handleDeleteEvent}
                  >
                    Confirmar eliminar
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmDeleteEvent(false)}
                  >
                    Cancelar
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmDeleteEvent(true)}
                  className="text-danger hover:text-danger"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Eliminar</span>
                </Button>
              )
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEventSheetOpen(false)}
                className="flex-1 sm:flex-initial"
              >
                Cancelar
              </Button>
              <Button type="submit" loading={evSaving} className="flex-1 sm:flex-initial">
                {editingEvent ? 'Guardar cambios' : 'Crear evento'}
              </Button>
            </div>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Fixed Schedules Manager Sheet */}
      <ResponsiveSheet
        open={schedulesSheetOpen}
        onOpenChange={setSchedulesSheetOpen}
        size="xl"
        title="Horarios fijos de la familia"
        description="Escuela, trabajo y entrenamientos. Activa 'Vacaciones' para pausarlos sin borrarlos."
      >
        <div className="space-y-4">
          {!isReadOnlyOffline && (
            <Button type="button" size="md" onClick={openNewSchedule} className="w-full sm:w-auto">
              <Plus className="w-4 h-4" />
              <span>Nuevo horario fijo</span>
            </Button>
          )}

          {schedules.length === 0 ? (
            <div className="rounded-2xl border border-line bg-subtle p-6 text-center text-[13.5px] text-ink-muted">
              Aún no hay horarios fijos registrados. Agrega clases, trabajo o actividades semanales.
            </div>
          ) : (
            <div className="space-y-2.5">
              {schedules.map((s) => (
                <div
                  key={s.id}
                  className={`rounded-2xl border border-line bg-subtle p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    s.paused ? 'opacity-65' : ''
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {s.user && (
                      <Avatar
                        initials={s.user.avatarInitials}
                        color={s.user.avatarColor}
                        size="sm"
                      />
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[14.5px] font-semibold text-ink">{s.title}</span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-surface border border-line text-ink-muted">
                          {SCHEDULE_CATEGORY_LABELS[s.category]}
                        </span>
                        {s.paused && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-warning-soft text-warning">
                            <Palmtree className="w-3 h-3" />
                            En pausa
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-ink-muted tabular-nums">
                        <span>{s.user?.name}</span>
                        <span>·</span>
                        <span>
                          {s.startTime.slice(0, 5)} – {s.endTime.slice(0, 5)}
                        </span>
                        <span>·</span>
                        <span>
                          {s.daysOfWeek
                            .map((d) => DOW_SHORT.find((x) => x.num === d)?.label)
                            .filter(Boolean)
                            .join(' ')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {!isReadOnlyOffline && (
                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <label className="flex items-center gap-2 text-[12px] font-medium text-ink-muted cursor-pointer">
                        <span>Vacaciones</span>
                        <Switch
                          checked={s.paused}
                          onCheckedChange={() => handleTogglePauseSchedule(s)}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => openEditSchedule(s)}
                        aria-label={`Editar ${s.title}`}
                        className="pressable w-9 h-9 rounded-xl bg-surface border border-line flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </ResponsiveSheet>

      {/* Create / Edit Fixed Schedule Sheet */}
      <ResponsiveSheet
        open={scheduleFormOpen}
        onOpenChange={setScheduleFormOpen}
        size="lg"
        title={editingSchedule ? 'Editar horario fijo' : 'Nuevo horario fijo'}
      >
        <form onSubmit={handleSaveSchedule} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Integrante *</label>
              <select
                required
                value={scUserId}
                onChange={(e) => setScUserId(e.target.value)}
                className={INPUT_CLASS}
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Categoría</label>
              <select
                value={scCategory}
                onChange={(e) => setScCategory(e.target.value as ScheduleCategory)}
                className={INPUT_CLASS}
              >
                {SCHEDULE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {SCHEDULE_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Actividad *</label>
              <input
                type="text"
                required
                value={scTitle}
                onChange={(e) => setScTitle(e.target.value)}
                placeholder="Ej. Universidad / Natación / Oficina"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Días de la semana *</label>
              <div className="grid grid-cols-7 gap-1.5">
                {DOW_SHORT.map(({ num, label }) => {
                  const active = scDays.includes(num);
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() =>
                        setScDays((prev) =>
                          active ? prev.filter((d) => d !== num) : [...prev, num].sort()
                        )
                      }
                      className={`pressable min-h-[42px] rounded-xl text-[13px] font-semibold border cursor-pointer ${
                        active
                          ? 'bg-accent text-accent-fg border-accent'
                          : 'bg-subtle text-ink-muted border-line'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Hora inicio *</label>
              <input
                type="time"
                required
                value={scStartTime}
                onChange={(e) => setScStartTime(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Hora fin *</label>
              <input
                type="time"
                required
                value={scEndTime}
                onChange={(e) => setScEndTime(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Lugar (opcional)</label>
              <input
                type="text"
                value={scLocation}
                onChange={(e) => setScLocation(e.target.value)}
                placeholder="Campus, gimnasio, oficina..."
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-subtle border border-line">
            <div>
              <div className="text-[13.5px] font-semibold text-ink">Pausar por vacaciones</div>
              <div className="text-[12px] text-ink-muted">
                No aparece en el calendario ni bloquea espacios libres
              </div>
            </div>
            <Switch checked={scPaused} onCheckedChange={setScPaused} />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-2">
            {editingSchedule ? (
              confirmDeleteSchedule ? (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    loading={scSaving}
                    onClick={handleDeleteSchedule}
                  >
                    Confirmar eliminar
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmDeleteSchedule(false)}
                  >
                    Cancelar
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmDeleteSchedule(true)}
                  className="text-danger hover:text-danger"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Eliminar</span>
                </Button>
              )
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setScheduleFormOpen(false)}
                className="flex-1 sm:flex-initial"
              >
                Cancelar
              </Button>
              <Button type="submit" loading={scSaving} className="flex-1 sm:flex-initial">
                {editingSchedule ? 'Guardar horario' : 'Agregar horario'}
              </Button>
            </div>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Free Slots Finder Sheet */}
      <ResponsiveSheet
        open={freeSheetOpen}
        onOpenChange={setFreeSheetOpen}
        size="lg"
        title="Buscar espacios libres en común"
        description="Encuentra horarios donde coinciden libres todos los seleccionados"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Fecha</label>
              <input
                type="date"
                value={freeDate}
                onChange={(e) => setFreeDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Duración mínima</label>
              <select
                value={freeMinMinutes}
                onChange={(e) => setFreeMinMinutes(Number(e.target.value))}
                className={INPUT_CLASS}
              >
                <option value={30}>30 minutos</option>
                <option value={60}>1 hora</option>
                <option value={90}>1 hora 30 min</option>
                <option value={120}>2 horas</option>
                <option value={180}>3 horas</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Desde</label>
              <input
                type="time"
                value={freeWindowStart}
                onChange={(e) => setFreeWindowStart(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Hasta</label>
              <input
                type="time"
                value={freeWindowEnd}
                onChange={(e) => setFreeWindowEnd(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-ink-muted">
                Participantes ({freeUserIds.length === 0 ? 'Todos los 7' : freeUserIds.length})
              </span>
              {freeUserIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setFreeUserIds([])}
                  className="text-[12px] font-semibold text-ink-muted hover:text-ink underline cursor-pointer"
                >
                  Seleccionar todos
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {profiles.map((p) => {
                const selected = freeUserIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setFreeUserIds((prev) =>
                        selected ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                      )
                    }
                    className={`pressable min-h-[36px] pl-1.5 pr-3 rounded-xl border text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer ${
                      selected
                        ? 'bg-accent text-accent-fg border-accent'
                        : 'bg-subtle text-ink-muted border-line'
                    }`}
                  >
                    <Avatar initials={p.avatarInitials} color={p.avatarColor} size="xs" />
                    <span>{p.name.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <div className="text-[13px] font-semibold text-ink">Ventanas disponibles</div>
            {freeLoading ? (
              <div className="h-20 rounded-xl bg-subtle animate-pulse" />
            ) : !freeResult || freeResult.slots.length === 0 ? (
              <div className="rounded-xl border border-line bg-subtle p-4 text-[13px] text-ink-muted text-center">
                No hay ventanas libres de al menos {formatDuration(freeMinMinutes)} ese día.
              </div>
            ) : (
              <div className="space-y-2">
                {freeResult.slots.map((slot) => (
                  <div
                    key={`${slot.startTime}-${slot.endTime}`}
                    className="rounded-xl border border-line bg-subtle px-3.5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Clock className="w-4 h-4 text-ink-muted shrink-0" />
                      <div>
                        <div className="text-[14.5px] font-semibold text-ink tabular-nums">
                          {slot.startTime} – {slot.endTime}
                        </div>
                        <div className="text-[12px] text-ink-muted">
                          {formatDuration(slot.durationMinutes)} disponibles
                        </div>
                      </div>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setFreeSheetOpen(false);
                        openNewEvent(freeDate, slot.startTime, slot.endTime);
                      }}
                    >
                      Agendar aquí
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </ResponsiveSheet>
    </div>
  );
}
