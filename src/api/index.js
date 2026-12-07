import local from './local'
import {makeSupabaseApi} from './supabase'
const live=import.meta.env.VITE_SUPABASE_URL&&import.meta.env.VITE_SUPABASE_ANON_KEY
// Read the address hash before the Supabase client cleans it, so we can spot reset links.
export const bootHash=typeof window!=='undefined'?window.location.hash:''
export const api=live?makeSupabaseApi():local
