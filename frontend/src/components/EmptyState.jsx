export default function EmptyState({ title, message, loading, children }) {
  return (
    <div className="empty-state" role={loading ? 'status' : undefined}>
      {loading && <span className="spinner" aria-hidden="true" />}
      <h3>{title}</h3>
      {message && <p className="muted">{message}</p>}
      {children}
    </div>
  )
}
