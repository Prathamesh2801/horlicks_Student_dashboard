import { api, fileUrl } from './client'
import { CLASS_CATEGORIES, COMMON_PHOTO_KEYS, DISTRICTS } from '../../constants/visit'
import { notifyChange } from './pending.service'

// Server: Staff/visit.php (see docs/SERVER_API.md → Staff · Visits)
// Staff only ever get their own visits; admins get everyone's; clients get only Approved visits (no POC,
// only the normal photos an admin approved).
const VISITS = '/Staff/visit.php'
const PAGE_LIMIT = 100 // server max per page
const NOT_SET = 'Not set' // old visits saved with a city only (v1.21)

// Visit review: server Status ↔ app review
const REVIEW_FROM = { Pending: 'waiting', Approved: 'approved', Rejected: 'rejected' }
const REVIEW_TO = { waiting: 'Pending', approved: 'Approved', rejected: 'Rejected' }
// AI photo: counted later by the server's worker (Pending → Working → Done, or Failed after retries)
const AI_FROM = { Done: 'done', Failed: 'failed' }
// Audit (server v1.18): Is_Audit_Pass true / false / null ↔ app approved / rejected / not audited
const COUNTS = '/Admin/visit_count.php' // admin correction of the counts (v1.19, v1.23, v1.28)
// Class category: the server stores 1, 2, 3; the client calls them 1–3, 4–6, 7–9.
const classLabel = (n) => CLASS_CATEGORIES.find((c) => c.value === String(n))?.label ?? (n == null ? null : String(n))
// Photo category → its upload key ("Sample Distribution" → sample_distribution), as in the server's Options.Photo_Category_Keys
const categoryKey = (c) => c.toLowerCase().replace(/ /g, '_')

// "2026-11-17 11:45:10" (server time, IST) → "2026-11-17T11:45:10"
const toDate = (s) => (s ? s.replace(' ', 'T') : null)

