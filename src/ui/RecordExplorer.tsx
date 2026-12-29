import { useEffect, useRef, useState } from 'react'
import type {
  ModelSummary,
  ProjectSummary,
  RangeKey,
  RecordsResponse,
  SavedFilter,
  Source,
} from '../contract.js'
import {
  formatLocalDateTime,
  formatLocalDayShort,
  formatTokens,
  type Lang,
  type Messages,
} from './i18n.js'
import { SOURCE_COLORS, SOURCE_LABELS } from './themes.js'

export interface RecordsFilterState {
  view: 'events' | 'summary'
  source: Source | 'all'
  projectId: string | null
  model: string | null
  q: string
  bucketStart: string | null
  bucketEnd: string | null
  dayOfWeek: number | null
  hour: number | null
  sort: 'time' | 'tokens' | 'source' | 'project' | 'model'
  dir: 'asc' | 'desc'
  page: number
  pageSize: 25 | 50 | 100
}

interface RecordExplorerProps {
  mode: 'local' | 'demo'
  range: RangeKey
  customFrom: string
  customTo: string
  privacy: boolean
  visibleSources: Source[]
  projects: ProjectSummary[]
  models: ModelSummary[]
  filters: RecordsFilterState
  savedFilters: SavedFilter[]
  lang: Lang
  t: Messages
  onChangeFilters: (patch: Partial<RecordsFilterState>) => void
  onResetFilters: () => void
  onSaveFilter: (name: string) => void
  onApplySavedFilter: (filter: SavedFilter) => void
  onDeleteSavedFilter: (id: string) => void
}

