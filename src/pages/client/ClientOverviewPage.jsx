import { useCallback, useMemo } from 'react'
import { MdCloudOff } from 'react-icons/md'
import { useSearchParams } from 'react-router'
import PageHeader from '../../components/common/PageHeader'
import { EmptyState, Spinner } from '../../components/ui'
import { PERIODS, periodRange } from '../../constants/visit'
import { CityChart, SummarySections, TargetCard, TrendChart, useCampaign, visitStats } from '../../features/monitoring'
import { brand } from '../../config/brand'
import { useAsync } from '../../hooks/useAsync'
import { getDashboardSummary } from '../../services/api/dashboard.service'
import { formatDate, formatDateTime } from '../../utils/format'
import ClientFilters from './ClientFilters'
import { CLIENT_FILTERS, useClientVisits } from './useClientVisits'

// Client / Auditor home: server summary (v1.32, approved visits only) for the period, campaign target, then charts.
// The client view never says "approved".
export default function ClientOverviewPage() {
  const { data, error, loading, refreshing, loadedAt, reload, table, cities, city } = useClientVisits()
  const [params] = useSearchParams()
  const [period, from, to] = ['period', 'from', 'to'].map((k) => params.get(k) ?? CLIENT_FILTERS[k])
  const loadSummary = useCallback(() => getDashboardSummary(periodRange(period, from, to)), [period, from, to])
  const summary = useAsync(loadSummary)
  const campaign = useCampaign()
  const stats = useMemo(() => data && visitStats(data, city ? [city] : cities), [data, cities, city])
  const label =
    period === 'custom'
      ? `${from ? formatDate(from) : '…'} – ${to ? formatDate(to) : 'today'}`
      : PERIODS.find((p) => p.value === period)?.label

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader title="Overview" subtitle={`${brand.fullName}${loadedAt ? ` · last updated ${formatDateTime(loadedAt)}` : ''}`} />
      <ClientFilters
        table={table}
        cities={cities}
        onRefresh={() => {
          reload()
          summary.reload()
        }}
        refreshing={refreshing || summary.refreshing}
      />
      <SummarySections res={summary} client district={city} scope={`${label} · all districts`} />
      {city && <p className="-mt-2 text-xs text-gray-500">{city} is highlighted in the district table; the charts below show only {city}.</p>}
      {campaign.progress && <TargetCard data={campaign.progress} client />}
      {error && !data ? (
        <EmptyState icon={MdCloudOff} title="Couldn’t load the charts" text={error} />
      ) : loading || !stats ? (
        <Spinner className="mx-auto mt-10 size-6 text-brand-700" />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <TrendChart visits={data} note="Per week" />
          <CityChart rows={stats.byCity} period="School visits per district" />
        </div>
      )}
    </div>
  )
}
