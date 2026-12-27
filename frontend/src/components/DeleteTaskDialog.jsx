import { useState } from 'react'
import { deleteTask } from '../services/taskService.js'
import Modal from './Modal.jsx'

export default function DeleteTaskDialog({ task, onClose, onDeleted }) {
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const close = () => {
    if (!deleting) onClose()
  }

  async function confirm() {
    setDeleting(true)
    setError('')
    try {
      await deleteTask(task.id)
      onDeleted()
    } catch (failure) {
      // Already gone (deleted elsewhere) is the outcome that was wanted
      if (failure.status === 404) return onDeleted()
      setError(failure.message)
      setDeleting(false)
    }
  }

  return (
    <Modal title="Delete task?" onClose={close}>
      <p className="modal-text">
        “{task.title}” will be permanently deleted. This cannot be undone.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button type="button" className="button" onClick={close} disabled={deleting} data-autofocus>
          Cancel
        </button>
        <button type="button" className="button button-danger" onClick={confirm} disabled={deleting}>
          {deleting ? 'Deleting…' : 'Delete task'}
        </button>
      </div>
    </Modal>
  )
}
