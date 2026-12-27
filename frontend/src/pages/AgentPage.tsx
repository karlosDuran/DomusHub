import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Bot,
  Camera,
  Check,
  CheckCircle2,
  Cpu,
  History,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
  XCircle
} from 'lucide-react';
import { toast } from 'sonner';
import {
  AgentActionType,
  agentApi,
  AgentConversationSummary,
  AgentMessage,
  AgentPendingAction
} from '../api/agentDashboard';
import { receiptsApi } from '../api/receipts';
import { Button } from '../components/ui/Button';
import { ResponsiveSheet } from '../components/ui/ResponsiveSheet';

const QUICK_PROMPTS = [
  '¿Qué está por caducar?',
  '¿Cuánto gastamos este mes?',
  '¿Qué tareas me faltan?',
  'Teléfono del gas',
  '¿Qué cocinamos hoy?',
  'Agrega 1 cartón de huevos a la lista'
];

const TOOL_LABELS: Record<string, string> = {
  get_tasks_summary: 'Tareas',
  query_expenses: 'Gastos',
  query_inventory: 'Inventario',
  get_shopping_list: 'Lista de compras',
  get_upcoming_bills_and_cfe: 'Servicios y CFE',
  get_calendar_agenda: 'Calendario',
  find_free_family_time: 'Espacios libres',
  search_directory: 'Directorio',
  get_weekly_menu_and_available_ingredients: 'Menú y recetas',
  propose_inventory_adjust: 'Propuesta inventario',
  propose_add_shopping_item: 'Propuesta compras',
  propose_task_status_change: 'Propuesta tarea',
  propose_calendar_event: 'Propuesta evento'
};

const ACTION_TYPE_LABELS: Record<AgentActionType, string> = {
  INVENTORY_ADJUST: 'Ajuste de inventario',
  ADD_SHOPPING_ITEM: 'Lista de Compras',
  TASK_STATUS_CHANGE: 'Estado de tarea',
  CREATE_CALENDAR_EVENT: 'Nuevo evento en calendario'
};

