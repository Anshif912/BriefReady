import type {
  ClarificationPlanResult,
  WhatIfPlanPayload,
  WhatIfSimulatePayload,
  WhatIfSimulationResult,
} from '../types/whatIf'

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

function apiUrl(path: string): string {
  return API_BASE ? `${API_BASE}${path}` : path
}

async function postJson<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(apiUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  if (!res.ok) {
    let msg = 'Simulation request failed.'
    try {
      const data = (await res.json()) as { error?: { message?: string } }
      if (data?.error?.message) msg = data.error.message
    } catch {
      // Fallback safe message
    }
    throw new Error(msg)
  }
  return (await res.json()) as T
}

export async function runWhatIfSimulation(
  payload: WhatIfSimulatePayload,
  signal?: AbortSignal,
): Promise<WhatIfSimulationResult> {
  return postJson<WhatIfSimulationResult>('/api/v1/what-if/simulate', payload, signal)
}

export async function runClarificationPlan(
  payload: WhatIfPlanPayload,
  signal?: AbortSignal,
): Promise<ClarificationPlanResult> {
  return postJson<ClarificationPlanResult>('/api/v1/what-if/plan', payload, signal)
}
