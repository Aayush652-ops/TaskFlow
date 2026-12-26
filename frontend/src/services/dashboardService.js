import { request } from './api.js'

export const getStatistics = (options) => request('/dashboard/statistics', options)
