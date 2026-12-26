import { Route, Routes } from 'react-router'
import Layout from './components/Layout.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'
import TasksPage from './pages/TasksPage.jsx'

export default function App() {
  return (
    <Routes>
      {/* Every page renders inside the shared sidebar layout */}
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="tasks" element={<TasksPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
