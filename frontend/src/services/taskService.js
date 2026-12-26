import { request } from './api.js'

// params: search, status, priority, sortBy, order, page, limit
export const listTasks = (params, options) => request('/tasks', { ...options, params })

export const createTask = (task) => request('/tasks', { method: 'POST', body: task })

export const updateTask = (id, changes) =>
  request(`/tasks/${id}`, { method: 'PATCH', body: changes })

export const deleteTask = (id) => request(`/tasks/${id}`, { method: 'DELETE' })
