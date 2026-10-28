// MSG91 (DLT-registered templates). Without keys, staging logs instead of sending.
export type SmsResult = { sent: boolean; reason?: string };

export async function sendTemplateSms(phone91: string, templateEnvVar: string, vars: Record<string, string>): Promise<SmsResult> {
  const authKey = Deno.env.get('MSG91_AUTH_KEY');
  const templateId = Deno.env.get(templateEnvVar);
  if (!authKey || !templateId) return { sent: false, reason: 'MSG91 not configured' };
  const res = await fetch('https://control.msg91.com/api/v5/flow', {
    method: 'POST',
    headers: { authkey: authKey, 'Content-Type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ template_id: templateId, short_url: '0', recipients: [{ mobiles: phone91, ...vars }] }),
  });
  if (!res.ok) return { sent: false, reason: `MSG91 ${res.status}: ${await res.text()}` };
  return { sent: true };
}

/** OTP logging is opt-in: only when the project explicitly says APP_ENV=staging. */
export const isStaging = () => Deno.env.get('APP_ENV') === 'staging';
export const mask = (phone: string) => phone.replace(/^(\d{4})\d+(\d{2})$/, '$1••••••$2');