// Server visit → app visit (same shape the pages already use)
function toVisit(v) {
  // S3 photos: the server's temporary signed link (Url). Local photos: Path via our proxy (Url is plain http).
  const photoUrl = (p) => (p.Storage === 's3' ? p.Url : fileUrl(p.Path))
  // Photo's own GPS / time (server stores the *_meta sent on upload); missing on older photos.
  const gps = (p) => ({
    ...(p.Latitude == null ? {} : { lat: Number(p.Latitude), lng: Number(p.Longitude) }),
    accuracy: p.Accuracy ?? null,
    takenAt: toDate(p.Taken_AT),
  })
  // show = the client may see it (normal photos: Is_Approved by an admin; AI photos: always). best = ★ Best (Is_Best).
  const normal = (v.Normal_Photos ?? []).map((p) => ({
    id: `n${p.Photo_ID}`,
    type: 'normal',
    url: photoUrl(p),
    ...gps(p),
    show: Boolean(p.Is_Approved),
    category: p.Category ?? null,
    best: Boolean(p.Is_Best),
  }))
  const ai = (v.AI_Photos ?? []).map((p) => ({
    id: `a${p.Photo_ID}`,
    type: 'headcount',
    url: photoUrl(p),
    ...gps(p),
    show: true,
    ai: { status: AI_FROM[p.AI_Status] ?? 'counting', count: p.Face_Count },
  }))
  // Common school photos (v1.30): shared by every visit with this UDISE. show = Is_Approved, for the whole school.
  const common = (v.Common_Photos ?? []).map((p) => ({
    id: `c${p.Image_ID}`,
    type: 'common',
    url: photoUrl(p),
    ...gps(p),
    show: Boolean(p.Is_Approved),
    category: p.Category ?? null,
    visitId: p.Visit_ID == null ? null : String(p.Visit_ID), // the visit it was uploaded with (Admin / Staff only)
  }))
  return {
    id: String(v.Visit_ID),
    date: v.Visit_Date,
    // v1.21: District replaced City. The app keeps the name `city` for it (filters, charts, targets, map).
    city: v.District ?? NOT_SET,
    district: v.District ?? null,
    cityName: v.District ?? NOT_SET,
    schoolName: v.School_Name,
    village: v.Village ?? null,
    udise: v.UDISE ?? null,
    schoolType: v.School_Type ?? null,
    classCategory: classLabel(v.Class_Category),
    pocName: v.POC_Name ?? null, // school point of contact (never sent to clients)
    pocContact: v.POC_Contact ?? null,
    staffId: v.Username,
    staffName: v.Staff_Name,
    lat: v.Latitude == null ? null : Number(v.Latitude),
    lng: v.Longitude == null ? null : Number(v.Longitude),
    startTime: v.Start_Time ?? null, // HH:MM when the Ground Team opened the visit form
    submittedAt: toDate(v.Created_AT),
    photos: [...normal, ...ai],
    photoCount: normal.length + ai.length,
    commonPhotos: common, // not in photos / photoCount: they belong to the school
    // Main number: each child once, even when they're in several class photos (older visits: face total).
    headcount: v.Unique_Person_Count ?? v.Total_Face_Count ?? null,
    headcountManual: Boolean(v.Unique_Count_Manual), // an admin corrected the AI's number
    studentCount: v.Student_Count ?? null, // entered by the Ground Team on the visit form (v1.28); Admin can correct
    collateralCount: v.Collateral_Count ?? null, // entered by the Ground Team on the visit form (v1.28); Admin can correct
    facesSeen: v.Total_Face_Count ?? null, // faces in all AI photos added up, repeats included
    aiFailed: ai.filter((p) => p.ai.status === 'failed').length,
    aiCounting: v.AI_Count_Status === 'Pending' || v.AI_Count_Status === 'Working', // counts arrive in a few minutes
    aiError: v.AI_Error ?? null, // last counting problem (admins only)
    status: 'completed',
    review: REVIEW_FROM[v.Status] ?? 'waiting', // admin review: waiting | approved | rejected
    reviewedBy: v.Status_Updated_By ?? null,
    reviewedAt: toDate(v.Status_Updated_AT),
    // Auditor's verdict (null = not audited). Never sent to the Ground Team.
    audit:
      v.Is_Audit_Pass == null
        ? null
        : {
            status: v.Is_Audit_Pass ? 'approved' : 'rejected',
            remark: v.Auditor_Comment ?? '',
            by: v.Audit_Updated_By ?? null, // only Admin and Auditor get who audited
            at: toDate(v.Audit_Updated_AT),
          },
  }
}

// ---- dropdown lists from the server (kept on the device for offline drafts) ----
// The visit list response carries Districts (with visit counts) and Options (Districts, Class_Categories, School_Types, …).
const remember = (key, list) => {
  try {
    localStorage.setItem(key, JSON.stringify(list))
  } catch {
    // storage blocked: just not cached
  }
}
const cached = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? null
  } catch {
    return null
  }
}

async function serverList(key, read) {
  try {
    const list = read(await api.get(VISITS, { params: { limit: 1 } }))
    if (list.length) remember(key, list)
    return list
  } catch (err) {
    if (cached(key)?.length) return cached(key)
    throw err
  }
}

// The programme's districts (Options.Districts). `getCities` is the same list for the app's district filters.
export const getCities = () => getDistricts()
// Offline with nothing cached: the client's list.
export const getDistricts = () =>
  serverList('districts-cache', (d) => d.Options?.Districts ?? []).then(
    (l) => (l.length ? l : DISTRICTS),
    () => cached('districts-cache') ?? DISTRICTS,
  )

// ---- visits ----

// All visits matching the filters, newest first. Filters: { city (= district), dateFrom, dateTo, username }.
// ponytail: loads every page (100 per request); fine for a few thousand visits. Ask the server for
// search + stats endpoints if lists get slow.
export async function listVisits({ city, dateFrom, dateTo, username } = {}) {
  const params = { limit: PAGE_LIMIT, offset: 0 }
  if (city) params.district = city
  if (dateFrom) params.date_from = dateFrom
  if (dateTo) params.date_to = dateTo
  if (username) params.username = username
  const all = []
  for (;;) {
    const data = await api.get(VISITS, { params })
    all.push(...data.Data.map(toVisit))
    params.offset += PAGE_LIMIT
    if (all.length >= data.Total || data.Data.length === 0) break
  }
  return all.sort((a, b) => b.date.localeCompare(a.date) || b.submittedAt.localeCompare(a.submittedAt))
}

