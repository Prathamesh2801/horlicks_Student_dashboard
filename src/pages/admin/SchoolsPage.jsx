import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { MdChevronRight } from 'react-icons/md'
import ExportMenu from '../../components/common/ExportMenu'
import PageHeader from '../../components/common/PageHeader'
import { LoadError, NoResults, Pagination, PeriodFilter, RefreshBar, SortHeader, StaleBanner, TableSkeleton, TableToolbar, useTableState } from '../../components/table'
import { Badge, Card, Select } from '../../components/ui'
import { CLASS_CATEGORIES, periodRange } from '../../constants/visit'
import { useAsync } from '../../hooks/useAsync'
import { usePendingChanges } from '../../hooks/usePendingChanges'
import { listCatalogue } from '../../services/api/catalogue.service'
import { getCities } from '../../services/api/visits.service'
import { formatNumber, formatShortDate, todayISO } from '../../utils/format'

const FILTERS = { city: '', period: 'all', from: '', to: '' }
const SORT_OPTIONS = [
  { value: '-date', label: 'Last visited first' },
  { value: '-sessions', label: 'Most sessions' },
  { value: '-students', label: 'Most students' },
  { value: 'school', label: 'School A–Z' },
  { value: 'city', label: 'District A–Z' },
]

// Status counts as pills (zeros faded), and as text for Excel ("2 Approved, 1 Waiting, 0 Rejected").
const REVIEW_PILLS = [['approved', 'Approved', 'green'], ['waiting', 'Waiting', 'amber'], ['rejected', 'Rejected', 'red']]
const AUDIT_PILLS = [['approved', 'Approved', 'green'], ['none', 'Not audited', 'gray'], ['rejected', 'Rejected', 'red']]
const pillText = (counts, pills) => pills.map(([k, label]) => `${counts[k]} ${label}`).join(', ')
const Pills = ({ counts, pills }) => (
  <div className="flex flex-col items-start gap-1">
    {pills.map(([k, label, tone]) => (
      <Badge key={k} tone={tone} className={counts[k] ? '' : 'opacity-40'}>
        {counts[k]} {label}
      </Badge>
    ))}
  </div>
)

// The server's catalogue columns, in its order (GET /catalogue.php, v1.31). One list for the table and the Excel / CSV file.
//   value: export + sort value · cell: what the table shows (default value) · num: right-aligned number
//   sort: sort key · group: header over two columns · admin: Admin only (no Ground Team or review data for Client / Auditor)
const COLUMNS = [
  { label: 'Date', value: (s) => s.lastDate, cell: (s) => formatShortDate(s.lastDate), sort: 'date', nowrap: true },
  { label: 'Catalogue ID', value: (s) => s.catalogueId, nowrap: true, muted: true },
  { label: 'District', value: (s) => s.district, sort: 'city' },
  { label: 'Village/Town', value: (s) => s.village },
  { label: 'School name', value: (s) => s.schoolName, sort: 'school', strong: true, wide: true },
  { label: 'UDISE code', value: (s) => s.udise, nowrap: true },
  { label: 'School type', value: (s) => s.schoolType },
  { label: 'Ground Team', value: (s) => s.staff.join(', '), admin: true },
  { label: 'Class categories', value: (s) => s.classCategories.join(', '), nowrap: true },
  { label: 'Total sessions', value: (s) => s.sessions, sort: 'sessions', num: true, strong: true },
  ...CLASS_CATEGORIES.flatMap((c, i) => [
    { group: `Class ${c.label}`, label: 'Sessions', exportLabel: `Sessions class ${c.label}`, value: (s) => s.classes[i].sessions, num: true },
    { group: `Class ${c.label}`, label: 'Students', exportLabel: `Students class ${c.label}`, value: (s) => s.classes[i].students, num: true },
  ]),
  { label: 'Student count (manual)', value: (s) => s.students, sort: 'students', num: true, strong: true },
  { label: 'Student count (AI)', value: (s) => s.headcount, sort: 'headcount', num: true },
  { label: 'Collateral count', value: (s) => s.collateral, sort: 'collateral', num: true },
  { label: 'Admin status', value: (s) => pillText(s.review, REVIEW_PILLS), cell: (s) => <Pills counts={s.review} pills={REVIEW_PILLS} />, admin: true },
  { label: 'Audit status', value: (s) => pillText(s.audit, AUDIT_PILLS), cell: (s) => <Pills counts={s.audit} pills={AUDIT_PILLS} /> },
]
const SORT = Object.fromEntries(COLUMNS.filter((c) => c.sort).map((c) => [c.sort, c.value]))

