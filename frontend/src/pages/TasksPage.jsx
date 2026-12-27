import { useState } from 'react'
import AddTaskButton from '../components/AddTaskButton.jsx'
import PageHeader from '../components/PageHeader.jsx'
import TaskBoard from '../components/TaskBoard.jsx'
import { useAddTask } from '../hooks/useAddTask.jsx'

export default function TasksPage() {
  const [refreshKey, setRefreshKey] = useState(0)
  const { openForm, modal } = useAddTask(() => setRefreshKey((key) => key + 1))

  return (
    <>
      <PageHeader
        title="My Tasks"
        subtitle="Everything on your list, newest first."
        action={<AddTaskButton onClick={openForm} />}
      />

      <TaskBoard title="All tasks" refreshKey={refreshKey} onAdd={openForm} />

      {modal}
    </>
  )
}