export function RecordExplorer({
  mode,
  range,
  customFrom,
  customTo,
  privacy,
  visibleSources,
  projects,
  models,
  filters,
  savedFilters,
  lang,
  t,
  onChangeFilters,
  onResetFilters,
  onSaveFilter,
  onApplySavedFilter,
  onDeleteSavedFilter,
}: RecordExplorerProps) {
  const [data, setData] = useState<RecordsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [savingName, setSavingName] = useState('')
  const [showSaveForm, setShowSaveForm] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  const effectiveSource: Source | 'all' =
    visibleSources.length === 1 ? visibleSources[0] : filters.source

  const buildQueryParams = (includePaging: boolean) => {
    const p = new URLSearchParams()
    p.set('mode', mode)
    p.set('range', range)
    if (range === 'custom' && customFrom && customTo) {
      p.set('from', customFrom)
      p.set('to', customTo)
    }
    p.set('privacy', privacy ? '1' : '0')
    p.set('view', filters.view)
    p.set('source', effectiveSource)
    if (filters.projectId) p.set('projectId', filters.projectId)
    if (filters.model) p.set('model', filters.model)
    if (filters.q.trim()) p.set('q', filters.q.trim())
    if (filters.bucketStart) p.set('bucketStart', filters.bucketStart)
    if (filters.bucketEnd) p.set('bucketEnd', filters.bucketEnd)
    if (filters.dayOfWeek !== null) p.set('dayOfWeek', String(filters.dayOfWeek))
    if (filters.hour !== null) p.set('hour', String(filters.hour))
    p.set('sort', filters.sort)
    p.set('dir', filters.dir)
    if (includePaging) {
      p.set('page', String(filters.page))
      p.set('pageSize', String(filters.pageSize))
    }
    return p
  }

  const queryString = buildQueryParams(true).toString()
  const exportUrl = `/api/export.csv?${buildQueryParams(false).toString()}`

  useEffect(() => {
    if (visibleSources.length === 0) {
      setData(null)
      setLoading(false)
      return
    }
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setLoading(true)
    setError(null)

    fetch(`/api/records?${queryString}`, { signal: ctrl.signal, headers: { Accept: 'application/json' } })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return (await res.json()) as RecordsResponse
      })
      .then((json) => {
        if (!ctrl.signal.aborted) {
          setData(json)
          setLoading(false)
        }
      })
      .catch((err) => {
        if (ctrl.signal.aborted || err?.name === 'AbortError') return
        setError(t.states.errorNetwork)
        setLoading(false)
      })

    return () => ctrl.abort()
  }, [queryString, visibleSources.length, t.states.errorNetwork])

  const hasActiveFilters = Boolean(
    filters.projectId ||
      filters.model ||
      filters.q.trim() ||
      filters.bucketStart ||
      filters.dayOfWeek !== null ||
      filters.source !== 'all',
  )

  const toggleSort = (col: RecordsFilterState['sort']) => {
    if (filters.sort === col) {
      onChangeFilters({ dir: filters.dir === 'asc' ? 'desc' : 'asc', page: 1 })
    } else {
      onChangeFilters({ sort: col, dir: col === 'tokens' || col === 'time' ? 'desc' : 'asc', page: 1 })
    }
  }

  const sortArrow = (col: RecordsFilterState['sort']) =>
    filters.sort === col ? (filters.dir === 'asc' ? ' ↑' : ' ↓') : ''

  const selectedProjectLabel =
    projects.find((p) => p.projectId === filters.projectId)?.name ?? filters.projectId

  if (visibleSources.length === 0) {
    return (
      <section className="card">
        <div className="empty-well">{t.projects.noTokenTools}</div>
      </section>
    )
  }

  return (
    <section className="card explorer-card" aria-label={t.records.title}>
      <header className="explorer-top">
        <div className="mini-seg" role="tablist" aria-label={t.records.title}>
          <button
            type="button"
            role="tab"
            aria-selected={filters.view === 'events'}
            onClick={() => onChangeFilters({ view: 'events', page: 1 })}
          >
            {t.records.viewEvents}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filters.view === 'summary'}
            onClick={() => onChangeFilters({ view: 'summary', page: 1 })}
          >
            {t.records.viewSummary}
          </button>
        </div>

        <div className="explorer-controls">
          <div className="input-wrap">
            <input
              type="search"
              value={filters.q}
              onChange={(e) => onChangeFilters({ q: e.target.value, page: 1 })}
              placeholder={t.records.searchPlaceholder}
              aria-label={t.records.searchPlaceholder}
            />
          </div>

          {visibleSources.length > 1 && (
            <select
              aria-label={t.records.colSource}
              value={filters.source}
              onChange={(e) => onChangeFilters({ source: e.target.value as Source | 'all', page: 1 })}
            >
              <option value="all">{t.records.allSources}</option>
              {visibleSources.map((s) => (
                <option key={s} value={s}>
                  {SOURCE_LABELS[s]}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label={t.records.colProject}
            value={filters.projectId ?? ''}
            onChange={(e) => onChangeFilters({ projectId: e.target.value || null, page: 1 })}
          >
            <option value="">{t.records.allProjects}</option>
            {projects.map((p) => (
              <option key={p.projectId} value={p.projectId}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            aria-label={t.records.colModel}
            value={filters.model ?? ''}
            onChange={(e) => onChangeFilters({ model: e.target.value || null, page: 1 })}
          >
            <option value="">{t.records.allModels}</option>
            {models.map((m) => (
              <option key={m.model} value={m.model}>
                {m.model}
              </option>
            ))}
          </select>

          <a className="btn-pine btn-sm" href={exportUrl} download>
            {t.controls.exportCsv}
          </a>
        </div>
      </header>

      {/* Active Filter Chips */}
      {hasActiveFilters && (
        <div className="filter-chips-bar">
          {filters.bucketStart && filters.bucketEnd && (
            <button
              type="button"
              className="filter-chip"
              onClick={() => onChangeFilters({ bucketStart: null, bucketEnd: null, page: 1 })}
            >
              {t.records.bucketFilterChip(
                formatLocalDateTime(filters.bucketStart, lang),
                formatLocalDateTime(filters.bucketEnd, lang),
              )}{' '}
              ×
            </button>
          )}
          {filters.dayOfWeek !== null && filters.hour !== null && (
            <button
              type="button"
              className="filter-chip"
              onClick={() => onChangeFilters({ dayOfWeek: null, hour: null, page: 1 })}
            >
              {t.records.heatmapFilterChip(t.weekdaysShort[filters.dayOfWeek] ?? '', filters.hour)} ×
            </button>
          )}
          {filters.projectId && (
            <button
              type="button"
              className="filter-chip"
              onClick={() => onChangeFilters({ projectId: null, page: 1 })}
            >
              {selectedProjectLabel} ×
            </button>
          )}
          {filters.model && (
            <button
              type="button"
              className="filter-chip"
              onClick={() => onChangeFilters({ model: null, page: 1 })}
            >
              {filters.model} ×
            </button>
          )}
          <button type="button" className="btn-link" onClick={onResetFilters}>
            {t.controls.clearFilter}
          </button>
        </div>
      )}

      {/* Saved Filters Bar */}
      <div className="saved-filters-bar">
        <span className="micro-label">{t.records.savedFiltersHeading}:</span>
        {savedFilters.map((sf) => (
          <span key={sf.id} className="saved-chip">
            <button type="button" onClick={() => onApplySavedFilter(sf)}>
              {sf.name}
            </button>
            {mode === 'local' && (
              <button
                type="button"
                className="saved-chip-x"
                aria-label={`${t.controls.deleteLabel} ${sf.name}`}
                onClick={() => onDeleteSavedFilter(sf.id)}
              >
                ×
              </button>
            )}
          </span>
        ))}
        {mode === 'local' && !showSaveForm && (
          <button type="button" className="btn-link" onClick={() => setShowSaveForm(true)}>
            + {t.controls.saveFilter}
          </button>
        )}
        {mode === 'local' && showSaveForm && (
          <form
            className="save-filter-form"
            onSubmit={(e) => {
              e.preventDefault()
              if (!savingName.trim()) return
              onSaveFilter(savingName.trim())
              setSavingName('')
              setShowSaveForm(false)
            }}
          >
            <input
              type="text"
              value={savingName}
              onChange={(e) => setSavingName(e.target.value)}
              placeholder={t.controls.filterNamePlaceholder}
              maxLength={40}
              autoFocus
            />
            <button type="submit" className="btn-pine btn-xs">
              {t.controls.save}
            </button>
            <button type="button" className="btn-ghost btn-xs" onClick={() => setShowSaveForm(false)}>
              {t.controls.cancel}
            </button>
          </form>
        )}
      </div>

      {/* Summary & Paging Top Bar */}
      <div className="explorer-meta">
        <span className="explorer-summary">
          {data
            ? t.records.summaryLine(data.totalItems, formatTokens(data.totalTokens, lang), filters.view)
            : t.states.loadingTitle}
        </span>
        {filters.view === 'events' && <span className="explorer-note">{t.records.eventScopeNote}</span>}
      </div>

      {/* Scrollable Data Table */}
      <div className="table-scroll">
        {error ? (
          <div className="empty-well">{error}</div>
        ) : loading && !data ? (
          <div className="empty-well">{t.states.loadingBody}</div>
        ) : filters.view === 'events' ? (
          data?.events && data.events.length > 0 ? (
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>
                    <button type="button" className="sort-th" onClick={() => toggleSort('time')}>
                      {t.records.colTime}
                      {sortArrow('time')}
                    </button>
                  </th>
                  <th>
                    <button type="button" className="sort-th" onClick={() => toggleSort('source')}>
                      {t.records.colSource}
                      {sortArrow('source')}
                    </button>
                  </th>
                  <th>
                    <button type="button" className="sort-th" onClick={() => toggleSort('project')}>
                      {t.records.colProject}
                      {sortArrow('project')}
                    </button>
                  </th>
                  <th>
                    <button type="button" className="sort-th" onClick={() => toggleSort('model')}>
                      {t.records.colModel}
                      {sortArrow('model')}
                    </button>
                  </th>
                  <th className="num">{t.records.colInput}</th>
                  <th className="num">{t.records.colOutput}</th>
                  <th className="num">{t.records.colCache}</th>
                  <th className="num">
                    <button type="button" className="sort-th" onClick={() => toggleSort('tokens')}>
                      {t.records.colTokens}
                      {sortArrow('tokens')}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.events.map((ev) => {
                  const cacheTotal =
                    ev.cacheReadTokens !== null || ev.cacheWriteTokens !== null
                      ? (ev.cacheReadTokens ?? 0) + (ev.cacheWriteTokens ?? 0)
                      : null
                  return (
                    <tr key={ev.id}>
                      <td className="mono-cell">{formatLocalDateTime(ev.time, lang)}</td>
                      <td>
                        <span className="source-pill">
                          <i style={{ background: SOURCE_COLORS[ev.source] }} />
                          {SOURCE_LABELS[ev.source]}
                        </span>
                      </td>
                      <td className="project-wrap-cell" title={ev.project}>
                        <button
                          type="button"
                          className="table-project-btn"
                          onClick={() => onChangeFilters({ projectId: ev.projectId, page: 1 })}
                        >
                          {ev.project}
                        </button>
                      </td>
                      <td className="mono-cell" title={ev.model}>
                        {ev.model}
                      </td>
                      <td className="num">
                        {ev.inputTokens !== null ? formatTokens(ev.inputTokens, lang) : t.records.unknownCell}
                      </td>
                      <td className="num">
                        {ev.outputTokens !== null ? formatTokens(ev.outputTokens, lang) : t.records.unknownCell}
                      </td>
                      <td className="num" title={ev.cacheIncludedInInput ? 'Included in input' : undefined}>
                        {cacheTotal !== null ? formatTokens(cacheTotal, lang) : t.records.unknownCell}
                      </td>
                      <td className="num strong-cell">{formatTokens(ev.tokens, lang)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          ) : (
            <div className="empty-well">{t.records.noMatches}</div>
          )
        ) : data?.summary && data.summary.length > 0 ? (
          <table className="ledger-table">
            <thead>
              <tr>
                <th>
                  <button type="button" className="sort-th" onClick={() => toggleSort('time')}>
                    {t.records.colDate}
                    {sortArrow('time')}
                  </button>
                </th>
                <th>
                  <button type="button" className="sort-th" onClick={() => toggleSort('source')}>
                    {t.records.colSource}
                    {sortArrow('source')}
                  </button>
                </th>
                <th>
                  <button type="button" className="sort-th" onClick={() => toggleSort('project')}>
                    {t.records.colProject}
                    {sortArrow('project')}
                  </button>
                </th>
                <th>
                  <button type="button" className="sort-th" onClick={() => toggleSort('model')}>
                    {t.records.colModel}
                    {sortArrow('model')}
                  </button>
                </th>
                <th className="num">{t.records.colEvents}</th>
                <th className="num">
                  <button type="button" className="sort-th" onClick={() => toggleSort('tokens')}>
                    {t.records.colTokens}
                    {sortArrow('tokens')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.summary.map((row, idx) => (
                <tr key={`${row.date}-${row.source}-${row.projectId}-${row.model}-${idx}`}>
                  <td className="mono-cell">{formatLocalDayShort(row.date, lang)}</td>
                  <td>
                    <span className="source-pill">
                      <i style={{ background: SOURCE_COLORS[row.source] }} />
                      {SOURCE_LABELS[row.source]}
                    </span>
                  </td>
                  <td className="project-wrap-cell" title={row.project}>
                    {row.project}
                  </td>
                  <td className="mono-cell" title={row.model}>
                    {row.model}
                  </td>
                  <td className="num">{row.events ?? 1}</td>
                  <td className="num strong-cell">{formatTokens(row.tokens, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty-well">{t.records.noMatches}</div>
        )}
      </div>

      {/* Pagination Footer */}
      {data && (
        <footer className="pager-bar">
          <label className="page-size-select">
            <span>{t.records.pageSizeLabel}:</span>
            <select
              value={filters.pageSize}
              onChange={(e) => onChangeFilters({ pageSize: Number(e.target.value) as 25 | 50 | 100, page: 1 })}
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </label>

          <div className="pager-nav">
            <button
              type="button"
              className="btn-line btn-sm"
              disabled={data.page <= 1}
              onClick={() => onChangeFilters({ page: Math.max(1, data.page - 1) })}
            >
              {t.records.prevPage}
            </button>
            <span className="pager-info">{t.records.pageInfo(data.page, data.totalPages)}</span>
            <button
              type="button"
              className="btn-line btn-sm"
              disabled={data.page >= data.totalPages}
              onClick={() => onChangeFilters({ page: Math.min(data.totalPages, data.page + 1) })}
            >
              {t.records.nextPage}
            </button>
          </div>
        </footer>
      )}
    </section>
  )
}