const show = (v) => (v == null || v === '' ? '—' : v)

const exportRows = (schools, columns) => [columns.map((c) => c.exportLabel ?? c.label), ...schools.map((s) => columns.map((c) => c.value(s)))]

// Two header rows: class groups ("Class 1–3" over Sessions + Students); every other column spans both rows.
function Header({ columns, table }) {
  const groups = columns.filter((c, i) => c.group && columns[i - 1]?.group !== c.group)
  const th = 'border-b border-gray-200 px-3 py-2.5'
  return (
    <thead className="bg-page text-xs font-semibold uppercase tracking-wide text-gray-500">
      <tr>
        {columns.map((c, i) =>
          c.group ? (
            columns[i - 1]?.group !== c.group && (
              <th key={c.group} colSpan={2} className={`${th} border-x text-center`}>
                {c.group}
              </th>
            )
          ) : (
            <SortHeader
              key={c.label}
              label={c.label}
              field={c.sort}
              table={table}
              firstDesc={c.num || c.sort === 'date'}
              rowSpan={2}
              className={`${th} ${c.num ? 'text-right' : ''} ${i === 0 ? 'pl-5' : ''}`}
            />
          ),
        )}
        <th rowSpan={2} className={`${th} w-10`} aria-hidden="true" />
      </tr>
      <tr>
        {groups.flatMap((g) =>
          columns
            .filter((c) => c.group === g.group)
            .map((c, j) => (
              <th key={`${g.group}-${c.label}`} className={`${th} text-right ${j === 0 ? 'border-l' : 'border-r'}`}>
                {c.label}
              </th>
            )),
        )}
      </tr>
    </thead>
  )
}

