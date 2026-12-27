import { useState } from 'react'
import TaskFormModal from '../components/TaskFormModal.jsx'
import { createTask } from '../services/taskService.js'

// The "add task" flow shared by pages: call openForm, and render modal somewhere
export function useAddTask(onAdded) {
  const [open, setOpen] = useState(false)

  const modal = open && (
    <TaskFormModal
      onSave={createTask}
      onClose={() => setOpen(false)}
      onSaved={() => {
        setOpen(false)
        onAdded()
      }}
    />
  )

  return { openForm: () => setOpen(true), modal }
}