export async function getVisit(id) {
  const data = await api.get(VISITS, { params: { visit_id: id } })
  return toVisit(data.Data)
}

// A photo's *_meta (GPS + time when taken, IST): {"lat","lng","accuracy","taken_at"}
const meta = (p) =>
  JSON.stringify({
    lat: p?.lat ?? null,
    lng: p?.lng ?? null,
    accuracy: p?.accuracy ?? null,
    taken_at: p?.takenAt ? new Date(p.takenAt).toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }) : null,
  })

// Uploads a whole visit at once (multipart). The server only queues the AI photos; their counts arrive a few
// minutes later (aiCounting). onProgress(0..1) reports the upload.
// Returns { visit, warnings }.
export async function createVisit(
  {
    date,
    district,
    village,
    udise,
    schoolName,
    schoolType,
    classCategory,
    studentCount,
    collateralCount,
    pocName,
    pocContact,
    lat,
    lng,
    startedAt,
    photos,
    normalPhotos,
    aiPhotos,
    commonPhotos = [],
  },
  onProgress,
) {
  const form = new FormData()
  form.append('visit_date', date)
  form.append('school_name', schoolName)
  form.append('latitude', String(lat))
  form.append('longitude', String(lng))
  // Fields the Admin can hide or make optional (visit_form.php): sent only when filled.
  const optional = {
    district,
    village,
    udise,
    school_type: schoolType,
    class_category: CLASS_CATEGORIES.find((c) => c.label === classCategory)?.value ?? classCategory, // 1–3 → 1
    student_count: studentCount, // v1.28: digits as text, so 0 is sent too
    collateral_count: collateralCount,
    poc_name: pocName,
    poc_contact: pocContact,
    start_time:
      startedAt && new Date(startedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }),
  }
  Object.entries(optional).forEach(([k, v]) => v && form.append(k, v))
  // Normal photos go under their category: normal_photos[reporting][] … (same order as the draft's photos).
  // Each file is followed by its *_meta (GPS + time when taken), same order and category, e.g.
  // normal_photos[collateral][] + normal_photos_meta[collateral][] = {"lat","lng","accuracy","taken_at"}.
  const normalMeta = (photos ?? []).filter((p) => p.type === 'normal')
  normalPhotos.forEach((blob, i) => {
    // Drafts from before categories have none; they go under Activity.
    const key = categoryKey(normalMeta[i]?.category ?? 'Activity')
    form.append(`normal_photos[${key}][]`, blob, `${key}-${i + 1}.jpg`)
    form.append(`normal_photos_meta[${key}][]`, meta(normalMeta[i]))
  })
  const aiMeta = (photos ?? []).filter((p) => p.type === 'headcount')
  aiPhotos.forEach((blob, i) => {
    form.append('ai_photos[]', blob, `headcount-${i + 1}.jpg`)
    form.append('ai_photos_meta[]', meta(aiMeta[i]))
  })
  // Common school photos (v1.30) need the UDISE code: left out if it was removed after they were taken.
  const commonMeta = (photos ?? []).filter((p) => p.type === 'common')
  if (udise)
    commonPhotos.forEach((blob, i) => {
      const key = COMMON_PHOTO_KEYS[commonMeta[i]?.category]
      if (!key) return
      form.append(`common_photos[${key}][]`, blob, `${key}-${i + 1}.jpg`)
      form.append(`common_photos_meta[${key}][]`, meta(commonMeta[i]))
    })
  const data = await api.post(VISITS, form, {
    timeout: 15 * 60 * 1000, // slow mobile uploads of up to 30 photos
    onUploadProgress: (e) => e.total && onProgress?.(e.loaded / e.total),
  })
  return { visit: toVisit(data.Data), warnings: data.Warnings ?? [] }
}

