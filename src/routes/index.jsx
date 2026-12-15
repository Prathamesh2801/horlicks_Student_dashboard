import { createHashRouter, Navigate } from 'react-router'
import { RequireRole } from '../features/auth'
import AdminLayout, { ClientLayout } from '../layouts/AdminLayout'
import StaffLayout from '../layouts/StaffLayout'
import LoginPage from '../pages/LoginPage'
import NotFoundPage from '../pages/NotFoundPage'
import ClientMapPage from '../pages/client/ClientMapPage'
import ClientOverviewPage from '../pages/client/ClientOverviewPage'
import ClientVisitDetailPage from '../pages/client/ClientVisitDetailPage'
import ClientVisitsPage from '../pages/client/ClientVisitsPage'
import DashboardPage from '../pages/admin/DashboardPage'
import MapPage from '../pages/admin/MapPage'
import ReportsPage from '../pages/admin/ReportsPage'
import SchoolDetailPage from '../pages/admin/SchoolDetailPage'
import SchoolsPage from '../pages/admin/SchoolsPage'
import SettingsPage from '../pages/admin/SettingsPage'
import TargetPage from '../pages/admin/TargetPage'
import UsersPage from '../pages/admin/UsersPage'
import VisitDetailPage from '../pages/admin/VisitDetailPage'
import VisitsPage from '../pages/admin/VisitsPage'
import EditDraftPage from '../pages/staff/EditDraftPage'
import MyVisitsPage from '../pages/staff/MyVisitsPage'
import NewVisitPage from '../pages/staff/NewVisitPage'
import VisitPhotosPage from '../pages/staff/VisitPhotosPage'
import VisitSummaryPage from '../pages/staff/VisitSummaryPage'

export const router = createHashRouter([
  { path: '/', element: <Navigate to="/login" replace /> },
  { path: '/login', element: <LoginPage /> },
  {
    path: '/staff',
    element: (
      <RequireRole role="staff">
        <StaffLayout />
      </RequireRole>
    ),
    children: [
      { index: true, element: <MyVisitsPage /> },
      { path: 'visits/new', element: <NewVisitPage /> },
      { path: 'drafts/:id', element: <VisitPhotosPage /> },
      { path: 'drafts/:id/edit', element: <EditDraftPage /> },
      { path: 'visits/:id', element: <VisitSummaryPage /> },
    ],
  },
  {
    path: '/admin',
    element: (
      <RequireRole role="admin">
        <AdminLayout />
      </RequireRole>
    ),
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'visits', element: <VisitsPage /> },
      { path: 'visits/:id', element: <VisitDetailPage /> },
      { path: 'schools', element: <SchoolsPage /> },
      { path: 'schools/:udise', element: <SchoolDetailPage /> },
      { path: 'map', element: <MapPage /> },
      { path: 'users', element: <UsersPage /> },
      { path: 'target', element: <TargetPage /> },
      { path: 'reports', element: <ReportsPage /> },
      { path: 'settings', element: <SettingsPage /> },
    ],
  },
  {
    // Client view (read only); Auditors use it to audit visits; admins can open it as a preview.
    path: '/client',
    element: (
      <RequireRole role={['client', 'auditor', 'admin']}>
        <ClientLayout />
      </RequireRole>
    ),
    children: [
      { index: true, element: <ClientOverviewPage /> },
      { path: 'visits', element: <ClientVisitsPage /> },
      { path: 'visits/:id', element: <ClientVisitDetailPage /> },
      { path: 'schools', element: <SchoolsPage client /> },
      { path: 'schools/:udise', element: <SchoolDetailPage client /> },
      { path: 'map', element: <ClientMapPage /> },
      { path: 'reports', element: <ReportsPage client /> },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
])
