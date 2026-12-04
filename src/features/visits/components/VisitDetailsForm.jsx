import { useEffect, useState } from 'react'
import { MdLocationOn } from 'react-icons/md'
import BottomBar from '../../../components/common/BottomBar'
import { Button, Card, Input, Select, Spinner } from '../../../components/ui'
import { useGeolocation } from '../../../hooks/useGeolocation'
import { CLASS_CATEGORIES, SCHOOL_TYPES } from '../../../constants/visit'
import { DEFAULT_SETTINGS, getFormSettings } from '../../../services/api/settings.service'
import { getDistricts } from '../../../services/api/visits.service'
import { formatCoords, formatTime, todayISO } from '../../../utils/format'

function LocationBox({ geo, onRetry }) {
  if (geo.coords)
    return (
      <div className="flex items-start gap-3 rounded-xl bg-green-50 p-3.5 ring-1 ring-green-100">
        <MdLocationOn className="mt-0.5 size-5 shrink-0 text-green-600" />
        <div className="text-sm">
          <p className="font-semibold text-green-700">Location captured (±{geo.coords.accuracy} m)</p>
          <p className="text-xs text-gray-700">
            {formatCoords(geo.coords.lat, geo.coords.lng)} · {formatTime(geo.coords.capturedAt)}
          </p>
        </div>
      </div>
    )
  return (
    <div
      className={`flex items-center gap-3 rounded-xl p-3.5 text-sm ${geo.error ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-600'}`}
    >
      {geo.loading ? <Spinner className="size-5 shrink-0" /> : <MdLocationOn className="size-5 shrink-0" />}
      <p className="flex-1">{geo.loading ? 'Getting your location…' : (geo.error ?? 'Location is needed to start a visit.')}</p>
      {!geo.loading && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  )
}

// Step 1 of a visit: Date, District, Village, UDISE, School name, School type, Class category, Student count +
// Collateral count, POC name + contact, GPS. Lists come from the server (cached for offline use). Admin → Settings
// turns POC name / Contact number on (shown and required) or off (not asked); every other field, including Student
// count and Collateral count (server v1.28), is always required.
// initial = a draft being edited: its values are filled in, and its location and start time are kept (not captured again).
export default function VisitDetailsForm({ onSubmit, submitting, initial }) {
  const editing = !!initial
  const [form, setForm] = useState(() => {
    const v = (k) => String(initial?.[k] ?? '')
    return {
      date: initial?.date ?? todayISO(),
      district: initial?.district ?? initial?.city ?? '',
      village: v('village'),
      udise: v('udise'),
      schoolName: v('schoolName'),
      schoolType: v('schoolType'),
      classCategory: v('classCategory'),
      studentCount: v('studentCount'),
      collateralCount: v('collateralCount'),
      pocName: v('pocName'),
      pocContact: v('pocContact'),
    }
  })
  // Visit Start Timestamp: when the form was first opened (not when it's submitted).
  const [startedAt] = useState(() => initial?.startedAt ?? new Date().toISOString())
  const [districts, setDistricts] = useState([])
  const [districtsError, setDistrictsError] = useState(null)
  const [fields, setFields] = useState(DEFAULT_SETTINGS) // admin on / off for poc_name and poc_contact
  const live = useGeolocation()
  const { locate } = live
  const geo = editing
    ? { coords: { lat: initial.lat, lng: initial.lng, accuracy: initial.accuracy, capturedAt: initial.startedAt ?? initial.createdAt } }
    : live

  useEffect(() => {
    getDistricts().then(setDistricts, (e) => setDistrictsError(e.message))
    getFormSettings().then((r) => setFields(r.settings))
    if (!editing) locate().catch(() => {})
  }, [locate, editing])

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const digits = (key, n) => (e) => setForm((f) => ({ ...f, [key]: e.target.value.replace(/\D/g, '').slice(0, n) }))
  const contactValid = /^[6-9]\d{9}$/.test(form.pocContact)
  // Admin settings (server visit_form.php): hidden = not asked; optional = may be empty, but valid if filled.
  const shown = (name) => fields[name] ?? true // only poc_name / poc_contact can be off
  const req = shown
  // Server limits (v1.28): students 0–100,000, collateral items 0–1,000,000.
  const studentsValid = Number(form.studentCount) <= 100000
  const collateralValid = Number(form.collateralCount) <= 1000000
  const ok = (name, filled, valid = true) => !shown(name) || (filled ? valid : !req(name))
  const ready =
    form.date &&
    form.district &&
    form.schoolName.trim().length >= 2 &&
    ok('village', !!form.village.trim(), form.village.trim().length >= 2) &&
    ok('udise', !!form.udise) &&
    ok('school_type', !!form.schoolType) &&
    ok('class_category', !!form.classCategory) &&
    ok('student_count', form.studentCount !== '', studentsValid) &&
    ok('collateral_count', form.collateralCount !== '', collateralValid) &&
    ok('poc_name', !!form.pocName.trim(), form.pocName.trim().length >= 2) &&
    ok('poc_contact', !!form.pocContact, contactValid) &&
    geo.coords
  // What still stops "Continue", in form order (shown above the button).
  const missing = [
    !form.district && 'District',
    !ok('village', !!form.village.trim(), form.village.trim().length >= 2) && 'Village',
    !ok('udise', !!form.udise) && 'UDISE code',
    form.schoolName.trim().length < 2 && 'School name',
    !ok('school_type', !!form.schoolType) && 'School type',
    !ok('class_category', !!form.classCategory) && 'Class category',
    !ok('student_count', form.studentCount !== '', studentsValid) && 'Student count',
    !ok('collateral_count', form.collateralCount !== '', collateralValid) && 'Collateral count',
    !ok('poc_name', !!form.pocName.trim(), form.pocName.trim().length >= 2) && 'POC name',
    !ok('poc_contact', !!form.pocContact, contactValid) && 'Contact number',
    !geo.coords && 'Location',
  ].filter(Boolean)
  const optional = (name, label) => (req(name) ? label : `${label} (optional)`)

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!ready) return
    const { lat, lng, accuracy } = geo.coords
    const only = (name, v) => (shown(name) ? v : '')
    onSubmit({
      ...form,
      city: form.district, // drafts and the photo geo-tag use `city` for the district
      village: only('village', form.village.trim()),
      udise: only('udise', form.udise),
      schoolType: only('school_type', form.schoolType),
      classCategory: only('class_category', form.classCategory),
      studentCount: form.studentCount,
      collateralCount: form.collateralCount,
      schoolName: form.schoolName.trim(),
      pocName: only('poc_name', form.pocName.trim()),
      pocContact: only('poc_contact', form.pocContact),
      lat,
      lng,
      accuracy,
      startedAt: shown('start_time') ? startedAt : null,
    })
  }

  return (
    <form onSubmit={handleSubmit}>
      <Card className="space-y-4 p-5">
        <Input label="Date" type="date" value={form.date} max={todayISO()} onChange={set('date')} required />
        <Select
          label="District"
          placeholder="Select district"
          hint={districtsError ? `Couldn’t load districts: ${districtsError} Connect to the internet once.` : undefined}
          value={form.district}
          onChange={set('district')}
          options={districts.map((d) => ({ value: d, label: d }))}
          required
        />
        {shown('village') && (
          <Input
            label={optional('village', 'Village')}
            value={form.village}
            onChange={set('village')}
            minLength={2}
            maxLength={100}
            autoComplete="off"
            required={req('village')}
          />
        )}
        {shown('udise') && (
          <Input
            label={optional('udise', 'UDISE code')}
            inputMode="numeric"
            placeholder="School code (up to 15 digits)"
            value={form.udise}
            onChange={digits('udise', 15)}
            maxLength={15}
            autoComplete="off"
            required={req('udise')}
          />
        )}
        <Input
          label="School name"
          placeholder="e.g. Govt. UP School, Patia"
          value={form.schoolName}
          onChange={set('schoolName')}
          minLength={2}
          maxLength={150}
          autoComplete="off"
          required
        />
        {(shown('school_type') || shown('class_category')) && (
          <div className="grid grid-cols-2 gap-3">
            {shown('school_type') && (
              <Select
                label={optional('school_type', 'School type')}
                placeholder="Select"
                value={form.schoolType}
                onChange={set('schoolType')}
                options={SCHOOL_TYPES}
                required={req('school_type')}
              />
            )}
            {shown('class_category') && (
              <Select
                label={optional('class_category', 'Class category')}
                placeholder="Select"
                value={form.classCategory}
                onChange={set('classCategory')}
                options={CLASS_CATEGORIES}
                required={req('class_category')}
              />
            )}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Student count"
            inputMode="numeric"
            placeholder="e.g. 120"
            value={form.studentCount}
            onChange={digits('studentCount', 6)}
            autoComplete="off"
            error={studentsValid ? undefined : 'Up to 1,00,000'}
            required
          />
          <Input
            label="Collateral count"
            inputMode="numeric"
            placeholder="e.g. 40"
            value={form.collateralCount}
            onChange={digits('collateralCount', 7)}
            autoComplete="off"
            error={collateralValid ? undefined : 'Up to 10,00,000'}
            required

          />
        </div>
        {shown('poc_name') && (
          <Input

            label={optional('poc_name', 'POC name')}
            value={form.pocName}
            onChange={set('pocName')}
            minLength={2}
            maxLength={100}
            autoComplete="off"
            required={req('poc_name')}
          />
        )}
        {shown('poc_contact') && (
          <Input
            label={optional('poc_contact', 'Contact number')}
            type="tel"
            inputMode="numeric"
            placeholder="10-digit mobile number"
            value={form.pocContact}
            onChange={digits('pocContact', 10)}
            maxLength={10}
            autoComplete="off"
            error={
              form.pocContact && !contactValid
                ? form.pocContact.length < 10
                  ? `${10 - form.pocContact.length} more digits`
                  : 'Mobile numbers start with 6, 7, 8 or 9'
                : undefined
            }
            required={req('poc_contact')}
          />
        )}
        <LocationBox geo={geo} onRetry={() => locate().catch(() => {})} />
        <p className="text-xs text-gray-500">
          {editing ? 'Location and time from when the visit was started. They don’t change.' : 'Location and time are saved automatically and can’t be typed in.'}
        </p>
      </Card>

      <BottomBar>
        {missing.length > 0 && (
          <p className="mb-2 text-center text-xs text-gray-600">
            {editing ? 'To save' : 'To continue'}, fill or fix: <b className="text-red-600">{missing.join(', ')}</b>
          </p>
        )}
        <Button type="submit" size="xl" className="w-full" disabled={!ready} loading={submitting}>
          {editing ? 'Save changes' : 'Continue to photos'}
        </Button>
      </BottomBar>
    </form>
  )
}
