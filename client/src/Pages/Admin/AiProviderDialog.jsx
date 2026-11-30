import { Download, Eye, EyeOff, Loader2 } from "lucide-react"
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

const emptyForm = (kind) => ({
  kind: kind?.value || "openai",
  name: kind?.label || "OpenAI",
  baseUrl: "",
  apiKey: "",
  removeKey: false,
  defaultModel: "",
  priority: "10",
  inputPricePerM: "",
  outputPricePerM: "",
  isEnabled: true,
})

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

/** Add or edit an AI provider. The saved key is never shown again, only its hint. */
const AiProviderDialog = ({ open, onOpenChange, provider, kinds }) => {
  const isEdit = Boolean(provider)
  const [form, setForm] = useState(() => emptyForm(kinds?.[0]))
  const [showKey, setShowKey] = useState(false)
  const [models, setModels] = useState([])
  const create = useCreateAiProvider()
  const update = useUpdateAiProvider()
  const loadModels = useProviderModels()
  const isPending = create.isPending || update.isPending

  useEffect(() => {
    if (!open) return
    setForm(provider ? fromProvider(provider) : emptyForm(kinds?.[0]))
    setShowKey(false)
    setModels([])
  }, [open, provider, kinds])

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e?.target ? e.target.value : e }))
  const kind = kinds?.find((k) => k.value === form.kind)

  const onKindChange = (value) => {
    const next = kinds.find((k) => k.value === value)
    setForm((f) => ({
      ...f,
      kind: value,
      // Keep a custom name, but follow the type while the name is still a type label
      name: kinds.some((k) => k.label === f.name) || !f.name ? next.label : f.name,
      baseUrl: "",
    }))
  }

  const onSubmit = (e) => {
    e.preventDefault()
    const body = {
      ...form,
      baseUrl: form.baseUrl.trim() || null,
      apiKey: form.apiKey.trim() || null,
      priority: Number(form.priority) || 0,
      inputPricePerM: form.inputPricePerM === "" ? null : Number(form.inputPricePerM),
      outputPricePerM: form.outputPricePerM === "" ? null : Number(form.outputPricePerM),
    }
    const options = { onSuccess: () => onOpenChange(false) }
    if (isEdit) update.mutate({ id: provider?.id, ...body }, options)
    else create.mutate(body, options)
  }

  const onLoadModels = () =>
    loadModels.mutate(provider?.id, { onSuccess: (list) => setModels(list) })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit ${provider?.name}` : "Add AI provider"}</DialogTitle>
          <DialogDescription>
            Any provider with an OpenAI-compatible API works. Keys are encrypted on the server and
            never shown again.
          </DialogDescription>
        </DialogHeader>

        <form id="ai-provider-form" onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Provider type" htmlFor="ai-kind">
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
            <Field label="Display name" htmlFor="ai-name">
              <Input id="ai-name" value={form.name} onChange={set("name")} required maxLength={60} />
            </Field>
          </div>

          <Field
            label="Base URL"
            htmlFor="ai-url"
            hint={kind?.baseUrl ? `Leave empty to use ${kind.baseUrl}` : "Required for this type"}
          >
            <Input
              id="ai-url"
              value={form.baseUrl}
              onChange={set("baseUrl")}
              placeholder={kind?.baseUrl || "https://…/v1"}
              inputMode="url"
            />
          </Field>

          <Field
            label="API key"
            htmlFor="ai-key"
            hint={
              isEdit && provider?.hasKey
                ? `Saved key: ${provider.keyHint}. Leave empty to keep it.`
                : kind?.needsKey
                  ? "Required for this provider"
                  : "Optional for this provider"
            }
          >
            <div className="flex gap-2">
              <Input
                id="ai-key"
                type={showKey ? "text" : "password"}
                value={form.apiKey}
                onChange={set("apiKey")}
                autoComplete="off"
                placeholder={isEdit && provider?.hasKey ? "••••••••" : "sk-…"}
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

          <Field
            label="Default model"
            htmlFor="ai-model"
            hint={
              isEdit
                ? "Type a model id, or load the list from the provider."
                : "For example the cheap model you want to use. You can load the list after saving."
            }
          >
            <div className="flex gap-2">
              <Input
                id="ai-model"
                value={form.defaultModel}
                onChange={set("defaultModel")}
                required
                maxLength={120}
                list="ai-model-options"
                placeholder="model id"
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

          <div className="grid gap-4 sm:grid-cols-3">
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
            <Field label="Input $ / 1M tokens" htmlFor="ai-in">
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
            <Field label="Output $ / 1M tokens" htmlFor="ai-out">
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
