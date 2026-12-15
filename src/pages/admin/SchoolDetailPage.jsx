import { useCallback } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { MdChevronRight } from 'react-icons/md'
import PageHeader from '../../components/common/PageHeader'
import { StaleBanner } from '../../components/table'
import { Badge, Card, Spinner } from '../../components/ui'
import { AUDIT } from '../../constants/visit'
import { VisitsTable } from '../../features/monitoring'
import { PhotoGrid, usePhotoFlags } from '../../features/visits'
import { useAsync } from '../../hooks/useAsync'
import { getSchool } from '../../services/api/catalogue.service'
import { listVisits, setClientCommonPhotos } from '../../services/api/visits.service'
import { formatDate, formatNumber } from '../../utils/format'

function Stat({ label, value, sub }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      {sub && <p className="text-xs text-gray-500">{sub}</p>}
    </Card>
  )
}

// Client / Auditor: the school's visits, without Ground Team or review details.
function ClientVisitList({ visits }) {
  return (
    <ul className="divide-y divide-gray-100">
      {visits.map((v) => {
        const a = AUDIT[v.audit?.status ?? 'none']
        return (
          <li key={v.id}>
            <Link to={`/client/visits/${v.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-brand-50">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  {formatDate(v.date)}
                  {v.classCategory && <Badge tone="brand">Class {v.classCategory}</Badge>}
                </p>
                <p className="truncate text-xs text-gray-500">
                  Student count {formatNumber(v.studentCount)} · Unique students{' '}
                  {formatNumber(v.headcount)}
                </p>
              </div>
              <Badge tone={a.tone}>{a.label}</Badge>
              <MdChevronRight className="size-5 shrink-0 text-gray-400" />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

// One school of the School catalog: server totals (v1.31), the shared School Board / UDISE Code photos (v1.30) and every visit.
// client = Client / Auditor: approved visits only, photos read only.
export default function SchoolDetailPage({ client }) {
  const { udise } = useParams()
  const navigate = useNavigate()
  // ponytail: the visit list has no UDISE filter, so it loads all visits and keeps this school's; ask for `udise` on
  // GET Staff/visit.php if it gets slow.
  const load = useCallback(async () => {
    const [school, all] = await Promise.all([getSchool(udise), listVisits()])
    const visits = all.filter((v) => v.udise?.trim().toUpperCase() === udise.toUpperCase() && (!client || v.review === 'approved'))
    return { school, visits }
  }, [udise, client])
  // No reload on saved changes: the only change here is Show, shown at once by usePhotoFlags (a reload would fetch every visit again).
  const { data, error, refreshing, reload } = useAsync(load)
  const flags = usePhotoFlags(data)
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(client ? '/client/schools' : '/admin/schools'))

  if (error && !data) return <StaleBanner message={error} onRetry={reload} />
  if (!data) return <Spinner className="mx-auto mt-10 size-6 text-brand-700" />
  const { school, visits } = data
  if (!school) return <PageHeader title="School not found" subtitle={`No visits with UDISE code ${udise}.`} back={back} />

  // Shared by every visit of the school, so any visit's list will do.
  const photos = flags.apply(visits[0]?.commonPhotos ?? [])
  const flag = (photo, { show }) => {
    const ids = photos.filter((p) => (p.id === photo.id ? show : p.show)).map((p) => p.id)
    flags.run({ [photo.id]: { show } }, () => setClientCommonPhotos(visits[0].id, ids))
  }

  return (
    <div className={`space-y-6 transition-opacity ${refreshing && !flags.busy ? 'opacity-70' : ''}`}>
      {error && <StaleBanner message={error} onRetry={reload} />}
      <PageHeader
        title={school.schoolName}
        subtitle={[school.district, school.village, school.schoolType, `UDISE ${school.udise}`].filter(Boolean).join(' · ')}
        back={back}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Sessions"
          value={formatNumber(school.sessions)}
          sub={client ? `last on ${formatDate(school.lastDate)}` : `${school.review.waiting} waiting · ${school.review.rejected} rejected`}
        />
        <Stat label="Student count" value={formatNumber(school.students)} />
        <Stat label="Unique students (AI)" value={formatNumber(school.headcount)} sub="added up per session" />
        <Stat label="Collateral count" value={formatNumber(school.collateral)} />
      </div>

      <Card className="overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-page text-xs font-semibold uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-5 py-3">Class</th>
              <th className="px-3 py-3">Sessions</th>
              <th className="px-3 py-3">Students</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {school.classes.map((c) => (
              <tr key={c.label}>
                <td className="px-5 py-2.5 font-semibold">{c.label}</td>
                <td className="px-3 py-2.5">{c.sessions}</td>
                <td className="px-3 py-2.5">{formatNumber(c.students)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="border-t border-gray-100 px-5 py-2.5 text-xs text-gray-500">
          Audit: {school.audit.approved} approved · {school.audit.none} not audited · {school.audit.rejected} rejected
          {!client && school.staff.length > 0 && ` · Ground Team: ${school.staff.join(', ')}`}
        </p>
      </Card>

      <section>
        <h2 className="mb-2 font-bold">
          School photos ({photos.length})
          {!client && (
            <span className="ml-1 text-sm font-normal text-gray-500">
              · shared by every visit of this school · {photos.filter((p) => p.show).length} shown to client
            </span>
          )}
        </h2>
        {flags.error && (
          <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            Not saved: {flags.error}
          </p>
        )}
        {photos.length ? (
          <PhotoGrid photos={photos} onFlag={client ? undefined : flag} busy={flags.busy} className="grid-cols-3 sm:grid-cols-4 xl:grid-cols-6" />
        ) : (
          <p className="text-sm text-gray-500">
            No School Common Details or UDISE Code photo yet.{!client && ' Add one from any visit’s “Add photos” card.'}
          </p>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-bold">Visits ({visits.length})</h2>
        <Card className="overflow-hidden">
          {client ? <ClientVisitList visits={visits} /> : <VisitsTable visits={visits} />}
        </Card>
      </section>
    </div>
  )
}
