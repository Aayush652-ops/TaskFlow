import { useState } from 'react'
import AddTaskButton from '../components/AddTaskButton.jsx'
import PageHeader from '../components/PageHeader.jsx'
import TaskBoard from '../components/TaskBoard.jsx'
import TaskFormModal from '../components/TaskFormModal.jsx'

export default function TasksPage() {
  const [adding, setAdding] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const openForm = () => setAdding(true)

  return (
    <>
      <PageHeader
        title="My Tasks"
        subtitle="Everything on your list, newest first."
        action={<AddTaskButton onClick={openForm} />}
      />

      <TaskBoard title="All tasks" refreshKey={refreshKey} onAdd={openForm} />

      {adding && (
        <TaskFormModal
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false)
            setRefreshKey((key) => key + 1)
          }}
        />
      )}
    </>
  )
}
