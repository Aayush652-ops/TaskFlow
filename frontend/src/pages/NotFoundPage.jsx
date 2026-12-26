import { Link } from 'react-router'
import Card from '../components/Card.jsx'
import PageHeader from '../components/PageHeader.jsx'

export default function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" />
      <Card>
        <p>
          That page does not exist. <Link to="/">Back to the dashboard</Link>
        </p>
      </Card>
    </>
  )
}
