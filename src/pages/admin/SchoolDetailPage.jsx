import { useCallback, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import PageHeader from '../../components/common/PageHeader'
import { Card, Spinner } from '../../components/ui'
import { findSchool, VisitsTable } from '../../features/monitoring'
import { PhotoGrid } from '../../features/visits'
import { useAsync } from '../../hooks/useAsync'
import { usePendingChanges } from '../../hooks/usePendingChanges'
import { listVisits, setClientCommonPhotos } from '../../services/api/visits.service'
import { formatDate, formatNumber } from '../../utils/format'

function Stat({ label, value }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </Card>
  )
}

// Admin: one school (UDISE code) of the School catalog: its shared School Board / UDISE Code photos and every visit.
export default function SchoolDetailPage() {
  const { udise } = useParams()
  const navigate = useNavigate()
  // ponytail: loads all visits and picks this school's; ask the server for a udise filter if it gets slow.
  const load = useCallback(() => listVisits(), [])
  const { data, error, reload } = useAsync(load)
  usePendingChanges(reload)
  const [flagError, setFlagError] = useState(null)

  if (error && !data) return <p className="text-red-600">{error}</p>
  if (!data) return <Spinner className="mx-auto mt-10 size-6 text-brand-700" />
  const school = findSchool(data, udise)
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/admin/schools'))
  if (!school)
    return <PageHeader title="School not found" subtitle={`No visits with UDISE code ${udise}.`} back={back} />

  // Show is shared: the list goes with any visit of the school.
  const flag = async (photo, { show }) => {
    setFlagError(null)
    const ids = school.commonPhotos.filter((p) => (p.id === photo.id ? show : p.show)).map((p) => p.id)
    await setClientCommonPhotos(school.visits[0].id, ids).catch((err) => setFlagError(err.message))
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={school.schoolName}
        subtitle={[school.district, school.village, `UDISE ${school.udise}`].filter(Boolean).join(' · ')}
        back={back}
      />
      {school.names.length > 1 && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Names used on visits: {school.names.join(' · ')}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Visits" value={formatNumber(school.visits.length)} />
        <Stat label="Approved" value={`${formatNumber(school.approved)}${school.waiting ? ` · ${school.waiting} waiting` : ''}`} />
        <Stat label="Student count" value={formatNumber(school.students)} />
        <Stat label="Unique students" value={formatNumber(school.headcount)} />
      </div>

      <section>
        <h2 className="mb-2 font-bold">
          School photos ({school.commonPhotos.length})
          <span className="ml-1 text-sm font-normal text-gray-500">
            · shared by every visit of this school · {school.commonPhotos.filter((p) => p.show).length} shown to client
          </span>
        </h2>
        {flagError && (
          <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {flagError}
          </p>
        )}
        {school.commonPhotos.length ? (
          <PhotoGrid photos={school.commonPhotos} onFlag={flag} className="grid-cols-3 sm:grid-cols-4 xl:grid-cols-6" />
        ) : (
          <p className="text-sm text-gray-500">
            No School Board or UDISE Code photo yet. Add one from any visit's “Add photos” card.
          </p>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-bold">
          Visits ({school.visits.length})
          <span className="ml-1 text-sm font-normal text-gray-500">· last on {formatDate(school.lastDate)}</span>
        </h2>
        <Card className="overflow-hidden">
          <VisitsTable visits={school.visits} />
        </Card>
      </section>
    </div>
  )
}
