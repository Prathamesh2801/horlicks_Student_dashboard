import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { getSchool } from '../../../services/api/catalogue.service'

// "School catalog · N sessions →" for a visit's school (server v1.31). base = '/admin' or '/client'.
export default function SchoolLink({ udise, base }) {
  const [sessions, setSessions] = useState(null)
  useEffect(() => {
    getSchool(udise).then((s) => setSessions(s?.sessions ?? null), () => {})
  }, [udise])
  return (
    <Link to={`${base}/schools/${encodeURIComponent(udise)}`} className="font-semibold text-brand-700 hover:underline">
      School catalog{sessions != null && ` · ${sessions} session${sessions === 1 ? '' : 's'} at this school`} →
    </Link>
  )
}
