import Card from '../components/Card.jsx'
import EmptyState from '../components/EmptyState.jsx'
import PageHeader from '../components/PageHeader.jsx'

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" />
      <Card>
        <EmptyState title="Coming soon" message="Account settings are not available yet." />
      </Card>
    </>
  )
}
