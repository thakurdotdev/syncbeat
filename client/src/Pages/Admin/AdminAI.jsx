import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  KeyRound,
  Loader2,
  Pencil,
  Plug,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
  Zap,
} from "lucide-react"
import { useEffect, useState } from "react"
import EmptyState from "@/components/music/EmptyState"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  useAiAdmin,
  useAiUsage,
  useDeleteAiProvider,
  useTestAiProvider,
  useUpdateAiFeature,
  useUpdateAiProvider,
} from "@/hooks/queries/useAiQueries"
import { cn } from "@/lib/utils"
import AiProviderDialog from "./AiProviderDialog"
import { AdminPageHeader, Panel, StatCard, TableShell, Td, Th } from "./components"

const AUTO = "auto"

const usd = (value) => {
  const n = Number(value) || 0
  if (n === 0) return "$0"
  return n < 0.01 ? `$${n.toFixed(5)}` : `$${n.toFixed(2)}`
}
const num = (value) => new Intl.NumberFormat("en-IN").format(Number(value) || 0)
const ago = (value) => {
  if (!value) return "never"
  const s = Math.round((Date.now() - new Date(value).getTime()) / 1000)
  if (s < 60) return "just now"
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 86400) return `${Math.round(s / 3600)} h ago`
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
}

/* ------------------------------------------------------------------ */
/* Providers                                                           */
/* ------------------------------------------------------------------ */

const TestStatus = ({ provider }) => {
  if (!provider.lastTestAt) return <span className="text-xs text-muted-foreground">Not tested yet</span>
  return (
    <span
      className={cn(
        "flex items-start gap-1.5 text-xs",
        provider.lastTestOk ? "text-emerald-600 dark:text-emerald-400" : "text-destructive",
      )}
    >
      {provider.lastTestOk ? (
        <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0" />
      ) : (
        <XCircle className="mt-px h-3.5 w-3.5 shrink-0" />
      )}
      <span className="min-w-0 break-words">
        {provider.lastTestMessage} · {ago(provider.lastTestAt)}
      </span>
    </span>
  )
}

