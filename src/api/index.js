import local from './local'
import {makeSupabaseApi} from './supabase'
const live=import.meta.env.VITE_SUPABASE_URL&&import.meta.env.VITE_SUPABASE_ANON_KEY
export const api=live?makeSupabaseApi():local
