import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from './supabase'

export type ChatMsg = { role: 'user' | 'assistant'; text: string }
export type AssistantAction = { path: string; label: string }
export type AssistantReply = { reply: string; actions: { type: 'navigate'; path: string; label: string }[] }

/** AI fallback (ai-assistant edge function). The Gemini key stays on the server; the person's own login is the credential. */
export async function askAssistant(messages: ChatMsg[], path: string): Promise<AssistantReply> {
  return invoke<AssistantReply>({ messages, path })
}

/** Owner tasks (suggestions only): which column is which product field, or a sentence -> list filter. */
export const aiMapColumns = (headers: string[], samples: string[][]) =>
  invoke<{ mapping: (string | null)[] }>({ task: 'map_columns', headers, samples }).then((r) => r.mapping)
export const aiMakeFilter = (text: string, categories: string[], brands: string[]) =>
  invoke<{ filter: unknown }>({ task: 'make_filter', text, categories, brands }).then((r) => r.filter)

/** The server refused because the person used up today's AI answers (resets 24h after their first one). */
export class LimitError extends Error {}

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('ai-assistant', { body })
  if (error) {
    let msg = 'المساعد الذكي مش متاح دلوقتي. جرّب كمان شوية.'
    let limit = false
    try {
      const body = await (error as { context?: Response }).context?.json()
      if (typeof body?.error === 'string') msg = body.error
      limit = body?.limit === true
    } catch { /* keep the generic message */ }
    throw limit ? new LimitError(msg) : new Error(msg)
  }
  return data as T
}

export type AiAccess = { assistant: boolean; ai: boolean; limit?: number; used?: number; resets_at?: string | null }

/** What the owner allows this person: see the chat, use the AI part, and today's quota. */
export function useAiAccess() {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['ai-access', session?.user.id],
    enabled: !!session,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('ai_my_access')
      if (error) throw error
      return data as AiAccess
    },
  })
}

export type AiConfig = {
  assistant_roles: string[]
  ai_roles: string[]
  daily_limit: number
  usage: { name: string; used: number; resets_at: string }[]
}
export async function getAiConfig(): Promise<AiConfig> {
  const { data, error } = await supabase.rpc('ai_config_get')
  if (error) throw error
  return data as AiConfig
}
export async function setAiConfig(c: { assistant_roles: string[]; ai_roles: string[]; daily_limit: number }) {
  const { error } = await supabase.rpc('ai_config_set', { p_assistant_roles: c.assistant_roles, p_ai_roles: c.ai_roles, p_daily_limit: c.daily_limit })
  if (error) throw error
}