// School catalog (server v1.31): one row per school (UDISE code) with all its visits ("sessions") added up.
// client = Client / Auditor view: the server counts only approved visits; no Ground Team or review details.
export default function SchoolsPage({ client }) {
  const base = client ? '/client' : '/admin'
  const columns = client ? COLUMNS.filter((c) => !c.admin) : COLUMNS
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const get = (k) => params.get(k) ?? FILTERS[k]
  const [city, period, from, to] = ['city', 'period', 'from', 'to'].map(get)
  const load = useCallback(() => listCatalogue({ city, ...periodRange(period, from, to) }), [city, period, from, to])
  const { data, error, loading, refreshing, reload } = useAsync(load)
  usePendingChanges(reload)

  const table = useTableState({
    rows: data?.schools ?? null,
    filters: FILTERS,
    defaultSort: '-date',
    sortValue: SORT,
    searchText: (s) => `${s.schoolName} ${s.udise} ${s.catalogueId} ${s.district ?? ''} ${s.village ?? ''}`,
  })
  const [cities, setCities] = useState([])
  useEffect(() => {
    getCities().then(setCities, () => {})
  }, [])

  const rows = table.filtered ?? []
  const sum = (f) => rows.reduce((n, s) => n + f(s), 0)
  const link = (s) => `${base}/schools/${encodeURIComponent(s.udise)}`

  return (
    <div className="space-y-4">
      <PageHeader
        title="School catalog"
        subtitle={
          loading
            ? 'Loading…'
            : `One row per school (UDISE code), all its sessions added up${!client && data.noUdise ? ` · ${formatNumber(data.noUdise)} visits without UDISE not listed` : ''}`
        }
        action={
          <ExportMenu
            filename={`school-catalog-${todayISO()}`}
            getRows={() => exportRows(rows, columns)}
            count={table.total}
            noun="schools"
            sheet="Schools"
            disabled={!table.total}
          />
        }
      />

      <TableToolbar table={table} placeholder="Search school, UDISE, catalogue ID, district or village" onRefresh={reload} refreshing={refreshing} sortOptions={SORT_OPTIONS}>
        <PeriodFilter table={table} />
        <Select
          label="District"
          placeholder="All districts"
          value={table.state.city}
          onChange={(e) => table.set({ city: e.target.value })}
          options={cities.map((c) => ({ value: c, label: c }))}
        />
      </TableToolbar>

      {data && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            ['Schools', table.total],
            ['Total sessions', sum((s) => s.sessions)],
            ['Student count (manual)', sum((s) => s.students)],
            ['Student count (AI)', sum((s) => s.headcount)],
            ['Collateral count', sum((s) => s.collateral)],
          ].map(([label, n]) => (
            <Card key={label} className="p-4">
              <p className="text-xs font-semibold text-gray-500">{label}</p>
              <p className="text-2xl font-bold">{formatNumber(n)}</p>
            </Card>
          ))}
        </div>
      )}

      {error && data && <StaleBanner message={error} onRetry={reload} />}
      {error && !data ? (
        <LoadError message={error} onRetry={reload} />
      ) : (
        <Card className="overflow-hidden">
          <RefreshBar active={refreshing && !loading} />
          {loading ? (
            <TableSkeleton />
          ) : table.total === 0 ? (
            <NoResults onClear={table.isFiltered ? table.reset : undefined} text={table.isFiltered ? undefined : 'No schools yet.'} />
          ) : (
            <div className={`transition-opacity ${refreshing ? 'opacity-60' : ''}`}>
              {/* Every server column: the table scrolls sideways on smaller screens. */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-max text-left text-sm">
                  <Header columns={columns} table={table} />
                  <tbody className="divide-y divide-gray-100">
                    {table.rows.map((s) => (
                      <tr
                        key={s.udise}
                        tabIndex={0}
                        onClick={() => navigate(link(s))}
                        onKeyDown={(e) => e.key === 'Enter' && navigate(link(s))}
                        className="cursor-pointer align-top outline-none transition hover:bg-brand-50 focus-visible:bg-brand-50"
                      >
                        {columns.map((c, i) => (
                          <td
                            key={c.exportLabel ?? c.label}
                            className={[
                              'px-3 py-3',
                              i === 0 && 'pl-5',
                              c.num && 'text-right tabular-nums',
                              c.group && (c.label === 'Sessions' ? 'border-l border-gray-100' : 'border-r border-gray-100'),
                              c.strong ? 'font-semibold text-gray-900' : c.muted ? 'text-xs text-gray-500' : 'text-gray-700',
                              c.nowrap && 'whitespace-nowrap',
                              c.wide && 'min-w-48',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                          >
                            {show((c.cell ?? c.value)(s))}
                          </td>
                        ))}
                        <td className="py-3 pr-4 text-gray-400">
                          <MdChevronRight className="size-5" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="divide-y divide-gray-100 md:hidden">
                {table.rows.map((s) => (
                  <li key={s.udise}>
                    <Link to={link(s)} className="flex items-center gap-3 px-4 py-3 active:bg-brand-50">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{s.schoolName}</p>
                        <p className="truncate text-xs text-gray-500">
                          {s.district} · UDISE {s.udise} · {formatShortDate(s.lastDate)}
                        </p>
                        <p className="truncate text-xs text-gray-500">
                          {s.sessions} session{s.sessions === 1 ? '' : 's'} · Class {s.classCategories.join(', ') || '—'} · Collateral{' '}
                          {formatNumber(s.collateral)}
                        </p>
                      </div>
                      <div className="text-right text-xs text-gray-500">
                        <span className="block text-sm font-bold text-gray-900">{formatNumber(s.students)}</span>
                        AI {formatNumber(s.headcount)}
                      </div>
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
