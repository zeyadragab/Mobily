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

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('ai-assistant', { body })
  if (error) {
    let msg = 'المساعد الذكي مش متاح دلوقتي. جرّب كمان شوية.'
    try {
      const body = await (error as { context?: Response }).context?.json()
      if (typeof body?.error === 'string') msg = body.error
    } catch { /* keep the generic message */ }
    throw new Error(msg)
  }
  return data as T
}
