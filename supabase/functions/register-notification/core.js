export function validRegistration(body) {
  return typeof body?.npm === 'string' && /^\d{10}$/.test(body.npm) &&
    typeof body?.password === 'string' && body.password.length > 0 && body.password.length <= 1024 &&
    typeof body?.token === 'string' && body.token.length >= 20 && body.token.length <= 4096;
}

export async function registerNotification(body, { authenticate, detach, save }) {
  if (!validRegistration(body)) return { status: 400, error: 'Periksa NPM, password, dan token perangkat.' };

  const userId = await authenticate(body.npm, body.password);
  if (!userId) return { status: 403, error: 'Login tidak sesuai atau akun sementara terkunci.' };

  await detach(body.token, userId);
  await save({
    user_id: userId,
    token: body.token,
    platform: 'web',
    user_agent: typeof body.userAgent === 'string' ? body.userAgent.slice(0, 500) : null,
    is_active: true,
    updated_at: new Date().toISOString()
  });
  return { status: 200, active: true };
}
