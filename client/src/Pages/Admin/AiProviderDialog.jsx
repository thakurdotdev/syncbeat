import { ChevronDown, Download, Eye, EyeOff, Loader2 } from "lucide-react"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  useCreateAiProvider,
  useProviderModels,
  useUpdateAiProvider,
} from "@/hooks/queries/useAiQueries"
import { cn } from "@/lib/utils"

const CUSTOM_MODEL = "__custom__"

const priceFor = (kind, modelId) => {
  const match = kind?.recommendedModels?.find((m) => m.id === modelId)
  return {
    inputPricePerM:
      match?.inputPricePerM !== undefined && match?.inputPricePerM !== null
        ? String(match.inputPricePerM)
        : "",
    outputPricePerM:
      match?.outputPricePerM !== undefined && match?.outputPricePerM !== null
        ? String(match.outputPricePerM)
        : "",
  }
}

const emptyForm = (kind) => {
  const defaultModel = kind?.defaultModel || kind?.recommendedModels?.[0]?.id || ""
  return {
    kind: kind?.value || "openai",
    name: kind?.label || "OpenAI",
    baseUrl: "",
    apiKey: "",
    removeKey: false,
    defaultModel,
    priority: "10",
    ...priceFor(kind, defaultModel),
    isEnabled: true,
  }
}

const fromProvider = (p) => ({
  kind: p.kind,
  name: p.name,
  baseUrl: p.baseUrl,
  apiKey: "",
  removeKey: false,
  defaultModel: p.defaultModel,
  priority: String(p.priority),
  inputPricePerM: p.inputPricePerM ?? "",
  outputPricePerM: p.outputPricePerM ?? "",
  isEnabled: p.isEnabled,
})

