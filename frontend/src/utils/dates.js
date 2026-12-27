// due_date arrives as "YYYY-MM-DD". new Date() would read that as UTC midnight, which is
// the previous day west of Greenwich, so build it from its parts in local time.
function parseDay(value) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function formatDueDate(value) {
  return parseDay(value).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function isOverdue(task) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Boolean(task.due_date) && task.status !== 'Completed' && parseDay(task.due_date) < today
}

export function greeting(now = new Date()) {
  const hour = now.getHours()
  if (hour < 12) return 'Good morning'
  return hour < 18 ? 'Good afternoon' : 'Good evening'
}

export function formatToday(now = new Date()) {
  return now.toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}
