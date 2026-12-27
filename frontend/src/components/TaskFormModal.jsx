import { useState } from 'react'
import { createTask, updateTask } from '../services/taskService.js'
import { PRIORITIES, STATUSES } from '../utils/tasks.js'
import Modal from './Modal.jsx'

// Adds a task, or edits the one passed in
export default function TaskFormModal({ task, onClose, onSaved }) {
  const [form, setForm] = useState({
    title: task?.title ?? '',
    description: task?.description ?? '',
    priority: task?.priority ?? 'Medium',
    status: task?.status ?? 'Todo',
    due_date: task?.due_date ?? '',
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const field = (name) => ({
    name,
    value: form[name],
    onChange: (event) => setForm((current) => ({ ...current, [name]: event.target.value })),
  })
  const close = () => {
    if (!saving) onClose()
  }

  async function submit(event) {
    event.preventDefault()
    if (!form.title.trim()) {
      setError('Enter a title')
      return
    }

    // The API takes null, not "", for an empty description or date
    const values = {
      ...form,
      description: form.description.trim() || null,
      due_date: form.due_date || null,
    }

    setSaving(true)
    setError('')
    try {
      await (task ? updateTask(task.id, values) : createTask(values))
      onSaved()
    } catch (failure) {
      setError(failure.message)
      setSaving(false)
    }
  }

  return (
    <Modal title={task ? 'Edit task' : 'Add task'} onClose={close}>
      <form className="form" onSubmit={submit} noValidate>
        <label>
          Title
          <input {...field('title')} maxLength={255} data-autofocus />
        </label>
        <label>
          Description
          <textarea {...field('description')} rows={3} />
        </label>
        <div className="form-row">
          <label>
            Priority
            <select {...field('priority')}>
              {PRIORITIES.map((priority) => (
                <option key={priority}>{priority}</option>
              ))}
            </select>
          </label>
          <label>
            Status
            <select {...field('status')}>
              {STATUSES.map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </label>
          <label>
            Due date
            <input type="date" {...field('due_date')} />
          </label>
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="form-actions">
          <button type="button" className="button" onClick={close} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={saving}>
            {saving ? 'Saving…' : task ? 'Save changes' : 'Add task'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
