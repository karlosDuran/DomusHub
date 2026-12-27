import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Plus,
  Search,
  ShoppingCart,
  Sparkles,
  Trash2,
  Users,
  UtensilsCrossed,
  X
} from 'lucide-react';
import { toast } from 'sonner';
import { api, Profile } from '../api/client';
import { inventoryApi, Product } from '../api/inventory';
import {
  DayPlan,
  MEAL_TYPE_LABELS,
  mealsApi,
  MealSlot,
  MealType,
  Recipe,
  SyncShoppingResponse,
  WeekPlan
} from '../api/calendarMeals';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { ResponsiveSheet } from '../components/ui/ResponsiveSheet';
import { SegmentedTabs } from '../components/ui/SegmentedTabs';

type MealsTab = 'week' | 'recipes';

interface DraftIngredient {
  key: string;
  productId: string;
  name: string;
  quantity: string;
  unit: string;
  notes: string;
}

const INPUT_CLASS =
  'w-full min-h-[46px] px-3.5 rounded-xl border border-line-strong bg-subtle text-[16px] sm:text-[14.5px] text-ink placeholder:text-ink-subtle focus:border-ink';

const MEAL_TYPES: MealType[] = ['BREAKFAST', 'LUNCH', 'DINNER'];
const UNITS = ['pzas', 'kg', 'g', 'L', 'ml', 'paq', 'latas', 'tazas', 'cdas'];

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
  const dow = d.getDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + diff);
  return toIsoDate(d);
}

function formatDayShort(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  }).format(parseIsoDate(iso));
}

function formatWeekdayOnly(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', { weekday: 'short' })
    .format(parseIsoDate(iso))
    .replace('.', '');
}

function formatQty(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/\.?0+$/, '');
}

function getSlotFromDay(day: DayPlan, type: MealType): MealSlot | null {
  if (type === 'BREAKFAST') return day.breakfast;
  if (type === 'LUNCH') return day.lunch;
  return day.dinner;
}

function newDraftIngredient(): DraftIngredient {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    productId: '',
    name: '',
    quantity: '1',
    unit: 'pzas',
    notes: ''
  };
}

