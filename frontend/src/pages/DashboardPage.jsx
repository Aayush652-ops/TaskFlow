import { useState } from 'react'
import { Link } from 'react-router'
import AddTaskButton from '../components/AddTaskButton.jsx'
import PageHeader from '../components/PageHeader.jsx'
import StatsGrid from '../components/StatsGrid.jsx'
import TaskBoard from '../components/TaskBoard.jsx'
import TaskFormModal from '../components/TaskFormModal.jsx'
import { useAuth } from '../hooks/useAuth.js'
import { createTask } from '../services/taskService.js'
import { formatToday, greeting } from '../utils/dates.js'

export default function DashboardPage() {
  const { user } = useAuth()
  const [adding, setAdding] = useState(false)
  // Bumped after any change so the figures and the list both reload
  const [refreshKey, setRefreshKey] = useState(0)
  const [statsKey, setStatsKey] = useState(0)
  const openForm = () => setAdding(true)

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${user.name.split(' ')[0]}`}
        subtitle={formatToday()}
        action={<AddTaskButton onClick={openForm} />}
      />

      <StatsGrid refreshKey={statsKey} />

      <TaskBoard
        title="Recent tasks"
        action={<Link to="/tasks">View all</Link>}
        limit={5}
        paginate={false}
        refreshKey={refreshKey}
        onChanged={() => setStatsKey((key) => key + 1)}
        onAdd={openForm}
      />

      {adding && (
        <TaskFormModal
          onSave={createTask}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false)
            setRefreshKey((key) => key + 1)
            setStatsKey((key) => key + 1)
          }}
        />
      )}
    </>
  )
}
