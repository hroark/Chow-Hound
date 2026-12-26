import { describe, expect, it } from 'vitest'
import { publicSupabaseKey, readConfigFrom } from '../src/lib/config.ts'

describe('frontend Supabase public key', () => {
  it('prefers the publishable key and still accepts the legacy anon key', () => {
    expect(publicSupabaseKey({
      VITE_SUPABASE_PUBLISHABLE_KEY: ' sb_publishable_example ',
      VITE_SUPABASE_ANON_KEY: 'legacy-anon',
    })).toBe('sb_publishable_example')
    expect(publicSupabaseKey({ VITE_SUPABASE_ANON_KEY: 'legacy-anon' })).toBe('legacy-anon')
  })

  it('requires a URL and a public key before the app talks to Supabase', () => {
    expect(readConfigFrom({ VITE_SUPABASE_URL: 'https://example.supabase.co' })).toBeNull()
    expect(readConfigFrom({
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example',
    })).toEqual({
      supabaseUrl: 'https://example.supabase.co',
      supabaseAnonKey: 'sb_publishable_example',
      vapidPublicKey: null,
    })
  })
})
