/* Supabase Auth client. URL and publishable key come from Vite env (VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY):
   locally from .env.local, on Vercel from the project's Environment Variables. The publishable key is meant for the browser;
   never put the secret (service role) key here. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabase: SupabaseClient | null = url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null
