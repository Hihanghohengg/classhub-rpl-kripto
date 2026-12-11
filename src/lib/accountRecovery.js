import { supabase } from './supabase.js';

export async function accountRecovery(body) {
  const { data, error } = await supabase.functions.invoke('account-recovery', { body });
  if (error) {
    // Supabase puts the server response on FunctionHttpError.context.
    const response = error.context;
    const detail = response instanceof Response
      ? await response.clone().json().catch(() => null)
      : null;
    throw new Error(detail?.error || 'Layanan pemulihan sementara tidak tersedia.');
  }
  return data;
}
