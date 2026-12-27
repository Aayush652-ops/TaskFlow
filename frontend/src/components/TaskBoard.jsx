import { useCallback, useEffect, useState } from 'react'
import { useApi } from '../hooks/useApi.js'
import { useDebounce } from '../hooks/useDebounce.js'
import { deleteTask, listTasks, updateTask } from '../services/taskService.js'
import DeleteTaskDialog from './DeleteTaskDialog.jsx'
import EmptyState from './EmptyState.jsx'
import Pagination from './Pagination.jsx'
import TaskFilters from './TaskFilters.jsx'
import TaskFormModal from './TaskFormModal.jsx'
import TaskItem from './TaskItem.jsx'

const NO_FILTERS = { search: '', status: '', priority: '' }

// A searchable, filterable task list with edit, delete and status changes.
// fixedStatus limits it to one status; refreshKey and onChanged keep the page in step.
export default function TaskBoard({
  title,
  action,
  fixedStatus,
  limit = 10,
  paginate = true,
  refreshKey = 0,
  onChanged,
  onAdd,
}) {
  const [filters, setFilters] = useState(NO_FILTERS)
  const [pageState, setPageState] = useState({ query: '', page: 1 })
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [busyIds, setBusyIds] = useState([])
  const [actionError, setActionError] = useState('')

  const search = useDebounce(filters.search.trim())
  const status = fixedStatus ?? filters.status
  const { priority } = filters

  // A new search or filter starts at page 1. Resetting here, once the debounced search
  // has caught up, avoids a request with the old text.
  const query = JSON.stringify([search, status, priority])
  if (pageState.query !== query) setPageState({ query, page: 1 })
  const page = pageState.query === query ? pageState.page : 1
  const setPage = (next) => setPageState({ query, page: next })

  // Searching and filtering happen on the server, so they cover every task, not one page
  const load = useCallback(
    (options) => listTasks({ search, status, priority, page, limit }, options),
    [search, status, priority, page, limit],
  )
  const { data, error, loading, reload } = useApi(load)

  useEffect(() => {
    if (refreshKey > 0) reload()
  }, [refreshKey, reload])

  // Removing the last task on a page leaves it empty: step back to one that exists
  const totalPages = data?.pagination.totalPages ?? 0
  if (!loading && page > 1 && data && page > Math.max(totalPages, 1)) {
    setPage(Math.max(totalPages, 1))
  }

  const refresh = () => {
    reload()
    onChanged?.()
  }

  async function saveEdit(values) {
    try {
      await updateTask(editing.id, values)
    } catch (failure) {
      // Deleted elsewhere: drop it from the list; the form still shows the message
      if (failure.status === 404) refresh()
      throw failure
    }
  }

  async function changeStatus(task, nextStatus) {
    setBusyIds((ids) => [...ids, task.id])
    setActionError('')
    try {
      await updateTask(task.id, { status: nextStatus })
    } catch (failure) {
      setActionError(`Could not update “${task.title}”: ${failure.message}`)
    }
    setBusyIds((ids) => ids.filter((id) => id !== task.id))
    // Reload even after a failure, and leave any open dialog alone
    refresh()
  }

  const filtered = Boolean(search || priority || filters.status)
  const tasks = data?.tasks ?? []

  let content
  if (error) {
    content = (
      <EmptyState title="Could not load tasks" message={error.message}>
        <button type="button" className="button" onClick={reload}>
          Try again
        </button>
      </EmptyState>
    )
  } else if (!data || (loading && tasks.length === 0)) {
    // An empty previous result says nothing about the one still on its way
    content = <EmptyState title="Loading tasks…" loading />
  } else if (tasks.length === 0) {
    content = filtered ? (
      <EmptyState title="No matching tasks" message="Try a different search or filter.">
        <button type="button" className="button" onClick={() => setFilters(NO_FILTERS)}>
          Clear filters
        </button>
      </EmptyState>
    ) : (
      <EmptyState
        title={fixedStatus === 'Completed' ? 'Nothing completed yet' : 'No tasks yet'}
        message={
          fixedStatus === 'Completed'
            ? 'Tasks you mark as completed will appear here.'
            : 'Add your first task to get started.'
        }
      >
        {onAdd && (
          <button type="button" className="button button-primary" onClick={onAdd}>
            Add task
          </button>
        )}
      </EmptyState>
    )
  } else {
    content = (
      <ul className={loading ? 'task-list task-list-loading' : 'task-list'} aria-busy={loading}>
        {tasks.map((task) => (
          <TaskItem
            key={task.id}
            task={task}
            busy={busyIds.includes(task.id)}
            onStatusChange={changeStatus}
            onEdit={setEditing}
            onDelete={setDeleting}
          />
        ))}
      </ul>
    )
  }

  return (
    <section className="card board">
      <header className="board-header">
        <h2>{title}</h2>
        {action}
      </header>

      <TaskFilters filters={filters} onChange={setFilters} showStatus={!fixedStatus} />

      {actionError && (
        <p className="form-error board-error" role="alert">
          {actionError}
        </p>
      )}

      {content}

      {paginate && !error && <Pagination page={page} totalPages={totalPages} onChange={setPage} />}

      {editing && (
        <TaskFormModal
          task={editing}
          onSave={saveEdit}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            refresh()
          }}
        />
      )}
      {deleting && (
        <DeleteTaskDialog
          task={deleting}
          onDelete={() => deleteTask(deleting.id)}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null)
            refresh()
          }}
        />
      )}
    </section>
  )
}
