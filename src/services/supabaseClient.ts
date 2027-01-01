import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseConfigStatus {
  configured: boolean;
  url: string | null;
  error?: string;
}

function decodeJwtRole(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const json = atob(padded);
    const payload = JSON.parse(json) as { role?: unknown };
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

let cachedClient: SupabaseClient | null = null;
let cachedStatus: SupabaseConfigStatus | null = null;

export function getSupabaseConfigStatus(): SupabaseConfigStatus {
  if (cachedStatus) return cachedStatus;

  if (!rawUrl || !rawAnonKey) {
    cachedStatus = {
      configured: false,
      url: null,
    };
    return cachedStatus;
  }

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      cachedStatus = {
        configured: false,
        url: null,
        error: 'عنوان Supabase يجب أن يستخدم HTTPS.',
      };
      return cachedStatus;
    }
  } catch {
    cachedStatus = {
      configured: false,
      url: null,
      error: 'عنوان VITE_SUPABASE_URL غير صالح.',
    };
    return cachedStatus;
  }

  // Defense-in-depth: refuse to initialize with a service_role key in the browser!
  const jwtRole = decodeJwtRole(rawAnonKey);
  if (jwtRole === 'service_role' || rawAnonKey.startsWith('sb_secret_')) {
    cachedStatus = {
      configured: false,
      url: null,
      error:
        'تم رصد مفتاح سري (Service Role / Secret Key) في الواجهة الأمامية وتم حظر تشغيله لأسباب أمنية. استخدم المفتاح العام Anon Key فقط.',
    };
    return cachedStatus;
  }

  cachedStatus = {
    configured: true,
    url: rawUrl,
  };
  return cachedStatus;
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfigStatus().configured;
}

export function getSupabaseClient(): SupabaseClient | null {
  const status = getSupabaseConfigStatus();
  if (!status.configured) return null;
  if (!cachedClient) {
    cachedClient = createClient(rawUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'tradelog_supabase_auth',
      },
    });
  }
  return cachedClient;
}