export function AgentPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [conversations, setConversations] = useState<AgentConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [actions, setActions] = useState<AgentPendingAction[]>([]);
  const [activeModel, setActiveModel] = useState<string>('IA local');
  const [queueBusy, setQueueBusy] = useState(false);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [resolvingActionId, setResolvingActionId] = useState<number | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const prefilledRef = useRef(false);

  const loadConversations = useCallback(async () => {
    try {
      const list = await agentApi.listConversations();
      setConversations(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  const openConversation = useCallback(async (id: number) => {
    try {
      const detail = await agentApi.getConversation(id);
      setActiveConvId(detail.id);
      setMessages(detail.messages);
      setActions(detail.actions);
      if (detail.activeAgentModel) setActiveModel(detail.activeAgentModel);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo abrir la conversación.');
    }
  }, []);

  useEffect(() => {
    loadConversations();
    receiptsApi
      .queueStatus()
      .then((q) => {
        setQueueBusy(q.busy);
        if (q.activeModel) setActiveModel(q.activeModel);
      })
      .catch(() => {});
  }, [loadConversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, actions.length, sending]);

  const sendMessage = useCallback(
    async (textOverride?: string) => {
      const text = (textOverride ?? input).trim();
      if (!text || sending) return;

      setInput('');
      setSending(true);

      const optimisticUser: AgentMessage = {
        id: -Date.now(),
        role: 'USER',
        content: text,
        modelUsed: null,
        toolsUsed: [],
        latencyMs: null,
        createdAt: new Date().toISOString()
      };
      setMessages((prev) => [...prev, optimisticUser]);

      try {
        const res = await agentApi.chat({
          conversationId: activeConvId,
          message: text
        });
        setActiveConvId(res.conversationId);
        if (res.assistantMessage.modelUsed) {
          setActiveModel(res.assistantMessage.modelUsed);
        }
        setMessages((prev) => [...prev, res.assistantMessage]);
        if (res.createdActions.length > 0) {
          setActions((prev) => [...prev, ...res.createdActions]);
        }
        await loadConversations();
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
        setInput(text);
        toast.error(
          err instanceof Error
            ? err.message
            : 'No se pudo comunicar con el Agente IA local.'
        );
      } finally {
        setSending(false);
      }
    },
    [activeConvId, input, loadConversations, sending]
  );

  // Support deep link /agente?q=...
  useEffect(() => {
    const q = searchParams.get('q');
    if (q && !prefilledRef.current) {
      prefilledRef.current = true;
      searchParams.delete('q');
      setSearchParams(searchParams, { replace: true });
      sendMessage(q);
    }
  }, [searchParams, setSearchParams, sendMessage]);

  const startNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setActions([]);
    setHistoryOpen(false);
  };

  const handleDeleteConversation = async (id: number) => {
    try {
      await agentApi.deleteConversation(id);
      if (activeConvId === id) {
        startNewChat();
      }
      await loadConversations();
      toast.success('Conversación eliminada');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar.');
    }
  };

  const handleConfirmAction = async (action: AgentPendingAction) => {
    setResolvingActionId(action.id);
    try {
      const updated = await agentApi.confirmAction(action.id);
      setActions((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      toast.success(updated.resultMessage || 'Acción confirmada');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo confirmar la acción.');
    } finally {
      setResolvingActionId(null);
    }
  };

  const handleCancelAction = async (action: AgentPendingAction) => {
    setResolvingActionId(action.id);
    try {
      const updated = await agentApi.cancelAction(action.id);
      setActions((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      toast.info('Acción cancelada');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cancelar.');
    } finally {
      setResolvingActionId(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage();
  };

  return (
    <div className="flex flex-col min-h-[calc(100dvh-11rem)] md:min-h-[calc(100dvh-6rem)] max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-line">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.03em] text-ink">
              Agente IA Familiar
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-subtle border border-line text-[11.5px] font-semibold text-ink-muted">
              <Cpu className="w-3.5 h-3.5" />
              <span>{activeModel}</span>
            </span>
          </div>
          <p className="text-[13.5px] text-ink-muted mt-0.5">
            Consulta datos reales de CasaHub. Cualquier cambio siempre pide tu confirmación.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setHistoryOpen(true)}
          >
            <History className="w-4 h-4" />
            <span>Historial ({conversations.length})</span>
          </Button>
          <Button type="button" size="sm" onClick={startNewChat}>
            <Plus className="w-4 h-4" />
            <span>Nuevo chat</span>
          </Button>
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 py-5 space-y-4 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="surface-card rounded-2xl p-6 sm:p-8 text-center space-y-5 my-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-subtle border border-line flex items-center justify-center text-ink">
              <Bot className="w-6 h-6" strokeWidth={1.8} />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-ink">
                ¿En qué te ayudo hoy en casa?
              </h2>
              <p className="text-[13.5px] text-ink-muted max-w-md mx-auto">
                Pregúntame sobre caducidades, gastos del mes, tareas pendientes, teléfonos del directorio o pídemelo para agregar a la Lista de Compras.
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-2 pt-1">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => sendMessage(prompt)}
                  className="pressable min-h-[38px] px-3.5 py-2 rounded-xl bg-subtle border border-line text-[13px] font-medium text-ink hover:bg-elevated hover:border-line-strong transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            {messages.map((msg) => {
              const isUser = msg.role === 'USER';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[90%] sm:max-w-[80%] space-y-2 ${
                      isUser
                        ? 'bg-accent text-accent-fg rounded-2xl rounded-br-md px-4 py-3'
                        : 'surface-card rounded-2xl rounded-bl-md px-4 py-3.5 text-ink'
                    }`}
                  >
                    <div className="text-[14.5px] leading-relaxed whitespace-pre-wrap break-words">
                      {msg.content}
                    </div>

                    {!isUser && (msg.toolsUsed.length > 0 || msg.latencyMs) && (
                      <div className="pt-2 border-t border-line flex flex-wrap items-center gap-1.5 text-[11px] text-ink-subtle">
                        {msg.toolsUsed.map((t) => (
                          <span
                            key={t}
                            className="px-2 py-0.5 rounded-md bg-subtle border border-line text-ink-muted font-medium"
                          >
                            {TOOL_LABELS[t] || t}
                          </span>
                        ))}
                        {msg.latencyMs != null && (
                          <span className="ml-auto tabular-nums">
                            {(msg.latencyMs / 1000).toFixed(1)} s · {msg.modelUsed}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Pending / Blocked / Resolved Action Cards */}
            {actions.length > 0 && (
              <div className="space-y-2.5 pt-1">
                {actions.map((action) => {
                  const busy = resolvingActionId === action.id;

                  if (action.status === 'BLOCKED_PHOTO') {
                    return (
                      <div
                        key={action.id}
                        className="rounded-2xl border border-warning/35 bg-warning-soft/50 p-4 space-y-3"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 rounded-xl bg-warning-soft text-warning flex items-center justify-center shrink-0">
                            <ShieldAlert className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="text-[12px] font-semibold uppercase tracking-wide text-warning">
                              Foto obligatoria requerida
                            </div>
                            <div className="text-[14.5px] font-semibold text-ink">
                              {action.summary}
                            </div>
                            <p className="text-[13px] text-ink-muted">
                              {action.resultMessage ||
                                'Esta tarea exige evidencia fotográfica y no puede completarse desde el chat.'}
                            </p>
                          </div>
                        </div>

                        <Button
                          type="button"
                          size="md"
                          onClick={() => navigate('/tareas')}
                          className="w-full sm:w-auto"
                        >
                          <Camera className="w-4 h-4" />
                          <span>Tomar foto para completar</span>
                        </Button>
                      </div>
                    );
                  }

                  if (action.status === 'PENDING') {
                    return (
                      <div
                        key={action.id}
                        className="surface-card rounded-2xl border-line-strong p-4 space-y-3"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 rounded-xl bg-subtle border border-line text-ink flex items-center justify-center shrink-0">
                            <Sparkles className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-subtle">
                              Confirmar · {ACTION_TYPE_LABELS[action.actionType]}
                            </div>
                            <div className="text-[14.5px] font-semibold text-ink">
                              {action.summary}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <Button
                            type="button"
                            size="sm"
                            loading={busy}
                            onClick={() => handleConfirmAction(action)}
                            className="flex-1 sm:flex-initial"
                          >
                            {!busy && <Check className="w-4 h-4" />}
                            <span>Confirmar</span>
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={busy}
                            onClick={() => handleCancelAction(action)}
                            className="flex-1 sm:flex-initial"
                          >
                            <X className="w-4 h-4" />
                            <span>Cancelar</span>
                          </Button>
                        </div>
                      </div>
                    );
                  }

                  const confirmed = action.status === 'CONFIRMED';
                  return (
                    <div
                      key={action.id}
                      className="rounded-2xl border border-line bg-subtle/70 px-4 py-3 flex items-start gap-3"
                    >
                      {confirmed ? (
                        <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-ink-subtle shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 text-[13px]">
                        <div className="font-semibold text-ink">{action.summary}</div>
                        {action.resultMessage && (
                          <div className="text-ink-muted mt-0.5">{action.resultMessage}</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="surface-card rounded-2xl rounded-bl-md px-4 py-3 flex items-center gap-2.5 text-[13.5px] text-ink-muted">
                  <div className="w-4 h-4 rounded-full border-2 border-ink border-t-transparent animate-spin shrink-0" />
                  <span>
                    {queueBusy
                      ? 'Esperando turno en GPU RTX 3060...'
                      : `Consultando CasaHub con ${activeModel}...`}
                  </span>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="sticky bottom-20 md:bottom-4 pt-3 bg-gradient-to-t from-canvas via-canvas to-transparent"
      >
        <div className="surface-card rounded-2xl p-2 flex items-end gap-2">
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder="Pregunta sobre inventario, gastos, tareas, calendario o pide una acción..."
            className="flex-1 min-h-[44px] max-h-32 px-3 py-2.5 bg-transparent text-[16px] sm:text-[14.5px] text-ink placeholder:text-ink-subtle focus:outline-none resize-none"
          />
          <Button
            type="submit"
            size="icon"
            loading={sending}
            disabled={!input.trim() || sending}
            aria-label="Enviar mensaje"
            className="w-11 h-11 rounded-xl shrink-0"
          >
            {!sending && <Send className="w-4 h-4" />}
          </Button>
        </div>
      </form>

      {/* Conversations History Sheet */}
      <ResponsiveSheet
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        size="md"
        title="Historial de consultas"
        description="Conversaciones privadas de tu perfil"
      >
        <div className="space-y-2">
          {conversations.length === 0 ? (
            <div className="rounded-xl border border-line bg-subtle p-6 text-center text-[13.5px] text-ink-muted">
              Aún no tienes conversaciones guardadas.
            </div>
          ) : (
            conversations.map((c) => {
              const active = c.id === activeConvId;
              return (
                <div
                  key={c.id}
                  className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                    active ? 'bg-subtle border-ink' : 'bg-surface border-line'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      openConversation(c.id);
                      setHistoryOpen(false);
                    }}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="text-[14px] font-semibold text-ink truncate">{c.title}</div>
                    <div className="text-[11.5px] text-ink-subtle tabular-nums">
                      {new Intl.DateTimeFormat('es-MX', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit'
                      }).format(new Date(c.updatedAt))}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteConversation(c.id)}
                    aria-label="Eliminar conversación"
                    className="pressable w-9 h-9 rounded-lg flex items-center justify-center text-ink-subtle hover:text-danger hover:bg-subtle shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </ResponsiveSheet>
    </div>
  );
}
