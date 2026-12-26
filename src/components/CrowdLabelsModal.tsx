import { useState, type ReactNode } from 'react'
import { REACTION_EMOJIS, STICKERS } from '../lib/buzzer/protocol'
import { REACTION_MAX, STICKER_MAX, fitLabel, getCrowdLabels, labelWidth, setCrowdLabels, type CrowdLabels } from '../lib/crowd-labels'
import { Icon } from './Icon'
import Button from './ui/Button'
import ModalShell from './ui/ModalShell'
import TextInput from './ui/TextInput'

function Slot({ name, builtIn, value, max, onChange }: { name: ReactNode; builtIn: string; value: string; max: number; onChange: (text: string) => void }) {
  return (
    <label className="flex items-center gap-3">
      <span className="w-24 shrink-0 truncate text-sm text-slate-400">{name}</span>
      <TextInput
        inputSize="sm"
        className="min-w-0 flex-1"
        value={value}
        placeholder={builtIn}
        aria-label={`Text for ${builtIn}`}
        autoComplete="off"
        onChange={(e) => onChange(fitLabel(e.target.value, max))}
      />
      <span className="w-10 shrink-0 text-right text-xs tabular-nums text-slate-500">
        {labelWidth(value)}/{max}
      </span>
    </label>
  )
}

// The host's own additions to one list: a text box each, with a button to take it out and one to add another.
function Extras({ noun, texts, max, onChange }: { noun: string; texts: string[]; max: number; onChange: (texts: string[]) => void }) {
  return (
    <>
      {texts.map((text, i) => (
        <div key={i} className="flex items-center gap-3">
          <span className="flex w-24 shrink-0 items-center justify-between text-sm text-slate-400">
            Extra {i + 1}
            <button
              type="button"
              onClick={() => onChange(texts.filter((_, j) => j !== i))}
              aria-label={`Remove extra ${noun} ${i + 1}`}
              className="rounded-full p-2 text-slate-400 hover:bg-arena-700 hover:text-white"
            >
              <Icon name="x" />
            </button>
          </span>
          <TextInput
            inputSize="sm"
            className="min-w-0 flex-1"
            value={text}
            autoFocus={text === ''}
            placeholder={`Your ${noun}`}
            aria-label={`Text for extra ${noun} ${i + 1}`}
            autoComplete="off"
            onChange={(e) => onChange(texts.map((t, j) => (j === i ? fitLabel(e.target.value, max) : t)))}
          />
          <span className="w-10 shrink-0 text-right text-xs tabular-nums text-slate-500">
            {labelWidth(text)}/{max}
          </span>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...texts, ''])}>
        + Add a {noun}
      </Button>
    </>
  )
}

// Where the host rewrites and adds to the reaction buttons and trash-talk stickers. Edits are a draft until Save, so phones
// mid-game get one update rather than one per keystroke.
export default function CrowdLabelsModal({ onClose, onSaved }: { onClose: () => void; onSaved?: (labels: CrowdLabels) => void }) {
  const [draft, setDraft] = useState<CrowdLabels>(getCrowdLabels)

  return (
    <ModalShell
      title="CROWD REACTIONS"
      subtitle="Write your own for phones to send. Leave a built-in one blank to keep the original. An emoji counts as two."
      maxWidth="max-w-md"
      onClose={onClose}
    >
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault()
          const saved = setCrowdLabels(draft)
          onSaved?.(saved)
          onClose()
        }}
      >
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-4">
          <fieldset className="space-y-2">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-widest text-slate-500">Reactions</legend>
            {REACTION_EMOJIS.map((emoji) => (
              <Slot
                key={emoji}
                name={<span className="text-xl">{emoji}</span>}
                builtIn={emoji}
                value={draft.reactions?.[emoji] ?? ''}
                max={REACTION_MAX}
                onChange={(text) => setDraft((d) => ({ ...d, reactions: { ...d.reactions, [emoji]: text } }))}
              />
            ))}
            <Extras noun="reaction" texts={draft.extraReactions ?? []} max={REACTION_MAX} onChange={(extraReactions) => setDraft((d) => ({ ...d, extraReactions }))} />
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-widest text-slate-500">Trash-talk stickers</legend>
            {STICKERS.map((s) => (
              <Slot
                key={s.id}
                name={s.label}
                builtIn={s.label}
                value={draft.stickers?.[s.id] ?? ''}
                max={STICKER_MAX}
                onChange={(text) => setDraft((d) => ({ ...d, stickers: { ...d.stickers, [s.id]: text } }))}
              />
            ))}
            <Extras noun="sticker" texts={draft.extraStickers ?? []} max={STICKER_MAX} onChange={(extraStickers) => setDraft((d) => ({ ...d, extraStickers }))} />
          </fieldset>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-arena-700 px-6 py-4">
          <Button type="button" variant="outline" size="sm" onClick={() => setDraft({})}>
            Clear all
          </Button>
          <Button type="submit" size="sm">
            Save
          </Button>
        </div>
      </form>
    </ModalShell>
  )
}
