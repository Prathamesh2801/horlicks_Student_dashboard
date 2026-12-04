import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import TopBar from '../../components/common/TopBar'
import { EmptyState, Spinner } from '../../components/ui'
import { useDraft, VisitDetailsForm } from '../../features/visits'
import { updateDraft } from '../../services/drafts/draftStore'

// Change the details of a visit that is still on the phone (draft, waiting for internet, or not uploaded).
// Saving puts it back to "draft": the Ground Team checks the photos and taps Submit again.
export default function EditDraftPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { draft } = useDraft(id)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const back = `/staff/drafts/${id}`

  const handleSubmit = async (details) => {
    setSaving(true)
    setError(null)
    try {
      await updateDraft(id, { ...details, state: 'draft', error: null })
      navigate(back, { replace: true })
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <>
      <TopBar title="Edit visit details" subtitle={draft?.schoolName} back={back} />
      {draft === undefined ? (
        <Spinner className="mx-auto mt-16 size-8" />
      ) : draft === null ? (
        <EmptyState title="Draft not found" text="It was already uploaded or deleted." />
      ) : (
        <>
          {error && (
            <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <VisitDetailsForm initial={draft} onSubmit={handleSubmit} submitting={saving} />
        </>
      )}
    </>
  )
}
