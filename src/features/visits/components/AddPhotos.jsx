import { useState } from 'react'
import { Button, Card, Input, Select } from '../../../components/ui'
import { COMMON_PHOTO_CATEGORIES, PHOTO_CATEGORIES, photoCategoryLabel } from '../../../constants/visit'
import { addPhotos } from '../../../services/api/visits.service'
import { compressImage, geoStamp } from '../../../utils/compressImage'

const toOption = (c) => ({ value: c, label: photoCategoryLabel(c) })
const coord = (text, max) => {
  const n = Number(text)
  return text.trim() !== '' && Number.isFinite(n) && Math.abs(n) <= max ? n : null
}

// Admin: add normal photos (v1.29) or school photos (School Board, UDISE Code; v1.30, needs a UDISE code) to an uploaded visit. Location and time start at the visit's GPS, date and
// start time; the Admin can change them. Photos are stamped like the Ground Team's, and stay hidden from the client until "Show" is ticked.
export default function AddPhotos({ visit }) {
  const [category, setCategory] = useState('')
  const [latText, setLatText] = useState(visit.lat == null ? '' : String(visit.lat))
  const [lngText, setLngText] = useState(visit.lng == null ? '' : String(visit.lng))
  // Time taken (stamp + meta): starts at the visit's date and start time; the Admin can change it.
  const [takenText, setTakenText] = useState(`${visit.date}T${visit.startTime ?? '10:00'}`)
  const [files, setFiles] = useState([])
  const [inputKey, setInputKey] = useState(0) // new key clears the file input after upload
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState(null) // { ok, text }

  const lat = coord(latText, 90)
  const lng = coord(lngText, 180)
  const takenAt = takenText ? new Date(takenText) : null
  const ready = category && files.length && lat != null && lng != null && takenAt && !isNaN(takenAt)

  const upload = async () => {
    setSaving(true)
    setResult(null)
    try {
      const photos = await Promise.all(
        files.map(async (file) => {
          const stamp = geoStamp({ lat, lng }, takenAt, { schoolName: visit.schoolName, city: visit.cityName }, photoCategoryLabel(category))
          return { blob: await compressImage(file, { stamp }), lat, lng, takenAt }
        }),
      )
      const warnings = await addPhotos(visit.id, category, photos)
      setFiles([])
      setInputKey((k) => k + 1)
      setResult({ ok: true, text: [`${photos.length} photo(s) added. Tick "Show" to let the client see them.`, ...warnings].join(' ') })
    } catch (err) {
      setResult({ ok: false, text: err.message })
    }
    setSaving(false)
  }

  return (
    <Card className="space-y-3 p-5">
      <div>
        <h2 className="font-bold">Add photos</h2>
        <p className="text-xs text-gray-500">
          Normal{visit.udise ? ' or school' : ''} photos (no headcount photos). Location and time start at the visit's; change them if
          needed.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Select
          label="Category"
          placeholder="Choose…"
          options={[...PHOTO_CATEGORIES, ...(visit.udise ? COMMON_PHOTO_CATEGORIES : [])].map(toOption)}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        />
        <Input
          label="Latitude"
          inputMode="decimal"
          value={latText}
          onChange={(e) => setLatText(e.target.value)}
          error={latText && lat == null ? 'Enter a number from -90 to 90' : undefined}
        />
        <Input
          label="Longitude"
          inputMode="decimal"
          value={lngText}
          onChange={(e) => setLngText(e.target.value)}
          error={lngText && lng == null ? 'Enter a number from -180 to 180' : undefined}
        />
        <Input
          label="Date and time taken"
          type="datetime-local"
          value={takenText}
          onChange={(e) => setTakenText(e.target.value)}
          error={!takenText ? 'Choose a date and time' : undefined}
        />
      </div>
      <input
        key={inputKey}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/bmp"
        multiple
        onChange={(e) => setFiles([...e.target.files])}
        className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:font-semibold file:text-brand-700"
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={upload} loading={saving} disabled={!ready}>
          Upload{files.length ? ` ${files.length} photo(s)` : ''}
        </Button>
        {result && <span className={`text-sm ${result.ok ? 'font-semibold text-green-700' : 'text-accent-600'}`}>{result.text}</span>}
      </div>
    </Card>
  )
}
