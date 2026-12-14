import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { MdCheckCircle, MdChevronRight, MdRemoveCircleOutline } from 'react-icons/md'
import PageHeader from '../../components/common/PageHeader'
import { LoadError, NoResults, Pagination, RefreshBar, SortHeader, StaleBanner, TableSkeleton, TableToolbar, useTableState } from '../../components/table'
import { Card, Select } from '../../components/ui'
import { groupSchools, SCHOOL_FILTERS, SCHOOL_PHOTO_FILTERS, schoolMatches } from '../../features/monitoring'
import { useAsync } from '../../hooks/useAsync'
import { usePendingChanges } from '../../hooks/usePendingChanges'
import { getCities, listVisits } from '../../services/api/visits.service'
import { formatNumber, formatShortDate } from '../../utils/format'

const SORT = {
  school: (s) => s.schoolName,
  city: (s) => s.district,
  visits: (s) => s.visits.length,
  date: (s) => s.lastDate,
  students: (s) => s.students,
}
const SORT_OPTIONS = [
  { value: '-date', label: 'Last visited first' },
  { value: '-visits', label: 'Most visits' },
  { value: '-students', label: 'Most students' },
  { value: 'school', label: 'School A–Z' },
  { value: 'city', label: 'District A–Z' },
]

function PhotoTick({ ok, label }) {
  return ok ? (
    <MdCheckCircle className="size-5 text-green-600" aria-label={`${label}: yes`} title={label} />
  ) : (
    <MdRemoveCircleOutline className="size-5 text-gray-300" aria-label={`${label}: missing`} title={`${label} missing`} />
  )
}

// Admin: School catalog. One row per school (UDISE code) with all its visits, all time.
export default function SchoolsPage() {
  const navigate = useNavigate()
  const load = useCallback(() => listVisits(), [])
  const { data, error, loading, refreshing, reload } = useAsync(load)
  usePendingChanges(reload)
  const { schools, noUdise } = useMemo(() => groupSchools(data), [data])

  const table = useTableState({
    rows: data && schools,
    filters: SCHOOL_FILTERS,
    defaultSort: '-date',
    sortValue: SORT,
    searchText: (s) => `${s.names.join(' ')} ${s.udise} ${s.district ?? ''} ${s.village ?? ''}`,
    matches: schoolMatches,
  })
  const [cities, setCities] = useState([])
  useEffect(() => {
    getCities().then(setCities, () => {})
  }, [])

  const open = (s) => navigate(`/admin/schools/${encodeURIComponent(s.udise)}`)
  const h = (label, field, className, firstDesc) => <SortHeader label={label} field={field} table={table} className={className} firstDesc={firstDesc} />

  return (
    <div className="space-y-4">
      <PageHeader
        title="School catalog"
        subtitle={
          loading
            ? 'Loading…'
            : `${formatNumber(schools.length)} schools by UDISE code · ${formatNumber(schools.filter((s) => s.board).length)} with a School Board photo${noUdise ? ` · ${formatNumber(noUdise)} visits without UDISE` : ''}`
        }
      />

      <TableToolbar table={table} placeholder="Search school, UDISE, district or village" onRefresh={reload} refreshing={refreshing} sortOptions={SORT_OPTIONS}>
        <Select
          label="District"
          placeholder="All districts"
          value={table.state.city}
          onChange={(e) => table.set({ city: e.target.value })}
          options={cities.map((c) => ({ value: c, label: c }))}
        />
        <Select
          label="School photos"
          placeholder="All schools"
          value={table.state.photos}
          onChange={(e) => table.set({ photos: e.target.value })}
          options={SCHOOL_PHOTO_FILTERS}
        />
      </TableToolbar>

      {error && data && <StaleBanner message={error} onRetry={reload} />}
      {error && !data ? (
        <LoadError message={error} onRetry={reload} />
      ) : (
        <Card className="overflow-hidden">
          <RefreshBar active={refreshing && !loading} />
          {loading ? (
            <TableSkeleton />
          ) : table.total === 0 ? (
            <NoResults onClear={table.isFiltered ? table.reset : undefined} text={table.isFiltered ? undefined : 'No visits with a UDISE code yet.'} />
          ) : (
            <div className={`transition-opacity ${refreshing ? 'opacity-60' : ''}`}>
              <table className="hidden w-full text-left text-sm md:table">
                <thead className="bg-page text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <tr>
                    {h('School', 'school', 'px-5 py-3')}
                    {h('District', 'city')}
                    {h('Visits', 'visits', undefined, true)}
                    {h('Last visit', 'date', undefined, true)}
                    {h('Students', 'students', 'hidden px-3 py-3 lg:table-cell', true)}
                    <th className="px-3 py-3">Board</th>
                    <th className="px-3 py-3">UDISE photo</th>
                    <th className="w-10" aria-hidden="true" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {table.rows.map((s) => (
                    <tr
                      key={s.udise}
                      tabIndex={0}
                      onClick={() => open(s)}
                      onKeyDown={(e) => e.key === 'Enter' && open(s)}
                      className="cursor-pointer outline-none transition hover:bg-brand-50 focus-visible:bg-brand-50"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-semibold">{s.schoolName}</p>
                        <p className="text-xs text-gray-500">
                          UDISE {s.udise}
                          {s.names.length > 1 && ` · also named ${s.names.length - 1} other way${s.names.length > 2 ? 's' : ''}`}
                        </p>
                      </td>
                      <td className="px-3 py-3.5 text-gray-700">
                        {s.district}
                        {s.village && <span className="block text-xs text-gray-500">{s.village}</span>}
                      </td>
                      <td className="px-3 py-3.5">
                        <span className="font-bold">{s.visits.length}</span>
                        <span className="block text-xs text-gray-500">
                          {s.approved} approved{s.waiting ? ` · ${s.waiting} waiting` : ''}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-gray-700">{formatShortDate(s.lastDate)}</td>
                      <td className="hidden px-3 py-3.5 font-semibold lg:table-cell">{formatNumber(s.students)}</td>
                      <td className="px-3 py-3.5">
                        <PhotoTick ok={s.board} label="School Board photo" />
                      </td>
                      <td className="px-3 py-3.5">
                        <PhotoTick ok={s.udisePhoto} label="UDISE Code photo" />
                      </td>
                      <td className="pr-4 text-gray-400">
                        <MdChevronRight className="size-5" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="divide-y divide-gray-100 md:hidden">
                {table.rows.map((s) => (
                  <li key={s.udise}>
                    <Link to={`/admin/schools/${encodeURIComponent(s.udise)}`} className="flex items-center gap-3 px-4 py-3 active:bg-brand-50">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{s.schoolName}</p>
                        <p className="truncate text-xs text-gray-500">
                          {s.district} · UDISE {s.udise} · {s.visits.length} visit{s.visits.length === 1 ? '' : 's'}
                        </p>
                      </div>
                      <PhotoTick ok={s.board} label="School Board photo" />
                      <PhotoTick ok={s.udisePhoto} label="UDISE Code photo" />
                      <MdChevronRight className="size-5 shrink-0 text-gray-400" />
                    </Link>
                  </li>
                ))}
              </ul>
              <Pagination table={table} noun="schools" />
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
