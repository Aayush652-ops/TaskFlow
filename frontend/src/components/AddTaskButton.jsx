import Icon from './Icon.jsx'

export default function AddTaskButton({ onClick }) {
  return (
    <button type="button" className="button button-primary" onClick={onClick}>
      <Icon name="plus" />
      Add task
    </button>
  )
}
