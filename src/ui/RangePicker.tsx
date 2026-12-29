import { useEffect, useRef, useState } from 'react'
import type { RangeKey } from '../contract.js'
import type { Messages } from './i18n.js'

const PRESET_RANGES: RangeKey[] = ['1h', '24h', 'today', '7d', '1mo', 'all']

interface RangePickerProps {
  value: RangeKey
  customFrom: string
  customTo: string
  onChange: (range: RangeKey, custom?: { from: string; to: string }) => void
  t: Messages
}

function toDatetimeLocalValue(iso: string): string {
  const d = iso ? new Date(iso) : new Date()
  if (!Number.isFinite(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function RangePicker({ value, customFrom, customTo, onChange, t }: RangePickerProps) {
  const [customOpen, setCustomOpen] = useState(false)
  const [draftFrom, setDraftFrom] = useState(() =>
    toDatetimeLocalValue(customFrom || new Date(Date.now() - 24 * 3_600_000).toISOString()),
  )
  const [draftTo, setDraftTo] = useState(() => toDatetimeLocalValue(customTo || new Date().toISOString()))
  const popRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!customOpen) return
    const onDocClick = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setCustomOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCustomOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      window.removeEventListener('keydown', onKey)
    }
  }, [customOpen])

  const applyCustom = () => {
    const f = new Date(draftFrom)
    const to = new Date(draftTo)
    if (!Number.isFinite(f.getTime()) || !Number.isFinite(to.getTime()) || f.getTime() >= to.getTime()) return
    setCustomOpen(false)
    onChange('custom', { from: f.toISOString(), to: to.toISOString() })
  }

  return (
    <div className="range-picker" ref={popRef}>
      {/* Desktop / Tablet Segmented Pill */}
      <div className="range-seg" role="tablist" aria-label={t.controls.rangeGroupLabel}>
        {PRESET_RANGES.map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={value === key}
            title={t.ranges[key].label}
            onClick={() => {
              setCustomOpen(false)
              onChange(key)
            }}
          >
            <span className="range-full">{t.ranges[key].label}</span>
            <span className="range-short">{t.ranges[key].short}</span>
          </button>
        ))}
        <button
          type="button"
          role="tab"
          aria-selected={value === 'custom'}
          aria-expanded={customOpen}
          title={t.ranges.custom.label}
          onClick={() => setCustomOpen((o) => !o)}
        >
          {t.ranges.custom.short}
        </button>
      </div>

      {/* Mobile always-readable select + current label */}
      <div className="range-mobile">
        <select
          aria-label={t.controls.rangeGroupLabel}
          value={value}
          onChange={(e) => {
            const next = e.target.value as RangeKey
            if (next === 'custom') {
              setCustomOpen(true)
            } else {
              setCustomOpen(false)
              onChange(next)
            }
          }}
        >
          {PRESET_RANGES.map((k) => (
            <option key={k} value={k}>
              {t.ranges[k].label}
            </option>
          ))}
          <option value="custom">{t.ranges.custom.label}</option>
        </select>
      </div>

      {customOpen && (
        <div className="range-popover" role="dialog" aria-label={t.ranges.custom.label}>
          <label>
            <span>{t.controls.customFrom}</span>
            <input type="datetime-local" value={draftFrom} onChange={(e) => setDraftFrom(e.target.value)} />
          </label>
          <label>
            <span>{t.controls.customTo}</span>
            <input type="datetime-local" value={draftTo} onChange={(e) => setDraftTo(e.target.value)} />
          </label>
          <div className="range-popover-actions">
            <button type="button" className="btn-ghost" onClick={() => setCustomOpen(false)}>
              {t.controls.cancel}
            </button>
            <button type="button" className="btn-pine" onClick={applyCustom}>
              {t.controls.applyCustom}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
