// src/supabaseClient.jsx
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const supabaseConfigMissing = !supabaseUrl || !supabaseKey;

if (supabaseConfigMissing) {
  console.error(
    '⚠️ Supabase credentials are missing. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to web/.env'
  );
}

// Cancel stalled requests instead of leaving the UI on an endless spinner.
const fetchWithTimeout = (input, init = {}) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 20000);

  if (init.signal) {
    if (init.signal.aborted) controller.abort();
    else init.signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  return fetch(input, { ...init, signal: controller.signal })
    .finally(() => clearTimeout(timeoutId));
};

// Use safe placeholders when the config is missing so the app still renders
// a helpful error screen instead of crashing with a blank page.
export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseKey || 'public-anon-key',
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
      storage: localStorage,
    },
    global: {
      fetch: fetchWithTimeout,
    },
  }
);

export const checkSupabaseConnection = async () => {
  if (supabaseConfigMissing) {
    return {
      success: false,
      message: 'لم يتم ضبط مفاتيح Supabase. أضف VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY إلى ملف .env ثم أعد النشر.',
    };
  }

  try {
    const { error } = await supabase.from('products').select('id').limit(1);
    if (error && error.code !== 'PGRST116') {
      throw error;
    }
    return { success: true, message: 'الاتصال مع Supabase يعمل بشكل جيد' };
  } catch (error) {
    const message = error?.name === 'AbortError'
      ? 'انتهت مهلة الاتصال بالسحابة. تحقق من الإنترنت ثم حاول مرة أخرى.'
      : `فشل الاتصال: ${error.message}`;
    return { success: false, message };
  }
};
