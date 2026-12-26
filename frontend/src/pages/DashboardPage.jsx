import Card from '../components/Card.jsx'
import PageHeader from '../components/PageHeader.jsx'

// Labels for the figures returned by GET /api/dashboard/statistics
const STATS = ['Total tasks', 'Completed', 'To do', 'In progress', 'High priority', 'Overdue']

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" subtitle="An overview of your work." />

      <div className="stat-grid">
        {STATS.map((label) => (
          <Card key={label} className="stat">
            <p className="muted">{label}</p>
            <p className="stat-value">—</p>
          </Card>
        ))}
      </div>

      <Card title="Not connected yet">
        <p className="muted">Your figures will appear here once sign-in is built.</p>
      </Card>
    </>
  )
}
