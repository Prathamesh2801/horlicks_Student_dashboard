import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { MdCloudOff, MdFlag } from 'react-icons/md'
import PageHeader from '../../components/common/PageHeader'
import { PeriodFilter, TableToolbar, useTableState } from '../../components/table'
import { Card, EmptyState, Select, Spinner } from '../../components/ui'
import { PERIODS, periodRange } from '../../constants/visit'
import {
  AI_FILTERS,
  CityChart,
  staffOptions,
  SummarySections,
  TargetCard,
  useCampaign,
  VISIT_FILTERS,
  visitMatches,
  visitStats,
  VisitsTable,
} from '../../features/monitoring'
import { useAsync } from '../../hooks/useAsync'
import { getDashboardSummary } from '../../services/api/dashboard.service'
import { getCities, listVisits } from '../../services/api/visits.service'
import { formatDate, formatTime } from '../../utils/format'

const FILTERS = { ...VISIT_FILTERS, review: '' }
const periodLabel = ({ period, from, to }) =>
  period === 'custom'
    ? `${from ? formatDate(from) : '…'} – ${to ? formatDate(to) : 'today'}`
    : PERIODS.find((p) => p.value === period)?.label

// Admin home: server summary (v1.32) for the period, campaign target, then the district chart and recent visits for all
// the filters. Refreshes every minute.
export default function DashboardPage() {
  const [params] = useSearchParams()
  const get = (k) => params.get(k) ?? FILTERS[k]
  const [city, period, from, to] = ['city', 'period', 'from', 'to'].map(get)

  const load = useCallback(() => listVisits({ city, ...periodRange(period, from, to) }), [city, period, from, to])
  const { data, error, loading, refreshing, loadedAt, reload: reloadVisits } = useAsync(load)
  // Summary: the server takes the period only (all districts).
  const loadSummary = useCallback(() => getDashboardSummary(periodRange(period, from, to)), [period, from, to])
  const summary = useAsync(loadSummary)
  const reloadSummary = summary.reload
  const reload = useCallback(() => {
    reloadVisits()
    reloadSummary()
  }, [reloadVisits, reloadSummary])
  const campaign = useCampaign()
  useEffect(() => {
    const timer = setInterval(reload, 60000)
    return () => clearInterval(timer)
  }, [reload])

  const table = useTableState({ rows: data, filters: FILTERS, defaultSort: '', searchText: () => '', matches: visitMatches })
  const [cities, setCities] = useState([])
  useEffect(() => {
    getCities().then(setCities, () => {})
  }, [])
  const stats = useMemo(() => table.filtered && visitStats(table.filtered, city ? [city] : cities), [table.filtered, cities, city])
  const staff = useMemo(() => staffOptions(data), [data])
  const label = periodLabel(table.state)

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader title="Dashboard" subtitle={`School activity across all districts${loadedAt ? ` · updated ${formatTime(loadedAt)}` : ''}`} />

      <TableToolbar table={table} hideSearch onRefresh={reload} refreshing={refreshing || summary.refreshing}>
        <PeriodFilter table={table} />
        <Select
          label="District"
          placeholder="All districts"
          value={table.state.city}
          onChange={(e) => table.set({ city: e.target.value })}
          options={cities.map((c) => ({ value: c, label: c }))}
        />
        <Select
          label="Ground Team"
          placeholder="All Ground Team"
          value={table.state.staff}
          onChange={(e) => table.set({ staff: e.target.value })}
          options={staff}
        />
        <Select
          label="AI count"
          placeholder="All AI results"
          value={table.state.ai}
          onChange={(e) => table.set({ ai: e.target.value })}
          options={AI_FILTERS}
        />
      </TableToolbar>

      <SummarySections res={summary} district={city} scope={`${label} · all districts`} />
      {(city || table.state.staff || table.state.ai) && (
        <p className="-mt-2 text-xs text-gray-500">
          The summary above follows the period only{city && ` (${city} is highlighted in the district table)`}. The other filters apply to the
          chart and recent visits below.
        </p>
      )}

      {campaign.progress ? (
        <TargetCard data={campaign.progress} editTo="/admin/target" />
      ) : (
        !campaign.loading && (
          <Card className="flex flex-wrap items-center gap-3 p-5">
            <MdFlag className="size-6 text-brand-700" />
            <p className="flex-1 text-sm text-gray-600">
              No campaign target yet. Set a target for each district to track progress, run-rate and projected finish.
            </p>
            <Link to="/admin/target" className="text-sm font-semibold text-brand-700 hover:underline">
              Set target →
            </Link>
          </Card>
        )
      )}

      {error && !data ? (
        <EmptyState icon={MdCloudOff} title="Couldn’t load the visits" text={error} />
      ) : loading || !stats ? (
        <Spinner className="mx-auto mt-10 size-6 text-brand-700" />
      ) : (
        <>
          <CityChart rows={stats.byCity} period={label} />
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4">
              <h2 className="font-bold">Recent visits</h2>
              <Link to={`/admin/visits?${params}`} className="text-sm font-semibold text-brand-700 hover:underline">
                View all →
              </Link>
            </div>
            {table.filtered.length ? (
              <VisitsTable visits={table.filtered.slice(0, 5)} />
            ) : (
              <p className="px-5 pb-8 text-sm text-gray-500">No visits for these filters.</p>
            )}
          </Card>
        </>
      )}
    </div>
  )
}