export function MealsPage() {
  const navigate = useNavigate();

  const [tab, setTab] = useState<MealsTab>('week');
  const [mondayIso, setMondayIso] = useState<string>(() => getMondayOf(todayMeridaIso()));
  const [selectedDayIso, setSelectedDayIso] = useState<string>(todayMeridaIso);

  const [weekPlan, setWeekPlan] = useState<WeekPlan | null>(null);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  // Recipe filters
  const [recipeSearch, setRecipeSearch] = useState('');
  const [cookableOnly, setCookableOnly] = useState(false);

  // Slot Assignment Sheet
  const [slotSheetOpen, setSlotSheetOpen] = useState(false);
  const [slotDate, setSlotDate] = useState(todayMeridaIso());
  const [slotType, setSlotType] = useState<MealType>('LUNCH');
  const [slotMode, setSlotMode] = useState<'recipe' | 'custom'>('recipe');
  const [slotRecipeId, setSlotRecipeId] = useState<number | null>(null);
  const [slotRecipeQuery, setSlotRecipeQuery] = useState('');
  const [slotCustomTitle, setSlotCustomTitle] = useState('');
  const [slotCookId, setSlotCookId] = useState<number | null>(null);
  const [slotServings, setSlotServings] = useState('7');
  const [slotNotes, setSlotNotes] = useState('');
  const [slotHasExisting, setSlotHasExisting] = useState(false);
  const [slotSaving, setSlotSaving] = useState(false);

  // Sync Shopping Preview Sheet
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncApplying, setSyncApplying] = useState(false);
  const [syncPreview, setSyncPreview] = useState<SyncShoppingResponse | null>(null);

  // Recipe Create / Edit Sheet
  const [recipeSheetOpen, setRecipeSheetOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [rName, setRName] = useState('');
  const [rDesc, setRDesc] = useState('');
  const [rServings, setRServings] = useState('7');
  const [rPrepMinutes, setRPrepMinutes] = useState('');
  const [rTags, setRTags] = useState('');
  const [rInstructions, setRInstructions] = useState('');
  const [rIngredients, setRIngredients] = useState<DraftIngredient[]>([newDraftIngredient()]);
  const [rSaving, setRSaving] = useState(false);
  const [confirmDeleteRecipe, setConfirmDeleteRecipe] = useState(false);

  const todayIso = todayMeridaIso();

  const loadData = useCallback(async () => {
    try {
      const [wp, recs, prods, profs] = await Promise.all([
        mealsApi.getWeekPlan(mondayIso),
        mealsApi.listRecipes(),
        inventoryApi.list({}),
        api.getProfiles()
      ]);
      setWeekPlan(wp);
      setRecipes(recs);
      setProducts(prods);
      setProfiles(profs);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cargar el menú y recetario.');
    } finally {
      setLoading(false);
    }
  }, [mondayIso]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Keep mobile selectedDayIso inside current week
  useEffect(() => {
    const sunday = addDays(mondayIso, 6);
    if (selectedDayIso < mondayIso || selectedDayIso > sunday) {
      const t = todayMeridaIso();
      setSelectedDayIso(t >= mondayIso && t <= sunday ? t : mondayIso);
    }
  }, [mondayIso, selectedDayIso]);

  const stepWeek = (dir: -1 | 1) => {
    setMondayIso((m) => addDays(m, dir * 7));
  };

  const goThisWeek = () => {
    const t = todayMeridaIso();
    setMondayIso(getMondayOf(t));
    setSelectedDayIso(t);
  };

  const filteredRecipes = useMemo(() => {
    const q = recipeSearch.trim().toLowerCase();
    return recipes.filter((r) => {
      if (cookableOnly && !r.canCookNow) return false;
      if (!q) return true;
      if (r.name.toLowerCase().includes(q)) return true;
      if (r.tags?.toLowerCase().includes(q)) return true;
      return r.ingredients.some((i) => i.name.toLowerCase().includes(q));
    });
  }, [recipes, recipeSearch, cookableOnly]);

  const cookableCount = useMemo(
    () => recipes.filter((r) => r.canCookNow).length,
    [recipes]
  );

  const slotFilteredRecipes = useMemo(() => {
    const q = slotRecipeQuery.trim().toLowerCase();
    if (!q) return recipes;
    return recipes.filter(
      (r) => r.name.toLowerCase().includes(q) || r.tags?.toLowerCase().includes(q)
    );
  }, [recipes, slotRecipeQuery]);

  // Open Slot Assignment Sheet
  const openSlotSheet = (
    date: string,
    mealType: MealType,
    existing: MealSlot | null,
    prefillRecipe?: Recipe
  ) => {
    setSlotDate(date);
    setSlotType(mealType);
    setSlotRecipeQuery('');
    setSlotHasExisting(Boolean(existing));

    if (prefillRecipe) {
      setSlotMode('recipe');
      setSlotRecipeId(prefillRecipe.id);
      setSlotCustomTitle('');
      setSlotCookId(existing?.cook?.id ?? null);
      setSlotServings(String(prefillRecipe.servings || 7));
      setSlotNotes(existing?.notes || '');
    } else if (existing) {
      if (existing.recipeId) {
        setSlotMode('recipe');
        setSlotRecipeId(existing.recipeId);
        setSlotCustomTitle('');
      } else {
        setSlotMode('custom');
        setSlotRecipeId(null);
        setSlotCustomTitle(existing.customTitle || '');
      }
      setSlotCookId(existing.cook?.id ?? null);
      setSlotServings(String(existing.servings || 7));
      setSlotNotes(existing.notes || '');
    } else {
      setSlotMode(recipes.length > 0 ? 'recipe' : 'custom');
      setSlotRecipeId(null);
      setSlotCustomTitle('');
      setSlotCookId(null);
      setSlotServings('7');
      setSlotNotes('');
    }
    setSlotSheetOpen(true);
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (slotMode === 'recipe' && !slotRecipeId) {
      toast.error('Selecciona una receta o cambia a texto libre.');
      return;
    }
    if (slotMode === 'custom' && !slotCustomTitle.trim()) {
      toast.error('Escribe el nombre del platillo.');
      return;
    }
    setSlotSaving(true);
    try {
      const updated = await mealsApi.saveWeekPlan(mondayIso, [
        {
          planDate: slotDate,
          mealType: slotType,
          recipeId: slotMode === 'recipe' ? slotRecipeId : null,
          customTitle: slotMode === 'custom' ? slotCustomTitle.trim() : null,
          cookUserId: slotCookId,
          servings: Math.max(1, Math.min(50, Number(slotServings) || 7)),
          notes: slotNotes.trim() || null
        }
      ]);
      setWeekPlan(updated);
      setSlotSheetOpen(false);
      toast.success('Menú actualizado');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar en el menú.');
    } finally {
      setSlotSaving(false);
    }
  };

  const handleClearSlot = async () => {
    setSlotSaving(true);
    try {
      const updated = await mealsApi.saveWeekPlan(mondayIso, [
        {
          planDate: slotDate,
          mealType: slotType,
          recipeId: null,
          customTitle: null
        }
      ]);
      setWeekPlan(updated);
      setSlotSheetOpen(false);
      toast.success('Platillo quitado del menú');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo quitar el platillo.');
    } finally {
      setSlotSaving(false);
    }
  };

  // Sync Shopping Preview & Apply
  const openSyncShopping = async () => {
    setSyncOpen(true);
    setSyncLoading(true);
    setSyncPreview(null);
    try {
      const preview = await mealsApi.syncShopping(mondayIso, false);
      setSyncPreview(preview);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo calcular faltantes.');
      setSyncOpen(false);
    } finally {
      setSyncLoading(false);
    }
  };

  const handleApplySyncShopping = async () => {
    setSyncApplying(true);
    try {
      const res = await mealsApi.syncShopping(mondayIso, true);
      setSyncPreview(res);
      const totalChanged = res.addedCount + res.updatedCount;
      if (totalChanged > 0) {
        toast.success(
          `Enviados a Lista de Compras (${res.addedCount} nuevos, ${res.updatedCount} actualizados)`
        );
      } else {
        toast.info('Todos los faltantes ya estaban en la Lista de Compras.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo sincronizar la lista.');
    } finally {
      setSyncApplying(false);
    }
  };

  // Recipe Sheet Helpers
  const openNewRecipe = () => {
    setEditingRecipe(null);
    setRName('');
    setRDesc('');
    setRServings('7');
    setRPrepMinutes('40');
    setRTags('');
    setRInstructions('');
    setRIngredients([newDraftIngredient()]);
    setConfirmDeleteRecipe(false);
    setRecipeSheetOpen(true);
  };

  const openEditRecipe = (r: Recipe) => {
    setEditingRecipe(r);
    setRName(r.name);
    setRDesc(r.description || '');
    setRServings(String(r.servings));
    setRPrepMinutes(r.prepMinutes != null ? String(r.prepMinutes) : '');
    setRTags(r.tags || '');
    setRInstructions(r.instructions || '');
    setRIngredients(
      r.ingredients.length > 0
        ? r.ingredients.map((ing) => ({
            key: `ing-${ing.id}`,
            productId: ing.productId ? String(ing.productId) : '',
            name: ing.name,
            quantity: String(ing.quantity),
            unit: ing.unit || 'pzas',
            notes: ing.notes || ''
          }))
        : [newDraftIngredient()]
    );
    setConfirmDeleteRecipe(false);
    setRecipeSheetOpen(true);
  };

  const updateDraftIngredient = (
    key: string,
    patch: Partial<DraftIngredient>
  ) => {
    setRIngredients((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row))
    );
  };

  const handleSelectProductForIngredient = (key: string, productIdStr: string) => {
    if (!productIdStr) {
      updateDraftIngredient(key, { productId: '' });
      return;
    }
    const prod = products.find((p) => String(p.id) === productIdStr);
    if (prod) {
      updateDraftIngredient(key, {
        productId: productIdStr,
        name: prod.name,
        unit: prod.unit || 'pzas'
      });
    }
  };

  const handleSaveRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rName.trim()) {
      toast.error('Ingresa el nombre de la receta.');
      return;
    }

    const validIngredients = rIngredients
      .filter((row) => row.name.trim())
      .map((row) => ({
        productId: row.productId ? Number(row.productId) : null,
        name: row.name.trim(),
        quantity: Math.max(0.01, Number(row.quantity) || 1),
        unit: row.unit.trim() || 'pzas',
        notes: row.notes.trim() || null
      }));

    setRSaving(true);
    try {
      const payload = {
        name: rName.trim(),
        description: rDesc.trim() || null,
        servings: Math.max(1, Math.min(50, Number(rServings) || 7)),
        prepMinutes: rPrepMinutes.trim() ? Math.max(0, Number(rPrepMinutes)) : null,
        tags: rTags.trim() || null,
        instructions: rInstructions.trim() || null,
        ingredients: validIngredients
      };
      if (editingRecipe) {
        await mealsApi.updateRecipe(editingRecipe.id, payload);
        toast.success('Receta actualizada');
      } else {
        await mealsApi.createRecipe(payload);
        toast.success('Receta guardada en el recetario');
      }
      setRecipeSheetOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar la receta.');
    } finally {
      setRSaving(false);
    }
  };

  const handleDeleteRecipe = async () => {
    if (!editingRecipe) return;
    setRSaving(true);
    try {
      await mealsApi.deleteRecipe(editingRecipe.id);
      toast.success('Receta eliminada');
      setRecipeSheetOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar la receta.');
    } finally {
      setRSaving(false);
    }
  };

  const activeMobileDay: DayPlan | null = useMemo(() => {
    if (!weekPlan) return null;
    return weekPlan.days.find((d) => d.date === selectedDayIso) ?? weekPlan.days[0] ?? null;
  }, [weekPlan, selectedDayIso]);

  const renderMealSlotCard = (date: string, type: MealType, slot: MealSlot | null) => (
    <button
      key={`${date}-${type}`}
      type="button"
      onClick={() => openSlotSheet(date, type, slot)}
      className={`pressable w-full text-left rounded-xl border p-3 transition-colors cursor-pointer ${
        slot
          ? 'bg-surface border-line hover:bg-subtle/70'
          : 'bg-subtle/40 border-dashed border-line hover:border-line-strong hover:bg-subtle/70'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">
          {MEAL_TYPE_LABELS[type]}
        </span>
        {slot ? (
          <span className="text-[11px] text-ink-muted tabular-nums">{slot.servings} porc.</span>
        ) : (
          <Plus className="w-3.5 h-3.5 text-ink-subtle" />
        )}
      </div>

      {slot ? (
        <div className="space-y-1.5">
          <div className="text-[14px] font-semibold text-ink leading-snug line-clamp-2">
            {slot.displayTitle}
          </div>

          <div className="flex items-center justify-between gap-2">
            {slot.cook ? (
              <div className="flex items-center gap-1.5 min-w-0">
                <Avatar
                  initials={slot.cook.avatarInitials}
                  color={slot.cook.avatarColor}
                  size="xs"
                />
                <span className="text-[12px] text-ink-muted truncate">
                  {slot.cook.name.split(' ')[0]}
                </span>
              </div>
            ) : (
              <span className="text-[11.5px] text-ink-subtle">Sin cocinero</span>
            )}

            {slot.recipeId && (
              <span className="text-[10.5px] font-medium px-1.5 py-0.5 rounded bg-subtle border border-line text-ink-muted shrink-0">
                Receta
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="text-[12.5px] text-ink-subtle">Asignar platillo</div>
      )}
    </button>
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.03em] text-ink">
            Menú y Recetario
          </h1>
          <p className="text-[14px] text-ink-muted mt-0.5">
            Planea las comidas de los 7 y envía faltantes directo a la Lista de Compras.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'week' ? (
            <Button
              type="button"
              size="md"
              onClick={openSyncShopping}
              className="w-full sm:w-auto"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Enviar faltantes a Compras</span>
            </Button>
          ) : (
            <Button
              type="button"
              size="md"
              onClick={openNewRecipe}
              className="w-full sm:w-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva receta</span>
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <SegmentedTabs
        value={tab}
        onValueChange={setTab}
        layoutId="meals-main-tabs"
        className="max-w-md"
        options={[
          {
            value: 'week',
            label: 'Menú Semanal',
            icon: <CalendarDays className="w-4 h-4" />
          },
          {
            value: 'recipes',
            label: 'Recetario',
            count: recipes.length,
            icon: <BookOpen className="w-4 h-4" />
          }
        ]}
      />

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="surface-card rounded-2xl h-48 animate-pulse bg-subtle/60" />
          ))}
        </div>
      ) : tab === 'week' && weekPlan ? (
        <div className="space-y-4">
          {/* Week Stepper */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stepWeek(-1)}
                aria-label="Semana anterior"
                className="pressable w-10 h-10 rounded-xl bg-surface border border-line flex items-center justify-center text-ink hover:bg-subtle cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={goThisWeek}
                className="pressable min-h-[40px] px-3.5 rounded-xl bg-surface border border-line text-[13.5px] font-semibold text-ink hover:bg-subtle capitalize cursor-pointer"
              >
                {formatDayShort(weekPlan.mondayDate)} – {formatDayShort(weekPlan.sundayDate)}
              </button>

              <button
                type="button"
                onClick={() => stepWeek(1)}
                aria-label="Semana siguiente"
                className="pressable w-10 h-10 rounded-xl bg-surface border border-line flex items-center justify-center text-ink hover:bg-subtle cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={openNewRecipe}
              className="hidden sm:inline-flex"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Receta</span>
            </Button>
          </div>

          {/* Mobile Horizontal Carousel Lun–Dom (< 768px) */}
          <div className="md:hidden space-y-3.5">
            <div className="grid grid-cols-7 gap-1.5">
              {weekPlan.days.map((day) => {
                const count = [day.breakfast, day.lunch, day.dinner].filter(Boolean).length;
                const active = day.date === selectedDayIso;
                const isToday = day.date === todayIso;
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => setSelectedDayIso(day.date)}
                    className={`pressable py-2 px-1 rounded-xl border flex flex-col items-center gap-0.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-accent text-accent-fg border-accent'
                        : isToday
                        ? 'bg-subtle text-ink border-ink/40'
                        : 'bg-surface text-ink-muted border-line'
                    }`}
                  >
                    <span className="text-[10.5px] font-semibold uppercase">
                      {formatWeekdayOnly(day.date)}
                    </span>
                    <span className="text-[14px] font-semibold tabular-nums">
                      {Number(day.date.slice(8, 10))}
                    </span>
                    <span className="flex gap-0.5 mt-0.5">
                      {[0, 1, 2].map((idx) => (
                        <span
                          key={idx}
                          className={`w-1 h-1 rounded-full ${
                            idx < count
                              ? active
                                ? 'bg-accent-fg'
                                : 'bg-ink'
                              : active
                              ? 'bg-accent-fg/25'
                              : 'bg-line-strong'
                          }`}
                        />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeMobileDay && (
              <div className="surface-card rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between pb-1 border-b border-line">
                  <h2 className="text-[15px] font-semibold text-ink capitalize">
                    {formatDayShort(activeMobileDay.date)}
                  </h2>
                  {activeMobileDay.date === todayIso && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-accent text-accent-fg">
                      Hoy
                    </span>
                  )}
                </div>
                <div className="space-y-2">
                  {MEAL_TYPES.map((mt) =>
                    renderMealSlotCard(
                      activeMobileDay.date,
                      mt,
                      getSlotFromDay(activeMobileDay, mt)
                    )
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Tablet / Desktop 7-Day Grid (>= 768px) */}
          <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {weekPlan.days.map((day) => {
              const isToday = day.date === todayIso;
              return (
                <section
                  key={day.date}
                  className={`surface-card rounded-2xl p-3.5 space-y-2.5 ${
                    isToday ? 'ring-1 ring-ink/30' : ''
                  }`}
                >
                  <div className="flex items-center justify-between pb-1.5 border-b border-line">
                    <h2 className="text-[14px] font-semibold text-ink capitalize">
                      {formatDayShort(day.date)}
                    </h2>
                    {isToday && (
                      <span className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded bg-accent text-accent-fg">
                        Hoy
                      </span>
                    )}
                  </div>

                  <div className="space-y-2">
                    {MEAL_TYPES.map((mt) =>
                      renderMealSlotCard(day.date, mt, getSlotFromDay(day, mt))
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      ) : (
        /* Recipes Tab */
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={recipeSearch}
                onChange={(e) => setRecipeSearch(e.target.value)}
                placeholder="Buscar receta, etiqueta o ingrediente..."
                className={`${INPUT_CLASS} pl-10`}
              />
            </div>

            <button
              type="button"
              onClick={() => setCookableOnly((v) => !v)}
              className={`pressable min-h-[44px] px-3.5 rounded-xl border text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                cookableOnly
                  ? 'bg-accent text-accent-fg border-accent'
                  : 'bg-surface text-ink-muted border-line hover:text-ink hover:bg-subtle'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Puedo cocinar con lo que hay ({cookableCount})</span>
            </button>
          </div>

          {filteredRecipes.length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center space-y-2.5">
              <div className="w-11 h-11 mx-auto rounded-xl bg-subtle border border-line flex items-center justify-center text-ink-muted">
                <UtensilsCrossed className="w-5 h-5" />
              </div>
              <div className="text-[15px] font-semibold text-ink">
                {recipes.length === 0
                  ? 'Tu recetario familiar está vacío'
                  : cookableOnly
                  ? 'Ninguna receta tiene todos sus ingredientes en stock ahora'
                  : 'Sin coincidencias en el recetario'}
              </div>
              <p className="text-[13px] text-ink-muted max-w-sm mx-auto">
                Agrega los platillos favoritos de casa (por defecto para 7 porciones) y vincula sus ingredientes al inventario.
              </p>
              {recipes.length === 0 && (
                <div className="pt-1">
                  <Button type="button" size="md" onClick={openNewRecipe}>
                    <Plus className="w-4 h-4" />
                    <span>Crear primera receta</span>
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredRecipes.map((recipe) => (
                <article
                  key={recipe.id}
                  className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {recipe.canCookNow ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-success-soft text-success border border-success/20">
                              <CheckCircle2 className="w-3 h-3" />
                              Lista para cocinar
                            </span>
                          ) : recipe.missingIngredientsCount > 0 ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-warning-soft text-warning border border-warning/20">
                              Faltan {recipe.missingIngredientsCount} de inventario
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-subtle border border-line text-ink-muted">
                              Sin vincular a inventario
                            </span>
                          )}

                          <span className="inline-flex items-center gap-1 text-[11.5px] text-ink-muted tabular-nums">
                            <Users className="w-3 h-3 text-ink-subtle" />
                            {recipe.servings} porc.
                          </span>

                          {recipe.prepMinutes != null && (
                            <span className="inline-flex items-center gap-1 text-[11.5px] text-ink-muted tabular-nums">
                              <Clock className="w-3 h-3 text-ink-subtle" />
                              {recipe.prepMinutes} min
                            </span>
                          )}
                        </div>

                        <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink leading-snug">
                          {recipe.name}
                        </h2>
                      </div>

                      <button
                        type="button"
                        onClick={() => openEditRecipe(recipe)}
                        aria-label={`Editar ${recipe.name}`}
                        className="pressable w-9 h-9 rounded-xl flex items-center justify-center text-ink-subtle hover:bg-subtle hover:text-ink shrink-0 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </div>

                    {recipe.description && (
                      <p className="text-[13px] text-ink-muted line-clamp-2">
                        {recipe.description}
                      </p>
                    )}

                    {recipe.ingredients.length > 0 && (
                      <div className="rounded-xl bg-subtle border border-line p-3 space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">
                          Ingredientes ({recipe.ingredients.length})
                        </div>
                        <ul className="space-y-1">
                          {recipe.ingredients.slice(0, 5).map((ing) => (
                            <li
                              key={ing.id}
                              className="flex items-center justify-between gap-2 text-[12.5px]"
                            >
                              <span className="text-ink truncate flex items-center gap-1.5">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    ing.inStock === true
                                      ? 'bg-success'
                                      : ing.inStock === false
                                      ? 'bg-warning'
                                      : 'bg-ink-subtle'
                                  }`}
                                />
                                <span className="truncate">{ing.name}</span>
                              </span>
                              <span className="text-ink-muted tabular-nums shrink-0">
                                {formatQty(ing.quantity)} {ing.unit}
                              </span>
                            </li>
                          ))}
                          {recipe.ingredients.length > 5 && (
                            <li className="text-[11.5px] text-ink-subtle pt-0.5">
                              +{recipe.ingredients.length - 5} ingredientes más
                            </li>
                          )}
                        </ul>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => openEditRecipe(recipe)}
                    >
                      Ver receta
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setTab('week');
                        openSlotSheet(selectedDayIso, 'LUNCH', null, recipe);
                      }}
                    >
                      <ChefHat className="w-3.5 h-3.5" />
                      <span>Poner en menú</span>
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Assign Meal Slot Sheet */}
      <ResponsiveSheet
        open={slotSheetOpen}
        onOpenChange={setSlotSheetOpen}
        size="lg"
        title={`${MEAL_TYPE_LABELS[slotType]} · ${formatDayShort(slotDate)}`}
        description="Elige una receta del recetario o escribe un platillo libre"
      >
        <form onSubmit={handleSaveSlot} className="space-y-4">
          {/* Date + MealType quick tweak (useful when triggered from Recetario) */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[12.5px] font-medium text-ink-muted">Día</label>
              <select
                value={slotDate}
                onChange={(e) => setSlotDate(e.target.value)}
                className={INPUT_CLASS}
              >
                {weekPlan?.days.map((d) => (
                  <option key={d.date} value={d.date}>
                    {formatDayShort(d.date)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[12.5px] font-medium text-ink-muted">Tiempo</label>
              <select
                value={slotType}
                onChange={(e) => setSlotType(e.target.value as MealType)}
                className={INPUT_CLASS}
              >
                {MEAL_TYPES.map((mt) => (
                  <option key={mt} value={mt}>
                    {MEAL_TYPE_LABELS[mt]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <SegmentedTabs
            value={slotMode}
            onValueChange={setSlotMode}
            layoutId="slot-mode-tabs"
            options={[
              { value: 'recipe', label: 'Del recetario', count: recipes.length },
              { value: 'custom', label: 'Texto libre' }
            ]}
          />

          {slotMode === 'recipe' ? (
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={slotRecipeQuery}
                  onChange={(e) => setSlotRecipeQuery(e.target.value)}
                  placeholder="Filtrar recetas..."
                  className={`${INPUT_CLASS} pl-10`}
                />
              </div>

              {slotFilteredRecipes.length === 0 ? (
                <div className="rounded-xl border border-line bg-subtle p-4 text-center text-[13px] text-ink-muted">
                  No hay recetas disponibles. Crea una en Recetario o usa Texto libre.
                </div>
              ) : (
                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-0.5">
                  {slotFilteredRecipes.map((r) => {
                    const selected = slotRecipeId === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setSlotRecipeId(r.id);
                          setSlotServings(String(r.servings || 7));
                        }}
                        className={`pressable w-full px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer ${
                          selected
                            ? 'bg-accent text-accent-fg border-accent'
                            : 'bg-subtle text-ink border-line hover:bg-elevated'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[14px] font-semibold truncate">{r.name}</div>
                          <div
                            className={`text-[12px] ${
                              selected ? 'text-accent-fg/80' : 'text-ink-muted'
                            }`}
                          >
                            {r.servings} porciones ·{' '}
                            {r.canCookNow
                              ? 'Ingredientes en stock'
                              : `${r.ingredients.length} ingredientes`}
                          </div>
                        </div>
                        {selected && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Platillo o plan *</label>
              <input
                type="text"
                value={slotCustomTitle}
                onChange={(e) => setSlotCustomTitle(e.target.value)}
                placeholder="Ej. Cochinita del domingo / Recalentado / Cenar fuera"
                className={INPUT_CLASS}
              />
            </div>
          )}

          {/* Cook Selector */}
          <div className="space-y-1.5">
            <label className="text-[13px] font-medium text-ink-muted">¿Quién cocina?</label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSlotCookId(null)}
                className={`pressable min-h-[36px] px-3 rounded-xl border text-[12.5px] font-medium cursor-pointer ${
                  slotCookId === null
                    ? 'bg-accent text-accent-fg border-accent'
                    : 'bg-subtle text-ink-muted border-line'
                }`}
              >
                Sin asignar
              </button>
              {profiles.map((p) => {
                const active = slotCookId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSlotCookId(active ? null : p.id)}
                    className={`pressable min-h-[36px] pl-1.5 pr-3 rounded-xl border text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer ${
                      active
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Porciones</label>
              <input
                type="number"
                min={1}
                max={50}
                value={slotServings}
                onChange={(e) => setSlotServings(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Notas (opcional)</label>
              <input
                type="text"
                value={slotNotes}
                onChange={(e) => setSlotNotes(e.target.value)}
                placeholder="Ej. Sacar pollo del congelador en la mañana"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-2">
            {slotHasExisting ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                loading={slotSaving}
                onClick={handleClearSlot}
                className="text-danger hover:text-danger"
              >
                <Trash2 className="w-4 h-4" />
                <span>Quitar del menú</span>
              </Button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setSlotSheetOpen(false)}
                className="flex-1 sm:flex-initial"
              >
                Cancelar
              </Button>
              <Button type="submit" loading={slotSaving} className="flex-1 sm:flex-initial">
                Guardar en menú
              </Button>
            </div>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Sync Missing Ingredients to Shopping List Sheet */}
      <ResponsiveSheet
        open={syncOpen}
        onOpenChange={setSyncOpen}
        size="lg"
        title="Faltantes de la semana para Compras"
        description="Cruce automático de las recetas planeadas contra el stock real del inventario"
      >
        {syncLoading ? (
          <div className="py-10 flex flex-col items-center gap-3 text-ink-muted">
            <div className="w-7 h-7 rounded-full border-2 border-ink border-t-transparent animate-spin" />
            <span className="text-[13.5px]">Calculando ingredientes contra el inventario...</span>
          </div>
        ) : syncPreview ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-subtle border border-line p-3">
                <div className="text-[11.5px] text-ink-muted">Recetas</div>
                <div className="text-[20px] font-semibold tabular-nums text-ink">
                  {syncPreview.plannedRecipesCount}
                </div>
              </div>
              <div className="rounded-xl bg-subtle border border-line p-3">
                <div className="text-[11.5px] text-ink-muted">Por agregar</div>
                <div className="text-[20px] font-semibold tabular-nums text-ink">
                  {syncPreview.addedCount + syncPreview.updatedCount}
                </div>
              </div>
              <div className="rounded-xl bg-subtle border border-line p-3">
                <div className="text-[11.5px] text-ink-muted">Ya en lista</div>
                <div className="text-[20px] font-semibold tabular-nums text-ink-muted">
                  {syncPreview.alreadyInListCount}
                </div>
              </div>
            </div>

            {syncPreview.plannedRecipesCount === 0 ? (
              <div className="rounded-xl border border-line bg-subtle p-5 text-center text-[13.5px] text-ink-muted">
                Asigna al menos una receta del recetario en esta semana para calcular faltantes.
              </div>
            ) : syncPreview.items.length === 0 ? (
              <div className="rounded-xl border border-success/20 bg-success-soft p-5 text-center space-y-1">
                <CheckCircle2 className="w-6 h-6 text-success mx-auto" />
                <div className="text-[14.5px] font-semibold text-ink">
                  ¡Todo está cubierto en el inventario!
                </div>
                <p className="text-[12.5px] text-ink-muted">
                  Tienes suficiente stock para cocinar las {syncPreview.plannedRecipesCount} recetas planeadas.
                </p>
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-2 pr-0.5">
                {syncPreview.items.map((item, idx) => (
                  <div
                    key={`${item.productId ?? item.name}-${idx}`}
                    className="rounded-xl border border-line bg-subtle px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-ink truncate">{item.name}</div>
                      <div className="text-[12px] text-ink-muted tabular-nums">
                        Necesitas {formatQty(item.requiredQuantity)} {item.unit} · En casa{' '}
                        {formatQty(item.inStockQuantity)} {item.unit}
                      </div>
                    </div>

                    <div className="text-right shrink-0 space-y-0.5">
                      <div className="text-[13.5px] font-semibold text-ink tabular-nums">
                        +{formatQty(item.missingQuantity)} {item.unit}
                      </div>
                      <div className="text-[11px] font-medium text-ink-subtle">
                        {item.status === 'ADDED'
                          ? 'Agregado'
                          : item.status === 'UPDATED'
                          ? 'Actualizado'
                          : item.status === 'ALREADY_IN_LIST'
                          ? 'Ya en lista'
                          : item.status === 'WOULD_UPDATE'
                          ? 'Ajustar cant.'
                          : 'Nuevo'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5 pt-1">
              {syncPreview.applied ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setSyncOpen(false)}
                    className="w-full sm:w-auto"
                  >
                    Cerrar
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      setSyncOpen(false);
                      navigate('/inventario?tab=shopping');
                    }}
                    className="w-full sm:w-auto"
                  >
                    <ShoppingCart className="w-4 h-4" />
                    <span>Ir a Lista de Compras</span>
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setSyncOpen(false)}
                    className="w-full sm:w-auto"
                  >
                    Cancelar
                  </Button>
                  {syncPreview.items.length > 0 && (
                    <Button
                      type="button"
                      loading={syncApplying}
                      onClick={handleApplySyncShopping}
                      className="w-full sm:w-auto"
                    >
                      <ShoppingCart className="w-4 h-4" />
                      <span>Confirmar y enviar a Lista</span>
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        ) : null}
      </ResponsiveSheet>

      {/* Create / Edit Recipe Sheet */}
      <ResponsiveSheet
        open={recipeSheetOpen}
        onOpenChange={setRecipeSheetOpen}
        size="xl"
        title={editingRecipe ? 'Editar receta' : 'Nueva receta familiar'}
        description="Vincula ingredientes al inventario para saber al instante qué puedes cocinar hoy"
      >
        <form onSubmit={handleSaveRecipe} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-3 space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">
                Nombre del platillo *
              </label>
              <input
                type="text"
                required
                value={rName}
                onChange={(e) => setRName(e.target.value)}
                placeholder="Ej. Pollo pibil / Pasta Alfredo familiar / Poc Chuc"
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Porciones *</label>
              <input
                type="number"
                min={1}
                max={50}
                required
                value={rServings}
                onChange={(e) => setRServings(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">
                Preparación (min)
              </label>
              <input
                type="number"
                min={0}
                value={rPrepMinutes}
                onChange={(e) => setRPrepMinutes(e.target.value)}
                placeholder="45"
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Etiquetas</label>
              <input
                type="text"
                value={rTags}
                onChange={(e) => setRTags(e.target.value)}
                placeholder="Rápida, Pollo, Yucatán"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-3 space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Descripción corta</label>
              <input
                type="text"
                value={rDesc}
                onChange={(e) => setRDesc(e.target.value)}
                placeholder="Acompañamientos sugeridos o nota rápida"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {/* Dynamic Ingredients Editor */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[13.5px] font-semibold text-ink">Ingredientes</label>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setRIngredients((prev) => [...prev, newDraftIngredient()])}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar ingrediente</span>
              </Button>
            </div>

            <div className="space-y-2.5">
              {rIngredients.map((row) => (
                <div
                  key={row.key}
                  className="rounded-xl border border-line bg-subtle p-3 space-y-2.5"
                >
                  <div className="flex items-center gap-2">
                    <select
                      value={row.productId}
                      onChange={(e) => handleSelectProductForIngredient(row.key, e.target.value)}
                      className={`${INPUT_CLASS} flex-1`}
                    >
                      <option value="">Ingrediente libre (sin vincular)</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (stock: {formatQty(p.quantity)} {p.unit})
                        </option>
                      ))}
                    </select>

                    {rIngredients.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setRIngredients((prev) => prev.filter((x) => x.key !== row.key))
                        }
                        aria-label="Quitar ingrediente"
                        className="pressable w-10 h-10 rounded-xl flex items-center justify-center text-ink-subtle hover:text-danger hover:bg-surface shrink-0 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={row.name}
                      onChange={(e) => updateDraftIngredient(row.key, { name: e.target.value })}
                      placeholder="Nombre del ingrediente"
                      className={`${INPUT_CLASS} col-span-6`}
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={row.quantity}
                      onChange={(e) => updateDraftIngredient(row.key, { quantity: e.target.value })}
                      placeholder="Cant."
                      className={`${INPUT_CLASS} col-span-3`}
                    />
                    <select
                      value={row.unit}
                      onChange={(e) => updateDraftIngredient(row.key, { unit: e.target.value })}
                      className={`${INPUT_CLASS} col-span-3`}
                    >
                      {UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                      {!UNITS.includes(row.unit) && (
                        <option value={row.unit}>{row.unit}</option>
                      )}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[13px] font-medium text-ink-muted">
              Instrucciones / pasos (opcional)
            </label>
            <textarea
              rows={3}
              value={rInstructions}
              onChange={(e) => setRInstructions(e.target.value)}
              placeholder="1. Marinar el pollo con achiote y naranja agria..."
              className={`${INPUT_CLASS} py-2.5 min-h-[92px]`}
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-2">
            {editingRecipe ? (
              confirmDeleteRecipe ? (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    loading={rSaving}
                    onClick={handleDeleteRecipe}
                  >
                    Confirmar eliminar
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmDeleteRecipe(false)}
                  >
                    Cancelar
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmDeleteRecipe(true)}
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
                onClick={() => setRecipeSheetOpen(false)}
                className="flex-1 sm:flex-initial"
              >
                Cancelar
              </Button>
              <Button type="submit" loading={rSaving} className="flex-1 sm:flex-initial">
                {editingRecipe ? 'Guardar cambios' : 'Crear receta'}
              </Button>
            </div>
          </div>
        </form>
      </ResponsiveSheet>
    </div>
  );
}
