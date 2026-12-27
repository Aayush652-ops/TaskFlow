import { formatDueDate, isOverdue } from '../utils/dates.js'
import { STATUSES } from '../utils/tasks.js'
import Icon from './Icon.jsx'

export default function TaskItem({ task, busy, onStatusChange, onEdit, onDelete }) {
  const overdue = isOverdue(task)

  return (
    <li className={task.status === 'Completed' ? 'task task-done' : 'task'}>
      <div className="task-main">
        <h3>{task.title}</h3>
        {task.description && <p className="task-description">{task.description}</p>}
        <div className="task-meta">
          {/* The database allows an empty priority or status, so neither is assumed */}
          {task.priority && (
            <span className={`badge badge-${task.priority.toLowerCase()}`}>
              {task.priority} priority
            </span>
          )}
          <span className={overdue ? 'due due-overdue' : 'due'}>
            {task.due_date ? `Due ${formatDueDate(task.due_date)}` : 'No due date'}
            {overdue && ' · Overdue'}
          </span>
        </div>
      </div>

      <div className="task-actions">
        <select
          className={`status-select status-${(task.status ?? '').toLowerCase().replace(' ', '-')}`}
          aria-label={`Status of ${task.title}`}
          value={task.status ?? ''}
          disabled={busy}
          onChange={(event) => onStatusChange(task, event.target.value)}
        >
          {!task.status && (
            <option value="" disabled>
              No status
            </option>
          )}
          {STATUSES.map((status) => (
            <option key={status}>{status}</option>
          ))}
        </select>
        <button
          type="button"
          className="icon-button"
          aria-label={`Edit ${task.title}`}
          onClick={() => onEdit(task)}
        >
          <Icon name="edit" />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={`Delete ${task.title}`}
          onClick={() => onDelete(task)}
        >
          <Icon name="trash" />
        </button>
      </div>
    </li>
  )
}
