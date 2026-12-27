import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  FileImage,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  WifiOff,
  Wrench,
  X
} from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '../api/client';
import {
  ASSET_CATEGORY_LABELS,
  AssetCategory,
  directoryApi,
  DirectoryContact,
  HomeAssetMaintenance,
  MaintenanceStatus,
  SERVICE_TYPE_LABELS,
  ServiceType
} from '../api/billsDirectory';
import { useOffline } from '../context/OfflineContext';
import { loadDirectoryCache, saveDirectoryCache } from '../utils/offlineDirectoryDb';
import { CompressedImageResult } from '../utils/compressImage';
import { CameraCaptureButton } from '../components/CameraCaptureButton';
import { Button } from '../components/ui/Button';
import { ResponsiveSheet } from '../components/ui/ResponsiveSheet';
import { SegmentedTabs } from '../components/ui/SegmentedTabs';
import { Switch } from '../components/ui/Switch';

type DirectoryTab = 'contacts' | 'maintenance';

const INPUT_CLASS =
  'w-full min-h-[46px] px-3.5 rounded-xl border border-line-strong bg-subtle text-[16px] sm:text-[14.5px] text-ink placeholder:text-ink-subtle focus:border-ink';

const SERVICE_TYPES: ServiceType[] = [
  'GAS',
  'WATER',
  'AC_TECH',
  'PLUMBER',
  'ELECTRICIAN',
  'FUMIGATOR',
  'MECHANIC',
  'OTHER'
];

const ASSET_CATEGORIES: AssetCategory[] = ['AC', 'TINACO', 'APPLIANCE', 'CAR', 'OTHER'];

function todayMeridaIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Merida',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function formatDateShort(iso: string | null): string {
  if (!iso) return '—';
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(d);
}

function formatCachedTime(ts: number | null): string {
  if (!ts) return '';
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(ts));
}

function buildTelHref(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^\d+]/g, '');
  return cleaned.length >= 7 ? `tel:${cleaned}` : null;
}

function buildWhatsAppHref(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 7) return null;
  if (digits.length === 10) {
    return `https://wa.me/52${digits}`;
  }
  return `https://wa.me/${digits}`;
}

function relativeServiceDays(days: number): string {
  if (days < 0) return `Hace ${Math.abs(days)} ${Math.abs(days) === 1 ? 'día' : 'días'}`;
  if (days === 0) return 'Hoy';
  if (days === 1) return 'Mañana';
  return `En ${days} días`;
}

function maintenanceBadge(status: MaintenanceStatus) {
  switch (status) {
    case 'OVERDUE':
      return { label: 'Vencido', className: 'bg-danger-soft text-danger border border-danger/20' };
    case 'DUE_SOON':
      return { label: 'Próximo', className: 'bg-warning-soft text-warning border border-warning/20' };
    default:
      return { label: 'Al día', className: 'bg-success-soft text-success border border-success/20' };
  }
}

