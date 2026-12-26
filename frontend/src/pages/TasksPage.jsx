import Card from '../components/Card.jsx'
import PageHeader from '../components/PageHeader.jsx'

export default function TasksPage() {
  return (
    <>
      <PageHeader title="Tasks" subtitle="Everything on your list." />

      <Card className="empty-state">
        <h2>No tasks to show</h2>
        <p className="muted">Your task list will appear here once sign-in is built.</p>
      </Card>
    </>
  )
}
