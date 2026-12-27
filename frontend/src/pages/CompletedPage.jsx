import PageHeader from '../components/PageHeader.jsx'
import TaskBoard from '../components/TaskBoard.jsx'

export default function CompletedPage() {
  return (
    <>
      <PageHeader title="Completed" subtitle="Work you have finished." />
      <TaskBoard title="Completed tasks" fixedStatus="Completed" />
    </>
  )
}
