const API_BASE = '/api'

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('token')

  const config: RequestInit = {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  }

  const body = (config as any).body
  if (body && typeof body === 'object' && !(body instanceof FormData)) {
    (config as any).body = JSON.stringify(body)
  }

  const headers = config.headers as Record<string, string>
  if (headers && headers['Content-Type'] === 'multipart/form-data') {
    delete headers['Content-Type']
  }

  const response = await fetch(`${API_BASE}${endpoint}`, config)

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }))
    throw new Error(error.error || `HTTP ${response.status}`)
  }

  return response.json()
}

export const api = {
  auth: {
    login: (data: { username: string; password: string }) =>
      request<{ token: string; user: any }>('/auth/login', { method: 'POST', body: data as any }),
    me: () => request<any>('/auth/me'),
    changePassword: (data: { currentPassword: string; newPassword: string }) =>
      request<any>('/auth/password', { method: 'PUT', body: data as any }),
  },
  products: {
    list: (params?: Record<string, string>) => {
      const qs = params ? '?' + new URLSearchParams(params).toString() : ''
      return request<{ products: any[]; pagination: any }>(`/products${qs}`)
    },
    get: (id: number) => request<any>(`/products/${id}`),
    getByBarcode: (barcode: string) => request<any>(`/products/barcode/${barcode}`),
    lowStock: () => request<any[]>('/products/low-stock'),
    create: (data: FormData) =>
      request<any>('/products', { method: 'POST', body: data }),
    update: (id: number, data: FormData) =>
      request<any>(`/products/${id}`, { method: 'PUT', body: data }),
    delete: (id: number) => request<any>(`/products/${id}`, { method: 'DELETE' }),
  },
  invoices: {
    list: (params?: Record<string, string>) => {
      const qs = params ? '?' + new URLSearchParams(params).toString() : ''
      return request<{ invoices: any[]; pagination: any }>(`/invoices${qs}`)
    },
    get: (id: number) => request<any>(`/invoices/${id}`),
    getByNumber: (num: string) => request<any>(`/invoices/number/${num}`),
    create: (data: any) => request<any>('/invoices', { method: 'POST', body: data as any }),
    refund: (id: number) => request<any>(`/invoices/${id}/refund`, { method: 'PUT' }),
    delete: (id: number) => request<any>(`/invoices/${id}`, { method: 'DELETE' }),
  },
  customers: {
    list: (params?: Record<string, string>) => {
      const qs = params ? '?' + new URLSearchParams(params).toString() : ''
      return request<{ customers: any[]; pagination: any }>(`/customers${qs}`)
    },
    get: (id: number) => request<any>(`/customers/${id}`),
    create: (data: any) => request<any>('/customers', { method: 'POST', body: data as any }),
    update: (id: number, data: any) => request<any>(`/customers/${id}`, { method: 'PUT', body: data as any }),
  },
  categories: {
    list: () => request<any[]>('/categories'),
    create: (data: any) => request<any>('/categories', { method: 'POST', body: data as any }),
    delete: (id: number) => request<any>(`/categories/${id}`, { method: 'DELETE' }),
  },
  dashboard: {
    stats: () => request<any>('/dashboard/stats'),
    dailySales: () => request<any[]>('/dashboard/daily-sales'),
    monthlyRevenue: () => request<any[]>('/dashboard/monthly-revenue'),
    bestSelling: () => request<any[]>('/dashboard/best-selling'),
  },
  users: {
    list: () => request<any[]>('/users'),
    create: (data: any) => request<any>('/users', { method: 'POST', body: data as any }),
    update: (id: number, data: any) => request<any>(`/users/${id}`, { method: 'PUT', body: data as any }),
    delete: (id: number) => request<any>(`/users/${id}`, { method: 'DELETE' }),
  },
  reports: {
    daily: (params?: Record<string, string>) => {
      const qs = params ? '?' + new URLSearchParams(params).toString() : ''
      return request<any>(`/reports/daily${qs}`)
    },
    monthly: (params?: Record<string, string>) => {
      const qs = params ? '?' + new URLSearchParams(params).toString() : ''
      return request<any>(`/reports/monthly${qs}`)
    },
    inventory: () => request<any>('/reports/inventory'),
    profit: (params?: Record<string, string>) => {
      const qs = params ? '?' + new URLSearchParams(params).toString() : ''
      return request<any>(`/reports/profit${qs}`)
    },
    products: (params?: Record<string, string>) => {
      const qs = params ? '?' + new URLSearchParams(params).toString() : ''
      return request<any>(`/reports/products${qs}`)
    },
  },
  holding: {
    list: () => request<any[]>('/holding'),
    create: (data: any) => request<any>('/holding', { method: 'POST', body: data as any }),
    delete: (id: number) => request<any>(`/holding/${id}`, { method: 'DELETE' }),
  },
}