// Admin adds normal or common school photos to an uploaded visit (v1.29 / v1.30: POST with visit_id).
// photos = [{ blob, lat, lng, takenAt }], all in one category. New photos start hidden from the client. Returns the server's warnings.
export async function addPhotos(visitId, category, photos) {
  const form = new FormData()
  form.append('visit_id', String(visitId))
  const field = COMMON_PHOTO_KEYS[category] ? 'common_photos' : 'normal_photos'
  const key = COMMON_PHOTO_KEYS[category] ?? categoryKey(category)
  photos.forEach((p, i) => {
    form.append(`${field}[${key}][]`, p.blob, `${key}-admin-${i + 1}.jpg`)
    form.append(`${field}_meta[${key}][]`, meta(p))
  })
  const data = await api.post(VISITS, form, { timeout: 5 * 60 * 1000 })
  notifyChange()
  return data.Warnings ?? []
}

// ---- admin review (PUT Staff/visit.php, admins only) ----

const photoNumber = (id) => Number(id.slice(1)) // 'n31' → 31

// status: 'waiting' | 'approved' | 'rejected'
export async function reviewVisit(visitId, status) {
  await api.put(VISITS, { visit_id: Number(visitId), status: REVIEW_TO[status] })
  notifyChange()
}

// ponytail: one request per visit; ask the server for a bulk update if admins approve hundreds at once.
export async function reviewVisits(visitIds, status, onProgress) {
  for (const [i, id] of visitIds.entries()) {
    await api.put(VISITS, { visit_id: Number(id), status: REVIEW_TO[status] })
    onProgress?.(i + 1)
  }
  notifyChange()
}

// Complete lists of this visit's normal photos the client may see, and the ★ Best ones (best must also be shown).
export async function setClientPhotos(visitId, showIds, bestIds) {
  await api.put(VISITS, {
    visit_id: Number(visitId),
    approved_normal_photo_ids: showIds.map(photoNumber),
    best_normal_photo_ids: bestIds.map(photoNumber),
  })
  notifyChange()
}

// Complete list of the school's common photos the client may see (v1.30). Shared: changes every visit of that school.
export async function setClientCommonPhotos(visitId, showIds) {
  await api.put(VISITS, { visit_id: Number(visitId), approved_common_image_ids: showIds.map(photoNumber) })
  notifyChange()
}

// AI count failed after the server's retries: queue it again.
export async function retryAiCount(visitId) {
  await api.put(VISITS, { visit_id: Number(visitId), retry_ai_count: true })
  notifyChange()
}

// ---- audit (Auditor role, server v1.18: PUT Staff/visit.php, Auditors only) ----
// Approve (pass) or reject (fail) an Approved visit with a comment; any Auditor can change it later (latest wins).
export async function saveAudit(visitId, status, remark) {
  await api.put(VISITS, { visit_id: Number(visitId), is_audit_pass: status === 'approved', auditor_comment: remark })
  notifyChange()
}

// ---- unique students, student count + collateral count (Admin, server v1.19 / v1.23 / v1.28) ----
// Count: which number changed, Unique_Person_Count (AI), Student_Count or Collateral_Count.
const COUNT_FROM = { Collateral_Count: 'collateral', Student_Count: 'studentCount' }
const toCountChange = (c) => ({
  id: c.Change_ID,
  count: COUNT_FROM[c.Count] ?? 'students', // 'students' = unique students (AI)
  from: c.From,
  to: c.To,
  reason: c.Reason ?? '',
  by: c.Changed_By,
  at: toDate(c.Changed_AT),
})

// History of corrections, newest first.
export async function getCountHistory(visitId) {
  const data = await api.get(COUNTS, { params: { visit_id: visitId } })
  return (data.Data?.History ?? []).map(toCountChange)
}

// Admin control panel: replace the AI's unique student count (the AI worker keeps it; "Count again" replaces it),
// and / or correct the Ground Team's Student count and Collateral Count. Pass only what changed (null = leave it).
export async function correctCount(visitId, { count, students, collateral, reason }) {
  await api.put(COUNTS, {
    visit_id: Number(visitId),
    ...(count == null ? {} : { unique_person_count: Number(count) }),
    ...(students == null ? {} : { student_count: Number(students) }),
    ...(collateral == null ? {} : { collateral_count: Number(collateral) }),
    reason: reason || undefined,
  })
  notifyChange()
}