const Field = ({ label, htmlFor, hint, children }) => (
  <div className="space-y-1.5">
    <Label htmlFor={htmlFor}>{label}</Label>
    {children}
    {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
  </div>
)

/** Add or edit an AI provider. Connection details and defaults are handled automatically. */
const AiProviderDialog = ({ open, onOpenChange, provider, kinds }) => {
  const isEdit = Boolean(provider)
  const [form, setForm] = useState(() => emptyForm(kinds?.[0]))
  const [showKey, setShowKey] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [useCustomModel, setUseCustomModel] = useState(false)
  const [models, setModels] = useState([])
  const create = useCreateAiProvider()
  const update = useUpdateAiProvider()
  const loadModels = useProviderModels()
  const isPending = create.isPending || update.isPending

  useEffect(() => {
    if (!open) return
    const nextKind = provider
      ? kinds?.find((k) => k.value === provider.kind)
      : kinds?.[0]
    const nextForm = provider ? fromProvider(provider) : emptyForm(nextKind)
    setForm(nextForm)
    setShowKey(false)
    setModels([])

    const presets = nextKind?.recommendedModels || []
    const isPreset = presets.some((m) => m.id === nextForm.defaultModel)
    setUseCustomModel(!presets.length || (Boolean(provider) && !isPreset))

    const hasCustomUrl =
      Boolean(provider) &&
      Boolean(nextKind?.baseUrl) &&
      Boolean(provider.baseUrl) &&
      provider.baseUrl !== nextKind.baseUrl
    setShowAdvanced(hasCustomUrl)
  }, [open, provider, kinds])

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e?.target ? e.target.value : e }))
  const kind = kinds?.find((k) => k.value === form.kind)
  const presets = kind?.recommendedModels || []
  const isCustom = form.kind === "custom"
  const selectedPreset = presets.find((m) => m.id === form.defaultModel)

  const onKindChange = (value) => {
    const next = kinds.find((k) => k.value === value)
    const nextPresets = next?.recommendedModels || []
    const nextDefault = next?.defaultModel || nextPresets[0]?.id || ""
    setUseCustomModel(nextPresets.length === 0)
    setModels([])
    setForm((f) => ({
      ...f,
      kind: value,
      name: kinds.some((k) => k.label === f.name) || !f.name ? next.label : f.name,
      defaultModel: nextDefault,
      ...priceFor(next, nextDefault),
      baseUrl: "",
    }))
  }

  const onModelSelect = (value) => {
    if (value === CUSTOM_MODEL) {
      setUseCustomModel(true)
      return
    }
    setUseCustomModel(false)
    setForm((f) => ({
      ...f,
      defaultModel: value,
      ...priceFor(kind, value),
    }))
  }

  const onSubmit = (e) => {
    e.preventDefault()
    const body = {
      ...form,
      name: form.name.trim() || kind?.label || "",
      baseUrl: form.baseUrl.trim() || null,
      apiKey: form.apiKey.trim() || null,
      defaultModel: form.defaultModel.trim() || kind?.defaultModel || "",
      priority: form.priority === "" ? 10 : Number(form.priority),
      inputPricePerM: form.inputPricePerM === "" ? null : Number(form.inputPricePerM),
      outputPricePerM: form.outputPricePerM === "" ? null : Number(form.outputPricePerM),
    }
    const options = { onSuccess: () => onOpenChange(false) }
    if (isEdit) update.mutate({ id: provider?.id, ...body }, options)
    else create.mutate(body, options)
  }

  const onLoadModels = () =>
    loadModels.mutate(provider?.id, {
      onSuccess: (list) => {
        setModels(list)
        setUseCustomModel(true)
      },
    })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit ${provider?.name}` : "Add AI provider"}</DialogTitle>
          <DialogDescription>
            Choose a provider and paste your API key. Connection settings and affordable defaults
            are handled automatically; keys are encrypted on the server.
          </DialogDescription>
        </DialogHeader>

        <form id="ai-provider-form" onSubmit={onSubmit} className="space-y-4">
          <Field label="Provider" htmlFor="ai-kind">
            <Select value={form.kind} onValueChange={onKindChange}>
              <SelectTrigger id="ai-kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {kinds?.map((k) => (
                  <SelectItem key={k.value} value={k.value}>
                    {k.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field
            label="API key"
            htmlFor="ai-key"
            hint={
              isEdit && provider?.hasKey
                ? `Saved key: ${provider.keyHint}. Leave empty to keep it.`
                : kind?.needsKey
                  ? "Required. Never shown again after saving."
                  : "Optional for this provider."
            }
          >
            <div className="flex gap-2">
              <Input
                id="ai-key"
                type={showKey ? "text" : "password"}
                value={form.apiKey}
                onChange={set("apiKey")}
                autoComplete="off"
                required={!isEdit && Boolean(kind?.needsKey)}
                placeholder={
                  isEdit && provider?.hasKey
                    ? "••••••••"
                    : kind?.keyPlaceholder || "Paste your API key"
                }
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? "Hide key" : "Show key"}
              >
                {showKey ? <EyeOff /> : <Eye />}
              </Button>
            </div>
            {isEdit && provider?.hasKey && !form.apiKey && (
              <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={form.removeKey}
                  onChange={(e) => setForm((f) => ({ ...f, removeKey: e.target.checked }))}
                />
                Remove the saved key
              </label>
            )}
          </Field>

          {isCustom && (
            <Field
              label="Base URL"
              htmlFor="ai-url"
              hint="Required for custom OpenAI-compatible endpoints."
            >
              <Input
                id="ai-url"
                value={form.baseUrl}
                onChange={set("baseUrl")}
                placeholder="https://example.com/v1"
                inputMode="url"
                required
              />
            </Field>
          )}

          <Field
            label="Model"
            htmlFor="ai-model"
            hint={
              useCustomModel
                ? presets.length
                  ? "Type any model ID supported by this provider."
                  : "Enter the model ID to use."
                : selectedPreset?.note || "Preselected affordable default."
            }
          >
            {presets.length > 0 && !useCustomModel ? (
              <div className="flex gap-2">
                <Select value={form.defaultModel} onValueChange={onModelSelect}>
                  <SelectTrigger id="ai-model" className="min-w-0 flex-1">
                    <SelectValue placeholder="Choose a model" />
                  </SelectTrigger>
                  <SelectContent>
                    {presets.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        <div className="flex flex-col text-left">
                          <span className="font-medium">{m.label}</span>
                          {m.note && (
                            <span className="text-[11px] text-muted-foreground">{m.note}</span>
                          )}
                        </div>
                      </SelectItem>
                    ))}
                    <SelectItem value={CUSTOM_MODEL}>Custom model ID…</SelectItem>
                  </SelectContent>
                </Select>
                {isEdit && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onLoadModels}
                    disabled={loadModels.isPending}
                    title="Load available models from provider"
                  >
                    {loadModels.isPending ? <Loader2 className="animate-spin" /> : <Download />}
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex gap-2">
                  <Input
                    id="ai-model"
                    value={form.defaultModel}
                    onChange={set("defaultModel")}
                    required
                    maxLength={120}
                    list="ai-model-options"
                    placeholder={kind?.defaultModel || "e.g. gpt-6-luna"}
                  />
                  {isEdit && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={onLoadModels}
                      disabled={loadModels.isPending}
                    >
                      {loadModels.isPending ? <Loader2 className="animate-spin" /> : <Download />}
                      Load
                    </Button>
                  )}
                </div>
                {presets.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onModelSelect(kind?.defaultModel || presets[0].id)}
                    className="text-xs text-primary hover:underline cursor-pointer"
                  >
                    Choose from recommended affordable models
                  </button>
                )}
              </div>
            )}
            <datalist id="ai-model-options">
              {models.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
            {models.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {models.length} models loaded. Start typing to pick one.
              </p>
            )}
          </Field>

          {isEdit && (
            <label className="flex items-center justify-between gap-3 rounded-lg border border-border/60 p-3">
              <span>
                <span className="block text-sm font-medium">Enabled</span>
                <span className="block text-xs text-muted-foreground">
                  Disabled providers are never called.
                </span>
              </span>
              <Switch
                checked={form.isEnabled}
                onCheckedChange={(v) => setForm((f) => ({ ...f, isEnabled: v }))}
                aria-label="Enabled"
              />
            </label>
          )}

          <div className="rounded-lg border border-border/60">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
              aria-expanded={showAdvanced}
            >
              <span>Advanced settings (optional)</span>
              <ChevronDown
                className={cn("h-4 w-4 transition-transform", showAdvanced && "rotate-180")}
              />
            </button>

            {showAdvanced && (
              <div className="space-y-4 border-t border-border/60 p-3">
                <Field label="Display name" htmlFor="ai-name">
                  <Input
                    id="ai-name"
                    value={form.name}
                    onChange={set("name")}
                    placeholder={kind?.label}
                    maxLength={60}
                  />
                </Field>

                {!isCustom && (
                  <Field
                    label="Custom base URL override"
                    htmlFor="ai-url"
                    hint="Handled automatically. Only change this if you use a proxy or custom endpoint."
                  >
                    <Input
                      id="ai-url"
                      value={form.baseUrl}
                      onChange={set("baseUrl")}
                      placeholder={kind?.baseUrl || "Handled automatically"}
                      inputMode="url"
                    />
                  </Field>
                )}

                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Priority" htmlFor="ai-priority" hint="Lower is tried first">
                    <Input
                      id="ai-priority"
                      type="number"
                      min={0}
                      max={1000}
                      value={form.priority}
                      onChange={set("priority")}
                    />
                  </Field>
                  <Field label="Input $ / 1M" htmlFor="ai-in">
                    <Input
                      id="ai-in"
                      type="number"
                      min={0}
                      step="0.0001"
                      value={form.inputPricePerM}
                      onChange={set("inputPricePerM")}
                      placeholder="optional"
                    />
                  </Field>
                  <Field label="Output $ / 1M" htmlFor="ai-out">
                    <Input
                      id="ai-out"
                      type="number"
                      min={0}
                      step="0.0001"
                      value={form.outputPricePerM}
                      onChange={set("outputPricePerM")}
                      placeholder="optional"
                    />
                  </Field>
                </div>

                {!isEdit && (
                  <label className="flex items-center justify-between gap-3 rounded-lg border border-border/60 p-3">
                    <span>
                      <span className="block text-sm font-medium">Enabled</span>
                      <span className="block text-xs text-muted-foreground">
                        Disabled providers are never called.
                      </span>
                    </span>
                    <Switch
                      checked={form.isEnabled}
                      onCheckedChange={(v) => setForm((f) => ({ ...f, isEnabled: v }))}
                      aria-label="Enabled"
                    />
                  </label>
                )}
              </div>
            )}
          </div>
        </form>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="ai-provider-form" disabled={isPending}>
            {isPending && <Loader2 className="animate-spin" />}
            {isEdit ? "Save changes" : "Add provider"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default AiProviderDialog
