/**
 * TokenUsageDashboard: the floating action button (bottom-right) plus the
 * modal panel it opens. Both live behind one overlay contribution because
 * they are coupled — the FAB's only verb is to open the panel, and the
 * panel renders nothing until opened. The component manages its own fetch
 * lifecycle (loading/ready/error) and the selected date locally; nothing
 * here survives a remount or is read by another entry, so it stays
 * component-local per the slot-system live-data discipline.
 *
 * Data reaches the component through the inject face only (`api`, `t`); no
 * ctx, no subscription machinery. The host store bounds each day by a caller
 * time zone, so the panel sends both the day it wants aggregated and the
 * browser zone that derived it (`browserTimeZone`); the host then buckets by
 * that same zone.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import clsx from 'clsx'
import type {
  TokenUsageDailySummaryView,
  TokenUsageGroupView,
} from '@deepseek-ai/dsh-api-remotes/client'
import { Button, IconDataOutlineRegular, IconRefreshOutlineRegular, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { TokenUsageDashboardInjected } from './slots.ts'
import {
  browserTimeZone, daysAgoLocalKey, endOfLastMonthLocalKey, formatCacheHit,
  formatDuration, formatThroughput, formatTtft, formatTtftSeconds, formatTokens,
  orderedGroups, startOfLastMonthLocalKey, startOfMonth, startOfMonthLocalKey,
  todayLocalKey, yesterdayLocalKey,
} from './format.ts'
import type { DashboardKey } from './locales.ts'
import css from './TokenUsageDashboard.module.css'

type DateMode = 'day' | 'range'

/** Fetch lifecycle phase for the current date's summary. */
type LoadStatus = 'idle' | 'loading' | 'ready' | 'error'

/** Props delivered by the slot outlet: the inject face spread flat. */
export type TokenUsageDashboardProps = TokenUsageDashboardInjected

/**
 * The dashboard overlay entry: a FAB pinned bottom-right, opening a modal
 * panel that shows the daily token-usage summary grouped by (provider, model).
 * @param props - the inject face (api + bound translator).
 */
