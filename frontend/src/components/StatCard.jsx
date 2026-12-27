export default function StatCard({ label, value, tone, loading }) {
  return (
    <div className={`card stat stat-${tone}`}>
      <p className="stat-label">{label}</p>
      <p className="stat-value" aria-busy={loading}>
        {loading ? <span className="spinner" role="status" aria-label="Loading" /> : (value ?? '—')}
      </p>
    </div>
  )
}
