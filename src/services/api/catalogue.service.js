import { api } from './client'
import { CLASS_CATEGORIES } from '../../constants/visit'

// Server: GET /catalogue.php (v1.31). One row per school (UDISE code), all its visits added up; one visit = one session.
// Admin: all visits. Client / Auditor: approved visits only. Rejected visits count only in `review`.
const CATALOGUE = '/catalogue.php'
const PAGE_LIMIT = 100 // server max

const toSchool = (r) => ({
  udise: r.UDISE,
  catalogueId: r.Catalogue_ID,
  lastDate: r.Date,
  schoolName: r.School_Name,
  district: r.District ?? null,
  village: r.Village ?? null,
  schoolType: r.School_Type ?? null,
  staff: r.Ground_Team_Usernames ?? [], // Admin only on screen
  classCategories: (r.Class_Categories ?? []).map((n) => CLASS_CATEGORIES.find((c) => c.value === String(n))?.label ?? String(n)),
  // Sessions and students per class category (1–3, 4–6, 7–9)
  classes: CLASS_CATEGORIES.map((c) => {
    const k = c.label.replace('–', '_')
    return { label: c.label, sessions: r[`Sessions_Class_${k}`] ?? 0, students: r[`Students_Class_${k}`] ?? 0 }
  }),
  sessions: r.Total_Sessions ?? 0,
  students: r.Total_Students_Manual ?? 0, // Student count entered by the Ground Team
  headcount: r.Total_Students_AI ?? 0, // unique students per visit (AI), added up
  collateral: r.Collateral_Count ?? 0,
  review: {
    approved: r.Admin_Status_Counts?.Approved ?? 0,
    waiting: r.Admin_Status_Counts?.Pending ?? 0,
    rejected: r.Admin_Status_Counts?.Rejected ?? 0,
  },
  audit: { approved: r.Audit_Status_Counts?.Passed ?? 0, none: r.Audit_Status_Counts?.Pending ?? 0, rejected: r.Audit_Status_Counts?.Failed ?? 0 },
})

// Every school matching the filters { city (= district), dateFrom, dateTo, udise }, latest visited first.
// Returns { schools, noUdise } (noUdise = visits left out because they have no UDISE code).
export async function listCatalogue({ city, dateFrom, dateTo, udise } = {}) {
  const params = { limit: PAGE_LIMIT, offset: 0 }
  if (city) params.district = city
  if (dateFrom) params.date_from = dateFrom
  if (dateTo) params.date_to = dateTo
  if (udise) params.udise = udise
  const schools = []
  let noUdise
  for (;;) {
    const data = await api.get(CATALOGUE, { params })
    schools.push(...data.Data.map(toSchool))
    noUdise = data.Visits_Without_UDISE ?? 0
    params.offset += PAGE_LIMIT
    if (schools.length >= data.Total || data.Data.length === 0) break
  }
  return { schools, noUdise }
}

// One school's totals, or null.
export const getSchool = async (udise) => (await listCatalogue({ udise })).schools[0] ?? null
