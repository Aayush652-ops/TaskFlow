import { useEffect } from 'react'
import { useApi } from '../hooks/useApi.js'
import { getStatistics } from '../services/dashboardService.js'
import StatCard from './StatCard.jsx'

// [field in the API response, label, colour]
const STATS = [
  ['totalTasks', 'Total tasks', 'total'],
  ['completedTasks', 'Completed', 'completed'],
  ['inProgressTasks', 'In progress', 'progress'],
  ['overdueTasks', 'Overdue', 'overdue'],
]

export default function StatsGrid({ refreshKey }) {
  const { data, error, loading, reload } = useApi(getStatistics)

  useEffect(() => {
    if (refreshKey > 0) reload()
  }, [refreshKey, reload])

  return (
    <>
      <div className="stat-grid">
        {STATS.map(([field, label, tone]) => (
          <StatCard
            key={field}
            label={label}
            tone={tone}
            // Only the first load shows a spinner; later refreshes keep the old figure
            loading={loading && !data}
            value={error ? null : data?.stats[field]}
          />
        ))}
      </div>
      {error && (
        <p className="form-error stats-error" role="alert">
          Could not load statistics: {error.message}{' '}
          <button type="button" className="link-button" onClick={reload}>
            Try again
          </button>
        </p>
      )}
    </>
  )
}