const ProviderCard = ({ provider, rank, onEdit, onDelete }) => {
  const test = useTestAiProvider()
  const update = useUpdateAiProvider()

  const toggle = (isEnabled) =>
    update.mutate({
      id: provider.id,
      name: provider.name,
      kind: provider.kind,
      baseUrl: provider.baseUrl,
      defaultModel: provider.defaultModel,
      priority: provider.priority,
      inputPricePerM: provider.inputPricePerM,
      outputPricePerM: provider.outputPricePerM,
      isEnabled,
    })

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-2xl border border-border/60 bg-card p-4",
        !provider.isEnabled && "opacity-60",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-muted px-1.5 text-xs font-semibold tabular-nums">
              #{rank}
            </span>
            <h3 className="truncate font-semibold">{provider.name}</h3>
            <Badge variant="outline">{provider.kindLabel}</Badge>
          </div>
          <p className="mt-1 truncate text-sm text-muted-foreground">
            Model <span className="font-mono text-foreground">{provider.defaultModel}</span>
          </p>
        </div>
        <Switch
          checked={provider.isEnabled}
          onCheckedChange={toggle}
          disabled={update.isPending}
          aria-label={`${provider.isEnabled ? "Disable" : "Enable"} ${provider.name}`}
        />
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        <dt className="text-muted-foreground">API key</dt>
        <dd className="flex items-center gap-1 font-mono">
          <KeyRound className="h-3 w-3 text-muted-foreground" />
          {provider.hasKey ? provider.keyHint : "none"}
        </dd>
        <dt className="text-muted-foreground">Price / 1M tokens</dt>
        <dd>
          {provider.inputPricePerM === null && provider.outputPricePerM === null
            ? "not set"
            : `${usd(provider.inputPricePerM)} in · ${usd(provider.outputPricePerM)} out`}
        </dd>
        <dt className="text-muted-foreground">Endpoint</dt>
        <dd className="truncate" title={provider.baseUrl}>
          {provider.baseUrl.replace(/^https?:\/\//, "")}
        </dd>
      </dl>

      <TestStatus provider={provider} />

      <div className="mt-auto flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => test.mutate({ id: provider.id })}
          disabled={test.isPending}
        >
          {test.isPending ? <Loader2 className="animate-spin" /> : <Plug />}
          Test connection
        </Button>
        <Button size="sm" variant="outline" onClick={() => onEdit(provider)}>
          <Pencil /> Edit
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive hover:text-destructive"
          onClick={() => onDelete(provider)}
        >
          <Trash2 /> Delete
        </Button>
      </div>
    </div>
  )
}

const ProvidersTab = ({ data }) => {
  const [dialog, setDialog] = useState({ open: false, provider: null })
  const [toDelete, setToDelete] = useState(null)
  const remove = useDeleteAiProvider()

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Features try providers in priority order. If one fails (bad key, limit reached, outage),
          the next one is used automatically and the failed one is skipped for a minute.
        </p>
        <Button onClick={() => setDialog({ open: true, provider: null })}>
          <Plus /> Add provider
        </Button>
      </div>

      {data.providers.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No AI providers yet"
          description={
            data.envProvider
              ? "A provider set in the server environment is being used. Add one here to manage it from the portal."
              : "Until you add one, AI features run in Smart mode (rule-based picks, no AI text)."
          }
          action={{ label: "Add provider", onClick: () => setDialog({ open: true, provider: null }) }}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.providers.map((p, i) => (
            <ProviderCard
              key={p.id}
              provider={p}
              rank={i + 1}
              onEdit={(provider) => setDialog({ open: true, provider })}
              onDelete={setToDelete}
            />
          ))}
        </div>
      )}

      <AiProviderDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        provider={dialog.provider}
        kinds={data.kinds}
      />

      <AlertDialog open={Boolean(toDelete)} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {toDelete?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Its saved key is deleted too. Features using it will switch to the next provider.
              Past usage stays in the usage report.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => remove.mutate(toDelete?.id)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Features                                                            */
/* ------------------------------------------------------------------ */

const FeatureCard = ({ feature, providers }) => {
  const [form, setForm] = useState(feature)
  const save = useUpdateAiFeature()
  useEffect(() => setForm(feature), [feature])

  const provider = providers.find((p) => p.id === form.providerId)
  const enabledProviders = providers.filter((p) => p.isEnabled)
  const dirty =
    form.isEnabled !== feature.isEnabled ||
    form.providerId !== feature.providerId ||
    (form.model || "") !== (feature.model || "") ||
    form.allowFallback !== feature.allowFallback

  const mode = !form.isEnabled ? "off" : enabledProviders.length ? "ai" : "smart"

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{feature.label}</h3>
            <Badge variant={mode === "ai" ? "default" : "secondary"}>
              {mode === "ai" ? "AI" : mode === "smart" ? "Smart mode" : "Off"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{feature.description}</p>
        </div>
        <Switch
          checked={form.isEnabled}
          onCheckedChange={(isEnabled) => setForm((f) => ({ ...f, isEnabled }))}
          aria-label={`Turn ${feature.label} ${form.isEnabled ? "off" : "on"}`}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`fp-${feature.key}`}>Provider</Label>
          <Select
            value={form.providerId ? String(form.providerId) : AUTO}
            onValueChange={(v) =>
              setForm((f) => ({ ...f, providerId: v === AUTO ? null : Number(v), model: null }))
            }
            disabled={!form.isEnabled}
          >
            <SelectTrigger id={`fp-${feature.key}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={AUTO}>Automatic (by priority)</SelectItem>
              {providers.map((p) => (
                <SelectItem key={p.id} value={String(p.id)} disabled={!p.isEnabled}>
                  {p.name}
                  {!p.isEnabled ? " (disabled)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`fm-${feature.key}`}>Model</Label>
          <Input
            id={`fm-${feature.key}`}
            value={form.model || ""}
            onChange={(e) => setForm((f) => ({ ...f, model: e.target.value || null }))}
            placeholder={provider ? `${provider.defaultModel} (default)` : "Each provider's default"}
            disabled={!form.isEnabled || !form.providerId}
          />
        </div>
      </div>

      <label className="flex items-center justify-between gap-3 text-sm">
        <span>
          Fall back to other providers if this one fails
          <span className="block text-xs text-muted-foreground">
            If all AI fails, the feature still works in Smart mode.
          </span>
        </span>
        <Switch
          checked={form.allowFallback}
          onCheckedChange={(allowFallback) => setForm((f) => ({ ...f, allowFallback }))}
          disabled={!form.isEnabled || !form.providerId}
          aria-label="Allow fallback"
        />
      </label>

      <div className="flex justify-end">
        <Button
          size="sm"
          disabled={!dirty || save.isPending}
          onClick={() => save.mutate({ key: feature.key, ...form })}
        >
          {save.isPending && <Loader2 className="animate-spin" />}
          Save
        </Button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Usage                                                               */
/* ------------------------------------------------------------------ */

const DailyBars = ({ daily, days }) => {
  // Fill missing days so the chart has an even time axis
  const byDay = new Map(daily.map((d) => [d.day, d]))
  const series = Array.from({ length: Math.min(days, 30) }, (_, i) => {
    const date = new Date()
    date.setDate(date.getDate() - (Math.min(days, 30) - 1 - i))
    const key = date.toISOString().slice(0, 10)
    return { key, label: date.toLocaleDateString("en-IN", { day: "numeric", month: "short" }), ...byDay.get(key) }
  })
  const max = Math.max(1, ...series.map((d) => d.calls || 0))

  return (
    <div>
      <div className="flex h-36 items-end gap-1" role="img" aria-label="AI calls per day">
        {series.map((d) => (
          <div
            key={d.key}
            className="group relative flex h-full flex-1 flex-col items-center justify-end"
            title={`${d.label}: ${d.calls || 0} calls${d.failed ? `, ${d.failed} failed` : ""}`}
          >
            <div
              className="w-full max-w-10 rounded-t bg-primary/80"
              style={{ height: `${((d.calls || 0) - (d.failed || 0)) / max * 100}%` }}
            />
            {d.failed > 0 && (
              <div className="w-full max-w-10 bg-destructive/70" style={{ height: `${(d.failed / max) * 100}%` }} />
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
        <span>{series[0]?.label}</span>
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm bg-primary/80" /> successful
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm bg-destructive/70" /> failed
          </span>
        </span>
        <span>{series.at(-1)?.label}</span>
      </div>
    </div>
  )
}

const UsageTab = () => {
  const [days, setDays] = useState("7")
  const { data, isLoading } = useAiUsage(Number(days))

  if (isLoading || !data) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
    )
  }

  const t = data.totals
  const successRate = t.calls ? Math.round((t.successCalls / t.calls) * 100) : 0

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Cost is estimated from the prices set on each provider.</p>
        <Select value={days} onValueChange={setDays}>
          <SelectTrigger className="w-36" aria-label="Period">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1">Last 24 hours</SelectItem>
            <SelectItem value="7">Last 7 days</SelectItem>
            <SelectItem value="30">Last 30 days</SelectItem>
            <SelectItem value="90">Last 90 days</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="AI calls" value={num(t.calls)} hint={`${successRate}% successful`} icon={Activity} />
        <StatCard
          label="Tokens"
          value={num(t.promptTokens + t.completionTokens)}
          hint={`${num(t.promptTokens)} in · ${num(t.completionTokens)} out`}
          icon={Zap}
        />
        <StatCard label="Estimated cost" value={usd(t.costUsd)} hint="USD" icon={CircleDollarSign} />
        <StatCard
          label="Avg response time"
          value={t.avgLatencyMs ? `${(t.avgLatencyMs / 1000).toFixed(1)}s` : "–"}
          hint={`${num(t.fallbackCalls)} calls saved by fallback`}
          icon={Clock}
        />
      </div>

      <Panel title="Calls per day">
        <DailyBars daily={data.daily} days={data.days} />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="By provider">
          {data.byProvider.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No calls in this period</p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-border/60">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    <Th>Provider</Th>
                    <Th className="text-right">Calls</Th>
                    <Th className="text-right">Tokens</Th>
                    <Th className="text-right">Cost</Th>
                    <Th className="text-right">Avg time</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.byProvider.map((p) => (
                    <tr key={`${p.providerId}-${p.name}`}>
                      <Td className="font-medium">{p.name}</Td>
                      <Td className="text-right tabular-nums">
                        {num(p.calls)}
                        {p.calls !== p.successCalls && (
                          <span className="block text-xs text-destructive">{p.calls - p.successCalls} failed</span>
                        )}
                      </Td>
                      <Td className="text-right tabular-nums">{num(p.tokens)}</Td>
                      <Td className="text-right tabular-nums">{usd(p.costUsd)}</Td>
                      <Td className="text-right tabular-nums">
                        {p.avgLatencyMs ? `${(p.avgLatencyMs / 1000).toFixed(1)}s` : "–"}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <Panel title="By feature">
          {data.byFeature.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No calls in this period</p>
          ) : (
            <ul className="space-y-3">
              {data.byFeature.map((f) => (
                <li key={f.feature}>
                  <div className="flex justify-between text-sm">
                    <span className="font-medium">{f.label}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {num(f.calls)} calls · {usd(f.costUsd)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${(f.calls / Math.max(1, t.calls)) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Latest calls">
        {data.recent.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No AI calls yet</p>
        ) : (
          <TableShell>
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Feature</Th>
                <Th>Provider · model</Th>
                <Th>User</Th>
                <Th className="text-right">Tokens</Th>
                <Th className="text-right">Time</Th>
                <Th>Result</Th>
              </tr>
            </thead>
            <tbody>
              {data.recent.map((r) => (
                <tr key={r.id}>
                  <Td className="whitespace-nowrap text-muted-foreground">{ago(r.createdAt)}</Td>
                  <Td>{r.featureLabel}</Td>
                  <Td>
                    <span className="font-medium">{r.providerName || "–"}</span>
                    <span className="block font-mono text-xs text-muted-foreground">{r.model}</span>
                  </Td>
                  <Td>{r.userName || "–"}</Td>
                  <Td className="text-right tabular-nums">{num(r.promptTokens + r.completionTokens)}</Td>
                  <Td className="text-right tabular-nums">{(r.latencyMs / 1000).toFixed(1)}s</Td>
                  <Td>
                    {r.success ? (
                      <Badge variant="secondary" className="gap-1">
                        <CheckCircle2 className="h-3 w-3" /> OK{r.usedFallback ? " (fallback)" : ""}
                      </Badge>
                    ) : (
                      <span className="block max-w-56 text-xs text-destructive" title={r.error}>
                        {r.error}
                      </span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        )}
      </Panel>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

const AdminAI = () => {
  const { data, isLoading, isError, refetch } = useAiAdmin()

  return (
    <div>
      <AdminPageHeader
        title="AI settings"
        description="Connect AI providers, choose the model each feature uses, and watch usage and cost."
      />

      {isError ? (
        <EmptyState
          title="Couldn't load AI settings"
          action={{ label: "Retry", onClick: () => refetch() }}
        />
      ) : isLoading || !data ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-56 rounded-2xl" />
          ))}
        </div>
      ) : (
        <>
          {!data.keysSecretSet ? (
            <div className="mb-4 flex gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
              <p>
                <span className="font-medium">AI_KEYS_SECRET is not set on the server.</span> API
                keys are encrypted with it, so providers that need a key can't be saved until it is
                added to the server environment.
              </p>
            </div>
          ) : (
            <div className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              API keys are encrypted (AES-256-GCM) before they are stored and are never sent back to
              the browser.
            </div>
          )}

          <Tabs defaultValue="providers">
            <TabsList className="mb-4">
              <TabsTrigger value="providers">Providers ({data.providers.length})</TabsTrigger>
              <TabsTrigger value="features">Features</TabsTrigger>
              <TabsTrigger value="usage">Usage &amp; cost</TabsTrigger>
            </TabsList>
            <TabsContent value="providers">
              <ProvidersTab data={data} />
            </TabsContent>
            <TabsContent value="features">
              <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
                {data.features.map((f) => (
                  <FeatureCard key={f.key} feature={f} providers={data.providers} />
                ))}
              </div>
            </TabsContent>
            <TabsContent value="usage">
              <UsageTab />
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  )
}

export default AdminAI
