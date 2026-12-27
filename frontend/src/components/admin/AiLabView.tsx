import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  FlaskConical,
  RefreshCw,
  Save,
  WifiOff
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../api/client';
import {
  AiModelsResponse,
  BenchmarkReceiptResponse,
  receiptsApi
} from '../../api/receipts';
import { CompressedImageResult } from '../../utils/compressImage';
import { CameraCaptureButton } from '../CameraCaptureButton';
import { Button } from '../ui/Button';

const INPUT_CLASS =
  'w-full min-h-[46px] px-3.5 rounded-xl border border-line-strong bg-subtle text-[16px] sm:text-[14.5px] text-ink placeholder:text-ink-subtle focus:border-ink';

export function AiLabView() {
  const [data, setData] = useState<AiModelsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [visionModel, setVisionModel] = useState('gemma-4-12b');
  const [agentModel, setAgentModel] = useState('qwen3.5-9b');
  const [temperature, setTemperature] = useState('0.1');
  const [timeoutSec, setTimeoutSec] = useState('120');

  // Benchmark state
  const [benchModel, setBenchModel] = useState('gemma-4-12b');
  const [runningBench, setRunningBench] = useState(false);
  const [benchResult, setBenchResult] = useState<BenchmarkReceiptResponse | null>(null);

  const loadModels = async () => {
    setLoading(true);
    try {
      const res = await receiptsApi.adminModels();
      setData(res);
      setVisionModel(res.config.visionModel);
      setAgentModel(res.config.agentModel);
      setTemperature(String(res.config.visionTemperature));
      setTimeoutSec(String(res.config.visionTimeoutSec));
      setBenchModel(res.config.visionModel);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo cargar el Laboratorio de IA.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadModels();
  }, []);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await receiptsApi.adminUpdateConfig({
        visionModel,
        agentModel,
        visionTemperature: Number(temperature) || 0.1,
        visionTimeoutSec: Number(timeoutSec) || 120
      });
      toast.success('Configuración de IA aplicada al instante (sin reiniciar Docker)');
      await loadModels();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo guardar la configuración.');
    } finally {
      setSaving(false);
    }
  };

  const handleBenchmarkPhoto = async (compressed: CompressedImageResult) => {
    setRunningBench(true);
    setBenchResult(null);
    try {
      const res = await receiptsApi.adminBenchmarkReceipt(compressed.file, benchModel);
      setBenchResult(res);
      toast.success(
        `Prueba completada en ${(res.latencyMs / 1000).toFixed(1)}s (${res.items.length} artículos, sin guardar en BD)`
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error al probar el modelo.');
    } finally {
      setRunningBench(false);
    }
  };

  const modelIds = data?.models.map((m) => m.id) ?? [];
  const allOptions = Array.from(new Set([...modelIds, visionModel, agentModel, benchModel])).filter(
    Boolean
  );

  return (
    <div className="space-y-5">
      {/* Live Engine Status & Model Discovery */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-subtle border border-line flex items-center justify-center text-ink">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-[16px] font-bold text-ink">Motor IA local (RTX 3060)</h2>
              <p className="text-[12.5px] text-ink-muted tabular-nums">
                {data?.baseUrl ?? 'http://host.docker.internal:8080/v1'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {data && (
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold border ${
                  data.online
                    ? 'bg-ok-soft border-ok/25 text-ok'
                    : 'bg-danger-soft border-danger/25 text-danger'
                }`}
              >
                {data.online ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    En línea ({data.models.length} modelos)
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5" />
                    Sin conexión
                  </>
                )}
              </span>
            )}
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={loadModels}
              loading={loading}
              aria-label="Actualizar lista de modelos"
            >
              {!loading && <RefreshCw className="w-4 h-4" />}
            </Button>
          </div>
        </div>

        {data && data.models.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {data.models.map((m) => (
              <span
                key={m.id}
                className={`px-3 py-1.5 rounded-xl text-[12.5px] font-semibold border flex items-center gap-2 ${
                  m.loaded
                    ? 'bg-ok-soft border-ok/30 text-ok'
                    : 'bg-subtle border-line text-ink-muted'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    m.loaded ? 'bg-ok live-dot' : 'bg-ink-subtle'
                  }`}
                />
                <span>{m.id}</span>
                {m.loaded && <span className="text-[10.5px] opacity-80">VRAM</span>}
              </span>
            ))}
          </div>
        )}

        {/* Active Model Config Form */}
        <form onSubmit={handleSaveConfig} className="pt-4 border-t border-line space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ai-vis" className="block text-[13px] font-medium text-ink-muted mb-1.5">
                Modelo Visión (escaneo de recibos)
              </label>
              {allOptions.length > 0 ? (
                <select
                  id="ai-vis"
                  value={visionModel}
                  onChange={(e) => setVisionModel(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {allOptions.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="ai-vis"
                  type="text"
                  value={visionModel}
                  onChange={(e) => setVisionModel(e.target.value)}
                  className={INPUT_CLASS}
                />
              )}
            </div>

            <div>
              <label htmlFor="ai-ag" className="block text-[13px] font-medium text-ink-muted mb-1.5">
                Modelo Agente (chat familiar)
              </label>
              {allOptions.length > 0 ? (
                <select
                  id="ai-ag"
                  value={agentModel}
                  onChange={(e) => setAgentModel(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {allOptions.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="ai-ag"
                  type="text"
                  value={agentModel}
                  onChange={(e) => setAgentModel(e.target.value)}
                  className={INPUT_CLASS}
                />
              )}
            </div>

            <div>
              <label htmlFor="ai-temp" className="block text-[13px] font-medium text-ink-muted mb-1.5">
                Temperatura de extracción (0.0 – 1.5)
              </label>
              <input
                id="ai-temp"
                type="number"
                step="0.05"
                min="0"
                max="1.5"
                value={temperature}
                onChange={(e) => setTemperature(e.target.value)}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="ai-to" className="block text-[13px] font-medium text-ink-muted mb-1.5">
                Timeout de visión (segundos)
              </label>
              <input
                id="ai-to"
                type="number"
                min="15"
                max="600"
                value={timeoutSec}
                onChange={(e) => setTimeoutSec(e.target.value)}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" size="md" loading={saving}>
              {!saving && <Save className="w-4 h-4" />}
              <span>Guardar configuración IA</span>
            </Button>
          </div>
        </form>
      </section>

      {/* Receipt Benchmark Sandbox (zero DB writes) */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-subtle border border-line flex items-center justify-center text-ink">
            <FlaskConical className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-[16px] font-bold text-ink">Laboratorio de prueba de recibos</h2>
            <p className="text-[13px] text-ink-muted">
              Compara modelos en tu RTX 3060 (latencia, tok/s y JSON crudo) sin guardar nada en PostgreSQL.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div>
            <label htmlFor="bench-model" className="block text-[13px] font-medium text-ink-muted mb-1.5">
              Modelo a evaluar
            </label>
            <select
              id="bench-model"
              value={benchModel}
              onChange={(e) => setBenchModel(e.target.value)}
              className={INPUT_CLASS}
            >
              {allOptions.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </div>

          <CameraCaptureButton onCaptured={handleBenchmarkPhoto} disabled={runningBench} />
        </div>

        {runningBench && (
          <p className="text-[13.5px] font-semibold text-ink-muted animate-pulse">
            Ejecutando benchmark con {benchModel}...
          </p>
        )}

        {benchResult && (
          <div className="space-y-4 pt-3 border-t border-line">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
              <div className="p-3 rounded-xl bg-subtle border border-line">
                <div className="text-[11px] text-ink-subtle">Latencia</div>
                <div className="text-[18px] font-bold text-ink">
                  {(benchResult.latencyMs / 1000).toFixed(2)} s
                </div>
              </div>
              <div className="p-3 rounded-xl bg-subtle border border-line">
                <div className="text-[11px] text-ink-subtle">Velocidad</div>
                <div className="text-[18px] font-bold text-ink">
                  {benchResult.tokensPerSecond} tok/s
                </div>
              </div>
              <div className="p-3 rounded-xl bg-subtle border border-line">
                <div className="text-[11px] text-ink-subtle">Tienda / Total</div>
                <div className="text-[15px] font-bold text-ink truncate">
                  {benchResult.storeName} · ${benchResult.totalAmount}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-subtle border border-line">
                <div className="text-[11px] text-ink-subtle">Artículos</div>
                <div className="text-[18px] font-bold text-ink">{benchResult.items.length}</div>
              </div>
            </div>

            {benchResult.items.length > 0 && (
              <div className="rounded-xl border border-line divide-y divide-line overflow-hidden bg-surface">
                {benchResult.items.map((it, idx) => (
                  <div
                    key={idx}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[13px]"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-ink">{it.normalizedName}</span>
                      <span className="text-ink-subtle ml-2 text-[11.5px]">({it.matchSource})</span>
                    </div>
                    <span className="tabular-nums font-semibold text-ink shrink-0">
                      {it.quantity} × ${it.unitPrice} = ${it.subtotal}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <details className="rounded-xl bg-subtle/60 border border-line p-3">
              <summary className="text-[12.5px] font-semibold text-ink-muted cursor-pointer">
                Ver JSON crudo del modelo
              </summary>
              <pre className="mt-2 text-[11.5px] text-ink-muted overflow-x-auto whitespace-pre-wrap">
                {JSON.stringify(benchResult.rawJson, null, 2)}
              </pre>
            </details>
          </div>
        )}
      </section>
    </div>
  );
}