export function DirectoryPage() {
  const { isOffline, isServerSleeping, retryConnection } = useOffline();

  const [tab, setTab] = useState<DirectoryTab>('contacts');
  const [contacts, setContacts] = useState<DirectoryContact[]>([]);
  const [maintenance, setMaintenance] = useState<HomeAssetMaintenance[]>([]);
  const [loading, setLoading] = useState(true);
  const [offlineSnapshot, setOfflineSnapshot] = useState(false);
  const [cachedAt, setCachedAt] = useState<number | null>(null);
  const [retrying, setRetrying] = useState(false);

  // Contact filters (client-side so they also work 100% offline)
  const [search, setSearch] = useState('');
  const [serviceFilter, setServiceFilter] = useState<ServiceType | 'ALL' | 'FAVORITES'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<AssetCategory | 'ALL'>('ALL');

  // Contact Create / Edit Sheet
  const [contactSheetOpen, setContactSheetOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<DirectoryContact | null>(null);
  const [cName, setCName] = useState('');
  const [cType, setCType] = useState<ServiceType>('GAS');
  const [cPhone, setCPhone] = useState('');
  const [cWhatsapp, setCWhatsapp] = useState('');
  const [cAccount, setCAccount] = useState('');
  const [cSchedule, setCSchedule] = useState('');
  const [cNotes, setCNotes] = useState('');
  const [cFavorite, setCFavorite] = useState(false);
  const [cSaving, setCSaving] = useState(false);
  const [confirmDeleteContact, setConfirmDeleteContact] = useState(false);

  // Maintenance Create / Edit Sheet
  const [assetSheetOpen, setAssetSheetOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<HomeAssetMaintenance | null>(null);
  const [aName, setAName] = useState('');
  const [aCategory, setACategory] = useState<AssetCategory>('AC');
  const [aIntervalMonths, setAIntervalMonths] = useState('6');
  const [aLastDate, setALastDate] = useState('');
  const [aNextDate, setANextDate] = useState('');
  const [aWarrantyExpiry, setAWarrantyExpiry] = useState('');
  const [aWarrantyPath, setAWarrantyPath] = useState<string | null>(null);
  const [aWarrantyPreview, setAWarrantyPreview] = useState<string | null>(null);
  const [aUploadingPhoto, setAUploadingPhoto] = useState(false);
  const [aContactId, setAContactId] = useState('');
  const [aNotes, setANotes] = useState('');
  const [aSaving, setASaving] = useState(false);
  const [confirmDeleteAsset, setConfirmDeleteAsset] = useState(false);

  // Complete Service Sheet
  const [completingAsset, setCompletingAsset] = useState<HomeAssetMaintenance | null>(null);
  const [completeDate, setCompleteDate] = useState(todayMeridaIso());
  const [completeNotes, setCompleteNotes] = useState('');
  const [completeSaving, setCompleteSaving] = useState(false);

  // Warranty Lightbox
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [lightboxTitle, setLightboxTitle] = useState('');

  const isReadOnlyOffline = offlineSnapshot || isOffline || isServerSleeping;

  const hydrateAndFetch = useCallback(async () => {
    const cached = await loadDirectoryCache();
    if (cached.contacts.length > 0 || cached.maintenance.length > 0) {
      setContacts(cached.contacts);
      setMaintenance(cached.maintenance);
      setCachedAt(cached.updatedAt);
      setLoading(false);
    }

    try {
      const [liveContacts, liveMaintenance] = await Promise.all([
        directoryApi.listContacts(),
        directoryApi.listMaintenance()
      ]);
      setContacts(liveContacts);
      setMaintenance(liveMaintenance);
      setOfflineSnapshot(false);
      setCachedAt(Date.now());
      await saveDirectoryCache(liveContacts, liveMaintenance);
    } catch (err) {
      if (err instanceof ApiError && err.isServerUnavailable) {
        setOfflineSnapshot(true);
      } else {
        toast.error(err instanceof Error ? err.message : 'No se pudo cargar el directorio.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    hydrateAndFetch();
  }, [hydrateAndFetch]);

  const handleRetryOnline = async () => {
    setRetrying(true);
    const ok = await retryConnection();
    await hydrateAndFetch();
    setRetrying(false);
    if (ok) {
      toast.success('Directorio sincronizado con CasaHub.');
    } else {
      toast.info('Sin conexión todavía. Sigues viendo la copia guardada.');
    }
  };

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (serviceFilter === 'FAVORITES' && !c.favorite) return false;
      if (serviceFilter !== 'ALL' && serviceFilter !== 'FAVORITES' && c.serviceType !== serviceFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        c.name,
        SERVICE_TYPE_LABELS[c.serviceType],
        c.phone,
        c.whatsapp,
        c.accountNumber,
        c.scheduleNotes,
        c.notes
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [contacts, search, serviceFilter]);

  const filteredMaintenance = useMemo(() => {
    return maintenance.filter((m) => categoryFilter === 'ALL' || m.category === categoryFilter);
  }, [maintenance, categoryFilter]);

  const maintenanceStats = useMemo(() => {
    let overdue = 0;
    let dueSoon = 0;
    let activeWarranties = 0;
    for (const m of maintenance) {
      if (m.status === 'OVERDUE') overdue++;
      else if (m.status === 'DUE_SOON') dueSoon++;
      if (m.warrantyActive) activeWarranties++;
    }
    return { overdue, dueSoon, activeWarranties };
  }, [maintenance]);

  const copyAccountNumber = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Cuenta copiada al portapapeles');
    } catch {
      toast.error('No se pudo copiar automáticamente.');
    }
  };

  const handleToggleFavorite = async (contact: DirectoryContact) => {
    if (isReadOnlyOffline) {
      toast.info('Conéctate a CasaHub para actualizar favoritos.');
      return;
    }
    try {
      const updated = await directoryApi.toggleFavorite(contact.id);
      const next = contacts
        .map((c) => (c.id === updated.id ? updated : c))
        .sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name));
      setContacts(next);
      await saveDirectoryCache(next, maintenance);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al actualizar favorito.');
    }
  };

  // Contact Sheet Helpers
  const openNewContact = () => {
    if (isReadOnlyOffline) {
      toast.info('Crear contactos requiere conexión con el servidor.');
      return;
    }
    setEditingContact(null);
    setCName('');
    setCType('GAS');
    setCPhone('');
    setCWhatsapp('');
    setCAccount('');
    setCSchedule('');
    setCNotes('');
    setCFavorite(false);
    setConfirmDeleteContact(false);
    setContactSheetOpen(true);
  };

  const openEditContact = (c: DirectoryContact) => {
    if (isReadOnlyOffline) {
      toast.info('Editar contactos requiere conexión con el servidor.');
      return;
    }
    setEditingContact(c);
    setCName(c.name);
    setCType(c.serviceType);
    setCPhone(c.phone || '');
    setCWhatsapp(c.whatsapp || '');
    setCAccount(c.accountNumber || '');
    setCSchedule(c.scheduleNotes || '');
    setCNotes(c.notes || '');
    setCFavorite(c.favorite);
    setConfirmDeleteContact(false);
    setContactSheetOpen(true);
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) {
      toast.error('Ingresa el nombre del proveedor o contacto.');
      return;
    }
    setCSaving(true);
    try {
      const payload = {
        name: cName.trim(),
        serviceType: cType,
        phone: cPhone.trim() || null,
        whatsapp: cWhatsapp.trim() || null,
        accountNumber: cAccount.trim() || null,
        scheduleNotes: cSchedule.trim() || null,
        notes: cNotes.trim() || null,
        favorite: cFavorite
      };
      if (editingContact) {
        await directoryApi.updateContact(editingContact.id, payload);
        toast.success('Contacto actualizado');
      } else {
        await directoryApi.createContact(payload);
        toast.success('Contacto agregado al directorio');
      }
      setContactSheetOpen(false);
      await hydrateAndFetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el contacto.');
    } finally {
      setCSaving(false);
    }
  };

  const handleDeleteContact = async () => {
    if (!editingContact) return;
    setCSaving(true);
    try {
      await directoryApi.deleteContact(editingContact.id);
      toast.success('Contacto eliminado');
      setContactSheetOpen(false);
      await hydrateAndFetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar el contacto.');
    } finally {
      setCSaving(false);
    }
  };

  // Maintenance Sheet Helpers
  const openNewAsset = () => {
    if (isReadOnlyOffline) {
      toast.info('Agregar mantenimientos requiere conexión con el servidor.');
      return;
    }
    setEditingAsset(null);
    setAName('');
    setACategory('AC');
    setAIntervalMonths('6');
    setALastDate(todayMeridaIso());
    setANextDate('');
    setAWarrantyExpiry('');
    setAWarrantyPath(null);
    setAWarrantyPreview(null);
    setAContactId('');
    setANotes('');
    setConfirmDeleteAsset(false);
    setAssetSheetOpen(true);
  };

  const openEditAsset = (m: HomeAssetMaintenance) => {
    if (isReadOnlyOffline) {
      toast.info('Editar mantenimientos requiere conexión con el servidor.');
      return;
    }
    setEditingAsset(m);
    setAName(m.name);
    setACategory(m.category);
    setAIntervalMonths(String(m.intervalMonths));
    setALastDate(m.lastServiceDate || '');
    setANextDate(m.nextServiceDate || '');
    setAWarrantyExpiry(m.warrantyExpiry || '');
    setAWarrantyPath(m.warrantyPhotoPath);
    setAWarrantyPreview(m.warrantyPhotoUrl);
    setAContactId(m.contactId ? String(m.contactId) : '');
    setANotes(m.notes || '');
    setConfirmDeleteAsset(false);
    setAssetSheetOpen(true);
  };

  const handleWarrantyPhotoCaptured = async (result: CompressedImageResult) => {
    setAUploadingPhoto(true);
    try {
      const uploaded = await api.uploadMedia(result.file, 'warranties');
      setAWarrantyPath(uploaded.relativePath);
      setAWarrantyPreview(uploaded.url);
      toast.success('Foto de garantía cargada');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo subir la imagen.');
    } finally {
      setAUploadingPhoto(false);
    }
  };

  const handleSaveAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aName.trim()) {
      toast.error('Ingresa el nombre del equipo o mantenimiento.');
      return;
    }
    const interval = Number(aIntervalMonths);
    if (!Number.isFinite(interval) || interval < 1 || interval > 120) {
      toast.error('El intervalo debe estar entre 1 y 120 meses.');
      return;
    }
    setASaving(true);
    try {
      const payload = {
        name: aName.trim(),
        category: aCategory,
        intervalMonths: Math.round(interval),
        lastServiceDate: aLastDate || null,
        nextServiceDate: aNextDate || null,
        warrantyExpiry: aWarrantyExpiry || null,
        warrantyPhotoPath: aWarrantyPath,
        contactId: aContactId ? Number(aContactId) : null,
        notes: aNotes.trim() || null
      };
      if (editingAsset) {
        await directoryApi.updateMaintenance(editingAsset.id, payload);
        toast.success('Mantenimiento actualizado');
      } else {
        await directoryApi.createMaintenance(payload);
        toast.success('Equipo registrado');
      }
      setAssetSheetOpen(false);
      await hydrateAndFetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el mantenimiento.');
    } finally {
      setASaving(false);
    }
  };

  const handleDeleteAsset = async () => {
    if (!editingAsset) return;
    setASaving(true);
    try {
      await directoryApi.deleteMaintenance(editingAsset.id);
      toast.success('Mantenimiento eliminado');
      setAssetSheetOpen(false);
      await hydrateAndFetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar.');
    } finally {
      setASaving(false);
    }
  };

  const openCompleteSheet = (asset: HomeAssetMaintenance) => {
    if (isReadOnlyOffline) {
      toast.info('Registrar servicio realizado requiere conexión.');
      return;
    }
    setCompletingAsset(asset);
    setCompleteDate(todayMeridaIso());
    setCompleteNotes(asset.notes || '');
  };

  const handleCompleteService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingAsset) return;
    setCompleteSaving(true);
    try {
      const updated = await directoryApi.completeMaintenance(completingAsset.id, {
        serviceDate: completeDate || todayMeridaIso(),
        notes: completeNotes.trim() || null
      });
      toast.success(
        `Servicio registrado. Próximo: ${formatDateShort(updated.nextServiceDate)}`
      );
      setCompletingAsset(null);
      await hydrateAndFetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo registrar el servicio.');
    } finally {
      setCompleteSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.03em] text-ink">
            Directorio de Casa
          </h1>
          <p className="text-[14px] text-ink-muted mt-0.5">
            Gas, agua, técnicos de confianza y garantías siempre a la mano.
          </p>
        </div>

        <Button
          type="button"
          size="md"
          onClick={tab === 'contacts' ? openNewContact : openNewAsset}
          className="w-full sm:w-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{tab === 'contacts' ? 'Nuevo contacto' : 'Nuevo equipo'}</span>
        </Button>
      </div>

      {/* Offline Banner */}
      {isReadOnlyOffline && (
        <div className="surface-card rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-warning/30">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-warning-soft text-warning flex items-center justify-center shrink-0">
              <WifiOff className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-ink">
                Modo sin conexión — copia local activa
              </div>
              <p className="text-[12.5px] text-ink-muted leading-snug">
                Llamar, WhatsApp y copiar cuentas funcionan normal.
                {cachedAt ? ` Última sincronización: ${formatCachedTime(cachedAt)}.` : ''}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={retrying}
            onClick={handleRetryOnline}
            className="shrink-0"
          >
            {!retrying && <RefreshCw className="w-3.5 h-3.5" />}
            <span>Reintentar</span>
          </Button>
        </div>
      )}

      {/* Tabs */}
      <SegmentedTabs
        value={tab}
        onValueChange={setTab}
        layoutId="directory-tabs"
        className="max-w-md"
        options={[
          {
            value: 'contacts',
            label: 'Contactos',
            count: contacts.length,
            icon: <Phone className="w-4 h-4" />
          },
          {
            value: 'maintenance',
            label: 'Mantenimientos',
            count: maintenance.length,
            icon: <Wrench className="w-4 h-4" />
          }
        ]}
      />

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="surface-card rounded-2xl p-5 h-44 animate-pulse bg-subtle/60"
            />
          ))}
        </div>
      ) : tab === 'contacts' ? (
        <div className="space-y-4">
          {/* Search + Service Chips */}
          <div className="space-y-3">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar proveedor, teléfono o cuenta..."
                className={`${INPUT_CLASS} pl-10`}
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
              {[
                { key: 'ALL' as const, label: 'Todos' },
                { key: 'FAVORITES' as const, label: 'Favoritos' },
                ...SERVICE_TYPES.map((st) => ({ key: st, label: SERVICE_TYPE_LABELS[st] }))
              ].map(({ key, label }) => {
                const active = serviceFilter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setServiceFilter(key)}
                    className={`pressable shrink-0 min-h-[36px] px-3.5 rounded-xl text-[13px] font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-accent text-accent-fg border-accent'
                        : 'bg-surface text-ink-muted border-line hover:text-ink hover:bg-subtle'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Contacts Grid */}
          {filteredContacts.length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center space-y-2.5">
              <div className="w-11 h-11 mx-auto rounded-xl bg-subtle border border-line flex items-center justify-center text-ink-muted">
                <Phone className="w-5 h-5" />
              </div>
              <div className="text-[15px] font-semibold text-ink">
                {contacts.length === 0
                  ? 'Aún no hay contactos guardados'
                  : 'Ningún contacto coincide con el filtro'}
              </div>
              <p className="text-[13px] text-ink-muted max-w-sm mx-auto">
                Guarda gas, agua purificada, técnico de minisplits y emergencias para tenerlos disponibles incluso sin internet.
              </p>
              {contacts.length === 0 && !isReadOnlyOffline && (
                <div className="pt-2">
                  <Button type="button" size="md" onClick={openNewContact}>
                    <Plus className="w-4 h-4" />
                    <span>Agregar primer contacto</span>
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredContacts.map((contact) => {
                const telHref = buildTelHref(contact.phone);
                const waHref = buildWhatsAppHref(contact.whatsapp);

                return (
                  <article
                    key={contact.id}
                    className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-[11.5px] font-semibold bg-subtle border border-line text-ink-muted">
                            {SERVICE_TYPE_LABELS[contact.serviceType]}
                          </span>
                          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink leading-snug">
                            {contact.name}
                          </h2>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleFavorite(contact)}
                            aria-label={contact.favorite ? 'Quitar de favoritos' : 'Marcar favorito'}
                            className={`pressable w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                              contact.favorite
                                ? 'bg-warning-soft text-warning'
                                : 'text-ink-subtle hover:bg-subtle hover:text-ink'
                            }`}
                          >
                            <Star
                              className="w-[17px] h-[17px]"
                              fill={contact.favorite ? 'currentColor' : 'none'}
                            />
                          </button>

                          {!isReadOnlyOffline && (
                            <button
                              type="button"
                              onClick={() => openEditContact(contact)}
                              aria-label={`Editar ${contact.name}`}
                              className="pressable w-9 h-9 rounded-xl flex items-center justify-center text-ink-subtle hover:bg-subtle hover:text-ink cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {contact.scheduleNotes && (
                        <div className="flex items-center gap-1.5 text-[12.5px] text-ink-muted">
                          <Clock className="w-3.5 h-3.5 text-ink-subtle shrink-0" />
                          <span>{contact.scheduleNotes}</span>
                        </div>
                      )}

                      {contact.accountNumber && (
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-subtle border border-line">
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium text-ink-subtle uppercase tracking-wide">
                              Cuenta / Contrato
                            </div>
                            <div className="text-[13.5px] font-semibold text-ink tabular-nums truncate">
                              {contact.accountNumber}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyAccountNumber(contact.accountNumber!)}
                            className="pressable min-h-[34px] px-2.5 rounded-lg bg-surface border border-line text-[12px] font-semibold text-ink hover:bg-elevated flex items-center gap-1.5 shrink-0 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar</span>
                          </button>
                        </div>
                      )}

                      {contact.notes && (
                        <p className="text-[13px] text-ink-muted leading-relaxed">
                          {contact.notes}
                        </p>
                      )}
                    </div>

                    {/* Direct Call / WhatsApp Actions */}
                    {(telHref || waHref) && (
                      <div className="grid grid-cols-2 gap-2.5 pt-1">
                        {telHref ? (
                          <a
                            href={telHref}
                            className={`pressable min-h-[44px] px-3.5 rounded-xl bg-accent text-accent-fg hover:bg-accent-hover font-semibold text-[13.5px] flex items-center justify-center gap-2 ${
                              !waHref ? 'col-span-2' : ''
                            }`}
                          >
                            <Phone className="w-4 h-4 shrink-0" />
                            <span className="truncate">
                              {waHref ? 'Llamar' : `Llamar · ${contact.phone}`}
                            </span>
                          </a>
                        ) : null}

                        {waHref ? (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`pressable min-h-[44px] px-3.5 rounded-xl bg-surface text-ink border border-line-strong hover:bg-subtle font-semibold text-[13.5px] flex items-center justify-center gap-2 ${
                              !telHref ? 'col-span-2' : ''
                            }`}
                          >
                            <MessageCircle className="w-4 h-4 shrink-0" />
                            <span>WhatsApp</span>
                          </a>
                        ) : null}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
            <div className="surface-card rounded-2xl p-3.5 sm:p-4">
              <div className="text-[12px] font-medium text-ink-muted">Vencidos</div>
              <div
                className={`text-[24px] font-semibold tabular-nums tracking-[-0.03em] mt-0.5 ${
                  maintenanceStats.overdue > 0 ? 'text-danger' : 'text-ink'
                }`}
              >
                {maintenanceStats.overdue}
              </div>
            </div>
            <div className="surface-card rounded-2xl p-3.5 sm:p-4">
              <div className="text-[12px] font-medium text-ink-muted">Próximos</div>
              <div
                className={`text-[24px] font-semibold tabular-nums tracking-[-0.03em] mt-0.5 ${
                  maintenanceStats.dueSoon > 0 ? 'text-warning' : 'text-ink'
                }`}
              >
                {maintenanceStats.dueSoon}
              </div>
            </div>
            <div className="surface-card rounded-2xl p-3.5 sm:p-4">
              <div className="text-[12px] font-medium text-ink-muted">Garantías</div>
              <div className="text-[24px] font-semibold tabular-nums tracking-[-0.03em] text-ink mt-0.5">
                {maintenanceStats.activeWarranties}
              </div>
            </div>
          </div>

          {/* Category Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            {[
              { key: 'ALL' as const, label: 'Todos' },
              ...ASSET_CATEGORIES.map((cat) => ({ key: cat, label: ASSET_CATEGORY_LABELS[cat] }))
            ].map(({ key, label }) => {
              const active = categoryFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCategoryFilter(key)}
                  className={`pressable shrink-0 min-h-[36px] px-3.5 rounded-xl text-[13px] font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-accent text-accent-fg border-accent'
                      : 'bg-surface text-ink-muted border-line hover:text-ink hover:bg-subtle'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Maintenance Grid */}
          {filteredMaintenance.length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center space-y-2.5">
              <div className="w-11 h-11 mx-auto rounded-xl bg-subtle border border-line flex items-center justify-center text-ink-muted">
                <Wrench className="w-5 h-5" />
              </div>
              <div className="text-[15px] font-semibold text-ink">
                Sin mantenimientos registrados
              </div>
              <p className="text-[13px] text-ink-muted max-w-sm mx-auto">
                Lleva el control de limpieza de minisplits, lavado de tinaco, servicio del auto y guarda fotos de tus pólizas de garantía.
              </p>
              {!isReadOnlyOffline && (
                <div className="pt-2">
                  <Button type="button" size="md" onClick={openNewAsset}>
                    <Plus className="w-4 h-4" />
                    <span>Registrar primer equipo</span>
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredMaintenance.map((asset) => {
                const badge = maintenanceBadge(asset.status);
                const techTel = buildTelHref(asset.contactPhone);

                return (
                  <article
                    key={asset.id}
                    className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-[11.5px] font-semibold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-[11.5px] font-medium bg-subtle border border-line text-ink-muted">
                              {ASSET_CATEGORY_LABELS[asset.category]}
                            </span>
                          </div>
                          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-ink leading-snug">
                            {asset.name}
                          </h2>
                        </div>

                        {!isReadOnlyOffline && (
                          <button
                            type="button"
                            onClick={() => openEditAsset(asset)}
                            aria-label={`Editar ${asset.name}`}
                            className="pressable w-9 h-9 rounded-xl flex items-center justify-center text-ink-subtle hover:bg-subtle hover:text-ink shrink-0 cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Dates Box */}
                      <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-subtle border border-line">
                        <div>
                          <div className="text-[11px] font-medium text-ink-subtle uppercase tracking-wide">
                            Próximo servicio
                          </div>
                          <div className="text-[14px] font-semibold text-ink tabular-nums mt-0.5">
                            {formatDateShort(asset.nextServiceDate)}
                          </div>
                          <div className="text-[12px] text-ink-muted tabular-nums">
                            {relativeServiceDays(asset.daysUntilService)}
                          </div>
                        </div>

                        <div>
                          <div className="text-[11px] font-medium text-ink-subtle uppercase tracking-wide">
                            Último / Frecuencia
                          </div>
                          <div className="text-[14px] font-semibold text-ink tabular-nums mt-0.5">
                            {formatDateShort(asset.lastServiceDate)}
                          </div>
                          <div className="text-[12px] text-ink-muted tabular-nums">
                            Cada {asset.intervalMonths}{' '}
                            {asset.intervalMonths === 1 ? 'mes' : 'meses'}
                          </div>
                        </div>
                      </div>

                      {/* Linked Technician */}
                      {asset.contactName && (
                        <div className="flex items-center justify-between gap-2 text-[13px]">
                          <div className="text-ink-muted truncate">
                            Técnico:{' '}
                            <span className="font-semibold text-ink">{asset.contactName}</span>
                          </div>
                          {techTel && (
                            <a
                              href={techTel}
                              className="pressable inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-subtle border border-line text-[12px] font-semibold text-ink hover:bg-elevated shrink-0"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>Llamar</span>
                            </a>
                          )}
                        </div>
                      )}

                      {/* Warranty */}
                      {(asset.warrantyExpiry || asset.warrantyPhotoUrl) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-subtle/70 border border-line">
                          <div className="flex items-center gap-2 min-w-0">
                            <ShieldCheck
                              className={`w-4 h-4 shrink-0 ${
                                asset.warrantyActive ? 'text-success' : 'text-ink-subtle'
                              }`}
                            />
                            <span className="text-[12.5px] text-ink-muted truncate">
                              {asset.warrantyExpiry
                                ? asset.warrantyActive
                                  ? `Garantía hasta ${formatDateShort(asset.warrantyExpiry)}`
                                  : `Garantía vencida (${formatDateShort(asset.warrantyExpiry)})`
                                : 'Póliza guardada'}
                            </span>
                          </div>

                          {asset.warrantyPhotoUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                setLightboxTitle(`Garantía · ${asset.name}`);
                                setLightboxUrl(asset.warrantyPhotoUrl);
                              }}
                              className="pressable inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface border border-line text-[12px] font-semibold text-ink hover:bg-elevated cursor-pointer"
                            >
                              <FileImage className="w-3.5 h-3.5" />
                              <span>Ver póliza</span>
                            </button>
                          )}
                        </div>
                      )}

                      {asset.notes && (
                        <p className="text-[13px] text-ink-muted leading-relaxed">{asset.notes}</p>
                      )}
                    </div>

                    {!isReadOnlyOffline && (
                      <Button
                        type="button"
                        variant={asset.status === 'OVERDUE' ? 'primary' : 'secondary'}
                        size="md"
                        onClick={() => openCompleteSheet(asset)}
                        className="w-full"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Servicio realizado</span>
                      </Button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Contact Sheet */}
      <ResponsiveSheet
        open={contactSheetOpen}
        onOpenChange={setContactSheetOpen}
        size="lg"
        title={editingContact ? 'Editar contacto' : 'Nuevo contacto'}
        description="Disponible sin señal en el directorio offline de toda la familia"
      >
        <form onSubmit={handleSaveContact} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">
                Nombre del proveedor o técnico *
              </label>
              <input
                type="text"
                required
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                placeholder="Ej. Gas Zeta Mérida / Técnico Climas Carlos"
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Categoría *</label>
              <select
                value={cType}
                onChange={(e) => setCType(e.target.value as ServiceType)}
                className={INPUT_CLASS}
              >
                {SERVICE_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {SERVICE_TYPE_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Teléfono</label>
              <input
                type="tel"
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                placeholder="999 123 4567"
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[13px] font-medium text-ink-muted">WhatsApp</label>
                {cPhone.trim() && cWhatsapp !== cPhone && (
                  <button
                    type="button"
                    onClick={() => setCWhatsapp(cPhone.trim())}
                    className="text-[12px] font-semibold text-ink-muted hover:text-ink underline cursor-pointer"
                  >
                    Igual al teléfono
                  </button>
                )}
              </div>
              <input
                type="tel"
                value={cWhatsapp}
                onChange={(e) => setCWhatsapp(e.target.value)}
                placeholder="999 123 4567"
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">
                Número de cuenta / contrato
              </label>
              <input
                type="text"
                value={cAccount}
                onChange={(e) => setCAccount(e.target.value)}
                placeholder="Ej. Contrato JAPAY o cliente gas"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">
                Horario o días de reparto
              </label>
              <input
                type="text"
                value={cSchedule}
                onChange={(e) => setCSchedule(e.target.value)}
                placeholder="Ej. Lun a Sáb 8:00 AM – 6:00 PM"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Notas</label>
              <textarea
                rows={2}
                value={cNotes}
                onChange={(e) => setCNotes(e.target.value)}
                placeholder="Referencias, precios usuales o detalles importantes"
                className={`${INPUT_CLASS} py-2.5 min-h-[76px]`}
              />
            </div>
          </div>

          <div className="flex items-center justify-between px-3.5 py-3 rounded-xl bg-subtle border border-line">
            <div>
              <div className="text-[14px] font-semibold text-ink">Marcar como favorito</div>
              <div className="text-[12px] text-ink-muted">Aparece primero en el directorio</div>
            </div>
            <Switch checked={cFavorite} onCheckedChange={setCFavorite} />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-2">
            {editingContact ? (
              confirmDeleteContact ? (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    loading={cSaving}
                    onClick={handleDeleteContact}
                  >
                    Confirmar eliminar
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmDeleteContact(false)}
                  >
                    Cancelar
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmDeleteContact(true)}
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
                size="md"
                onClick={() => setContactSheetOpen(false)}
                className="flex-1 sm:flex-initial"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="md"
                loading={cSaving}
                className="flex-1 sm:flex-initial"
              >
                {editingContact ? 'Guardar cambios' : 'Agregar contacto'}
              </Button>
            </div>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Create / Edit Maintenance Sheet */}
      <ResponsiveSheet
        open={assetSheetOpen}
        onOpenChange={setAssetSheetOpen}
        size="lg"
        title={editingAsset ? 'Editar equipo y garantía' : 'Nuevo equipo o mantenimiento'}
        description="Programa recordatorios preventivos y respalda pólizas de garantía"
      >
        <form onSubmit={handleSaveAsset} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Nombre del equipo *</label>
              <input
                type="text"
                required
                value={aName}
                onChange={(e) => setAName(e.target.value)}
                placeholder="Ej. Minisplit Sala Inverter / Tinaco Azotea"
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Categoría *</label>
              <select
                value={aCategory}
                onChange={(e) => setACategory(e.target.value as AssetCategory)}
                className={INPUT_CLASS}
              >
                {ASSET_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {ASSET_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">
                Cada cuántos meses *
              </label>
              <input
                type="number"
                min={1}
                max={120}
                required
                value={aIntervalMonths}
                onChange={(e) => setAIntervalMonths(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Último servicio</label>
              <input
                type="date"
                value={aLastDate}
                onChange={(e) => setALastDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">
                Próximo servicio (opcional)
              </label>
              <input
                type="date"
                value={aNextDate}
                onChange={(e) => setANextDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Técnico habitual</label>
              <select
                value={aContactId}
                onChange={(e) => setAContactId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Sin asignar</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({SERVICE_TYPE_LABELS[c.serviceType]})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">
                Vencimiento de garantía
              </label>
              <input
                type="date"
                value={aWarrantyExpiry}
                onChange={(e) => setAWarrantyExpiry(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2 space-y-2">
              <label className="text-[13px] font-medium text-ink-muted">
                Foto de garantía / factura
              </label>
              {aWarrantyPreview ? (
                <div className="relative rounded-xl overflow-hidden border border-line bg-subtle">
                  <img
                    src={aWarrantyPreview}
                    alt="Póliza de garantía"
                    className="w-full max-h-52 object-contain bg-canvas"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setAWarrantyPath(null);
                      setAWarrantyPreview(null);
                    }}
                    className="pressable absolute top-2 right-2 w-8 h-8 rounded-lg bg-surface/90 border border-line text-ink flex items-center justify-center cursor-pointer"
                    aria-label="Quitar foto de garantía"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <CameraCaptureButton
                  onCaptured={handleWarrantyPhotoCaptured}
                  disabled={aUploadingPhoto}
                  labelCamera={aUploadingPhoto ? 'Subiendo...' : 'Foto de póliza'}
                  labelGallery="Galería"
                />
              )}
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-[13px] font-medium text-ink-muted">Notas</label>
              <textarea
                rows={2}
                value={aNotes}
                onChange={(e) => setANotes(e.target.value)}
                placeholder="Modelo, número de serie, tipo de gas o filtro..."
                className={`${INPUT_CLASS} py-2.5 min-h-[72px]`}
              />
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-2">
            {editingAsset ? (
              confirmDeleteAsset ? (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    loading={aSaving}
                    onClick={handleDeleteAsset}
                  >
                    Confirmar eliminar
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmDeleteAsset(false)}
                  >
                    Cancelar
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmDeleteAsset(true)}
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
                size="md"
                onClick={() => setAssetSheetOpen(false)}
                className="flex-1 sm:flex-initial"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="md"
                loading={aSaving}
                disabled={aUploadingPhoto}
                className="flex-1 sm:flex-initial"
              >
                {editingAsset ? 'Guardar cambios' : 'Registrar equipo'}
              </Button>
            </div>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Complete Maintenance Sheet */}
      <ResponsiveSheet
        open={Boolean(completingAsset)}
        onOpenChange={(open) => !open && setCompletingAsset(null)}
        title="Registrar servicio realizado"
        description={
          completingAsset
            ? `${completingAsset.name} · El próximo servicio se moverá +${completingAsset.intervalMonths} ${
                completingAsset.intervalMonths === 1 ? 'mes' : 'meses'
              }`
            : ''
        }
      >
        <form onSubmit={handleCompleteService} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-[13px] font-medium text-ink-muted flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              <span>Fecha del servicio</span>
            </label>
            <input
              type="date"
              required
              value={completeDate}
              onChange={(e) => setCompleteDate(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[13px] font-medium text-ink-muted">Notas (opcional)</label>
            <textarea
              rows={2}
              value={completeNotes}
              onChange={(e) => setCompleteNotes(e.target.value)}
              placeholder="Ej. Lavado de serpentín, cambio de filtros o recarga"
              className={`${INPUT_CLASS} py-2.5 min-h-[76px]`}
            />
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => setCompletingAsset(null)}
              className="flex-1"
            >
              Cancelar
            </Button>
            <Button type="submit" size="md" loading={completeSaving} className="flex-1">
              <CheckCircle2 className="w-4 h-4" />
              <span>Confirmar servicio</span>
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Warranty Photo Lightbox */}
      <ResponsiveSheet
        open={Boolean(lightboxUrl)}
        onOpenChange={(open) => !open && setLightboxUrl(null)}
        size="xl"
        title={lightboxTitle || 'Póliza de garantía'}
      >
        {lightboxUrl && (
          <div className="space-y-3">
            <div className="rounded-xl overflow-hidden border border-line bg-canvas">
              <img
                src={lightboxUrl}
                alt={lightboxTitle}
                className="w-full max-h-[70dvh] object-contain"
              />
            </div>
            <div className="flex justify-end">
              <Button type="button" variant="secondary" onClick={() => setLightboxUrl(null)}>
                Cerrar
              </Button>
            </div>
          </div>
        )}
      </ResponsiveSheet>
    </div>
  );
}