export function TokenUsageDashboard(props: TokenUsageDashboardProps) {
  const { api, t } = props
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<DateMode>('day')
  const [date, setDate] = useState<string>(() => todayLocalKey())
  const [startDate, setStartDate] = useState<string>(() => todayLocalKey())
  const [endDate, setEndDate] = useState<string>(() => todayLocalKey())
  const [status, setStatus] = useState<LoadStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState<TokenUsageDailySummaryView | null>(null)

  const load = useCallback(async (options: { mode: DateMode; date?: string; startDate?: string; endDate?: string }) => {
    setStatus('loading')
    setError(null)
    try {
      let response
      const timeZone = browserTimeZone()
      if (options.mode === 'range' && options.startDate && options.endDate) {
        response = await api.dailySummaryRange(options.startDate, options.endDate, timeZone)
      } else {
        response = await api.dailySummary(options.date ?? todayLocalKey(), timeZone)
      }
      if (!response.ok) {
        setStatus('error')
        setError(response.error.message)
        return
      }
      setSummary(response.value)
      setStatus('ready')
    } catch (err) {
      setStatus('error')
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [api])

  // Fetch whenever the panel opens or the selected window changes while open.
  useEffect(() => {
    if (!open) return
    void load({ mode, date, startDate, endDate })
  }, [open, mode, date, startDate, endDate, load])

  // The preset buttons and the modal are wrapper components, so their handlers stay referentially stable.
  const closePanel = useCallback(() => { setOpen(false) }, [])
  const selectToday = useCallback(() => {
    setMode('day')
    setDate(todayLocalKey())
  }, [])
  const selectYesterday = useCallback(() => {
    setMode('day')
    setDate(yesterdayLocalKey())
  }, [])
  const selectLast7Days = useCallback(() => {
    setMode('range')
    setStartDate(daysAgoLocalKey(6))
    setEndDate(todayLocalKey())
  }, [])
  const selectThisMonth = useCallback(() => {
    const today = todayLocalKey()
    setMode('range')
    setStartDate(startOfMonth(today))
    setEndDate(today)
  }, [])
  const selectLastMonth = useCallback(() => {
    setMode('range')
    setStartDate(startOfLastMonthLocalKey())
    setEndDate(endOfLastMonthLocalKey())
  }, [])
  const refresh = useCallback(() => { void load({ mode, date, startDate, endDate }) }, [load, mode, date, startDate, endDate])

  return (
    <>
      <button
        type="button"
        className={css.fab}
        aria-label={t('fab.label')}
        onClick={() => { setOpen(true) }}
      >
        <IconDataOutlineRegular size={18} />
      </button>
      <Modal
        open={open}
        onClose={closePanel}
        title={t('panel.title')}
        closeLabel={t('close')}
        className={clsx(css.modal)}
        contentClassName={clsx(css.content)}
      >
        <div className={css.toolbar}>
          <div className={css.dateField}>
            <Button
              size="sm"
              variant={mode === 'day' && date === todayLocalKey() ? 'primary' : 'ghost'}
              className={css.preset}
              onClick={selectToday}
            >
              {t('preset.today')}
            </Button>
            <Button
              size="sm"
              variant={mode === 'day' && date === yesterdayLocalKey() ? 'primary' : 'ghost'}
              className={css.preset}
              onClick={selectYesterday}
            >
              {t('preset.yesterday')}
            </Button>
            <Button
              size="sm"
              variant={mode === 'range' && startDate === daysAgoLocalKey(6) && endDate === todayLocalKey() ? 'primary' : 'ghost'}
              className={css.preset}
              onClick={selectLast7Days}
            >
              {t('preset.last7')}
            </Button>
            <Button
              size="sm"
              variant={mode === 'range' && startDate === startOfMonthLocalKey() && endDate === todayLocalKey() ? 'primary' : 'ghost'}
              className={css.preset}
              onClick={selectThisMonth}
            >
              {t('preset.thisMonth')}
            </Button>
            <Button
              size="sm"
              variant={mode === 'range' && startDate === startOfLastMonthLocalKey() && endDate === endOfLastMonthLocalKey() ? 'primary' : 'ghost'}
              className={css.preset}
              onClick={selectLastMonth}
            >
              {t('preset.lastMonth')}
            </Button>
            <div className={css.dateInputWrap}>
              <svg className={css.dateIcon} viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <path d="M5.5 1.75V4.75H10.5V1.75H12.75V4.75H14.5V6.5H1.5V4.75H3.25V1.75H5.5Z" fill="currentColor" />
                <path fillRule="evenodd" clipRule="evenodd" d="M0 7.5C0 7.22386 0.223858 7 0.5 7H15.5C15.7761 7 16 7.22386 16 7.5V14.5C16 14.7761 15.7761 15 15.5 15H0.5C0.223858 15 0 14.7761 0 14.5V7.5ZM2 9.75C2 9.33579 2.33579 9 2.75 9C3.16421 9 3.5 9.33579 3.5 9.75C3.5 10.1642 3.16421 10.5 2.75 10.5C2.33579 10.5 2 10.1642 2 9.75ZM5.5 9.75C5.5 9.33579 5.83579 9 6.25 9C6.66421 9 7 9.33579 7 9.75C7 10.1642 6.66421 10.5 6.25 10.5C5.83579 10.5 5.5 10.1642 5.5 9.75ZM9.75 9C9.33579 9 9 9.33579 9 9.75C9 10.1642 9.33579 10.5 9.75 10.5C10.1642 10.5 10.5 10.1642 10.5 9.75C10.5 9.33579 10.1642 9 9.75 9ZM13 9.75C13 9.33579 13.3358 9 13.75 9C14.1642 9 14.5 9.33579 14.5 9.75C14.5 10.1642 14.1642 10.5 13.75 10.5C13.3358 10.5 13 10.1642 13 9.75Z" fill="currentColor" />
              </svg>
              <input
                type="date"
                className={css.dateInput}
                value={mode === 'range' ? startDate : date}
                onChange={(e) => {
                  const value = e.currentTarget.value
                  if (mode === 'range') {
                    setStartDate(value)
                    if (value > endDate) setEndDate(value)
                  } else {
                    setMode('day')
                    setDate(value)
                  }
                }}
              />
            </div>
          </div>
          <Button
            size="sm"
            variant="ghost"
            icon={<IconRefreshOutlineRegular size={14} />}
            disabled={status === 'loading'}
            onClick={refresh}
            className={css.refreshButton}
          >
            {t('refresh')}
          </Button>
        </div>
        {status === 'loading' && <p className={css.status}>{t('loading')}</p>}
        {status === 'error' && (
          <p className={css.error}>
            {t('error')}
            {error !== null && `: ${error}`}
          </p>
        )}
        {status === 'ready' && summary !== null && summary.groups.length === 0 && (
          <p className={css.status}>
            {t('empty')}
            {mode === 'range' ? ` (${startDate} ~ ${endDate})` : ` (${date})`}
          </p>
        )}
        {status === 'ready' && summary !== null && summary.groups.length > 0 && (
          <>
            <KpiCards totals={summary.totals} t={t} />
            <SummaryTable summary={summary} t={t} />
          </>
        )}
      </Modal>
    </>
  )
}

function KpiCards({
  totals,
  t,
}: {
  totals: TokenUsageGroupView
  t: (key: DashboardKey) => string
}) {
  const totalInput = totals.uncachedInputTokens
  const cachedInput = totals.cacheReadTokens + totals.cacheWriteTokens
  const totalOutput = totals.outputTokens
  const totalTokens = totalInput + cachedInput + totalOutput
  const cacheHitHint = useMemo(() => {
    if (totals.cacheHitRatio === null) return undefined
    return totals.cacheHitRatio >= 0.8 ? t('kpi.cacheHitHighHint') : undefined
  }, [totals.cacheHitRatio, t])

  return (
    <section className={css.kpiSection}>
      <div className={css.kpiGrid}>
        <div className={css.kpiCard}>
          <span className={css.kpiLabel}>{t('kpi.totalTokens')}</span>
          <span className={css.kpiValue}>{formatTokens(totalTokens)}</span>
          <span className={css.kpiHint}>
            {t('kpi.inputOutputSplit')
              .replaceAll('{input}', formatTokens(totalInput + cachedInput))
              .replaceAll('{output}', formatTokens(totalOutput))}
          </span>
        </div>
        <div className={css.kpiCard}>
          <span className={css.kpiLabel}>{t('kpi.cacheHit')}</span>
          <span className={clsx(css.kpiValue, totals.cacheHitRatio !== null && totals.cacheHitRatio >= 0.8 ? css.cacheHitHigh : undefined)}>
            {formatCacheHit(totals)}
          </span>
          <span className={css.kpiHint}>{cacheHitHint ?? ''}</span>
        </div>
        <div className={css.kpiCard}>
          <span className={css.kpiLabel}>{t('kpi.ttft')}</span>
          <span className={clsx(css.kpiValue, (totals.averageTtftMs ?? 0) >= 3000 ? css.ttftWarn : undefined)}>
            {formatTtftSeconds(totals.averageTtftMs)}
          </span>
          <span className={css.kpiHint}>{t('kpi.firstToken')}</span>
        </div>
        <div className={css.kpiCard}>
          <span className={css.kpiLabel}>{t('kpi.totalRequests')}</span>
          <span className={css.kpiValue}>{totals.requests.toLocaleString('en-US')}</span>
          <span className={css.kpiHint}>{t('kpi.requestUnit')}</span>
        </div>
        <div className={css.kpiCard}>
          <span className={css.kpiLabel}>{t('kpi.turns')}</span>
          <span className={css.kpiValue}>{totals.turns.toLocaleString('en-US')}</span>
          <span className={css.kpiHint}>{t('kpi.turnsUnit')}</span>
        </div>
        <div className={css.kpiCard}>
          <span className={css.kpiLabel}>{t('kpi.llm')}</span>
          <span className={css.kpiValue}>{formatDuration(totals.averageLlmMs)}</span>
          <span className={css.kpiHint}>{t('kpi.llmHint')}</span>
        </div>
      </div>
    </section>
  )
}

/**
 * The grouped summary table. The cross-group totals are now shown in the KPI
 * cards above; the table shows only the per-(provider, model) detail rows.
 */
function SummaryTable({
  summary,
  t,
}: {
  summary: TokenUsageDailySummaryView
  t: (key: DashboardKey) => string
}) {
  const rows = useMemo(() => orderedGroups(summary), [summary])
  return (
    <div className={css.tableWrap}>
      <table className={css.table}>
        <thead>
          <tr>
            <th className={css.colProvider}>{t('col.provider')}</th>
            <th className={css.colModel}>{t('col.model')}</th>
            <th className={css.numCol}>{t('col.turns')}</th>
            <th className={css.numCol}>{t('col.uncachedInput')}</th>
            <th className={css.numCol}>{t('col.cacheRead')}</th>
            <th className={css.numCol}>{t('col.cacheWrite')}</th>
            <th className={css.numCol}>{t('col.output')}</th>
            <th className={css.numCol}>{t('col.cacheHit')}</th>
            <th className={css.numCol}>{t('col.throughput')}</th>
            <th className={css.numCol}>{t('col.ttft')}</th>
            <th className={css.numCol}>{t('col.llm')}</th>
            <th className={css.numCol}>{t('col.tool')}</th>
            <th className={css.numCol}>{t('col.requests')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(group => (
            <GroupRow key={`${group.provider}/${group.model}`} group={group} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** One detail table row. */
function GroupRow({
  group,
}: {
  group: TokenUsageGroupView
}) {
  const ttftWarn = (group.averageTtftMs ?? 0) >= 3000
  const cacheHigh = group.cacheHitRatio !== null && group.cacheHitRatio >= 0.8
  return (
    <tr>
      <td className={css.colProvider}>
        <span className={css.badge}>{group.provider}</span>
      </td>
      <td className={css.colModel}>{group.model}</td>
      <td className={css.numCol}>{group.turns}</td>
      <td className={css.numCol}>{formatTokens(group.uncachedInputTokens)}</td>
      <td className={css.numCol}>{formatTokens(group.cacheReadTokens)}</td>
      <td className={css.numCol}>{formatTokens(group.cacheWriteTokens)}</td>
      <td className={css.numCol}>{formatTokens(group.outputTokens)}</td>
      <td className={clsx(css.numCol, cacheHigh ? css.cacheHitHigh : undefined)}>{formatCacheHit(group)}</td>
      <td className={css.numCol}>{formatThroughput(group)}</td>
      <td className={clsx(css.numCol, ttftWarn ? css.ttftWarn : undefined)}>{formatTtft(group)}</td>
      <td className={css.numCol}>{formatDuration(group.averageLlmMs)}</td>
      <td className={css.numCol}>{formatDuration(group.toolMs)}</td>
      <td className={css.numCol}>{group.requests}</td>
    </tr>
  )
}
