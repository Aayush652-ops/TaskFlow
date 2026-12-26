import { request } from './api.js'

export const checkHealth = (options) => request('/health', options)
