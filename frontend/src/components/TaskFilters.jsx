import { PRIORITIES, STATUSES } from '../utils/tasks.js'
import Icon from './Icon.jsx'

export default function TaskFilters({ filters, onChange, showStatus }) {
  const update = (name) => (event) => onChange({ ...filters, [name]: event.target.value })

  return (
    <div className="filters" role="search">
      <label className="search">
        <Icon name="search" />
        <input
          type="search"
          placeholder="Search tasks by title"
          aria-label="Search tasks by title"
          value={filters.search}
          onChange={update('search')}
        />
      </label>

      {showStatus && (
        <select aria-label="Filter by status" value={filters.status} onChange={update('status')}>
          <option value="">All statuses</option>
          {STATUSES.map((status) => (
            <option key={status}>{status}</option>
          ))}
        </select>
      )}

      <select aria-label="Filter by priority" value={filters.priority} onChange={update('priority')}>
        <option value="">All priorities</option>
        {PRIORITIES.map((priority) => (
          <option key={priority}>{priority}</option>
        ))}
      </select>
    </div>
  )
}
