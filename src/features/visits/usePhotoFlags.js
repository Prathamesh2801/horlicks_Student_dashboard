import { useState } from 'react'

// Show / ★ Best toggles. The server takes the *complete* list of shown photos, so each save must build on the last one:
// - the change shows at once (kept until `source`, the loaded visit or page data, is reloaded with it)
// - toggles are blocked (busy) while a save runs, so a second click can't send a list without the first change
// - a failed save is undone on screen and its message returned in `error`
export function usePhotoFlags(source) {
  const [local, setLocal] = useState({ of: source, flags: {} })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const flags = local.of === source ? local.flags : {}
  const apply = (photos) => photos.map((p) => (flags[p.id] ? { ...p, ...flags[p.id] } : p))
  // changes: { [photoId]: { show, best } }. request: the save.
  const run = async (changes, request) => {
    setBusy(true)
    setError(null)
    setLocal({ of: source, flags: { ...flags, ...changes } })
    try {
      await request()
    } catch (err) {
      setError(err.message)
      setLocal({ of: source, flags })
    }
    setBusy(false)
  }
  return { apply, run, busy, error }
}
