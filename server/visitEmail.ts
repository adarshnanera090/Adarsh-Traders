import { Resend } from 'resend';

export interface VisitEmailPayload {
  requestId: string;
  sellerName: string;
  phone: string;
  email?: string;
  sellerCategory: 'farmer' | 'mill_owner';
  village?: string;
  district?: string;
  address?: string;
  mapsUrl?: string;
  preferredDate?: string;
  preferredTime?: string;
  commoditiesSummary: string;
  quantity?: number;
  unit?: string;
  estimatedTotalQuintals?: number;
  productDetails?: string;
  instructions?: string;
  submittedAt: string;
  adminPanelUrl?: string;
}

export interface VisitEmailResult {
  sent: boolean;
  status: 'sent' | 'failed' | 'unconfigured' | 'already_sent';
  emailId?: string;
  message: string;
  error?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHttpUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function formatRoleLabel(role: 'farmer' | 'mill_owner'): string {
  return role === 'mill_owner' ? 'Mill Owner' : 'Farmer';
}

function formatUnitLabel(unit?: string): string {
  if (unit === 'kg') return 'Kg';
  if (unit === 'metric_ton') return 'Metric Ton (MT)';
  return 'Quintal';
}

function renderRow(label: string, valueHtml: string): string {
  return `
    <tr>
      <td style="padding:10px 14px;border-bottom:1px solid #262c28;color:#b8b09c;font-size:13px;width:36%;vertical-align:top;">${escapeHtml(label)}</td>
      <td style="padding:10px 14px;border-bottom:1px solid #262c28;color:#f5efe2;font-size:13px;vertical-align:top;">${valueHtml}</td>
    </tr>
  `;
}

export function buildVisitEmailHtml(payload: VisitEmailPayload): string {
  const safeMapsUrl = sanitizeHttpUrl(payload.mapsUrl);
  const safeAdminUrl = sanitizeHttpUrl(payload.adminPanelUrl);
  const safePhoneDigits = payload.phone.replace(/[^\d+]/g, '');

  const quantityLine =
    payload.quantity && payload.quantity > 0
      ? `${escapeHtml(String(payload.quantity))} ${escapeHtml(formatUnitLabel(payload.unit))}${
          payload.estimatedTotalQuintals !== undefined
            ? ` (~${escapeHtml(String(payload.estimatedTotalQuintals))} Qtl)`
            : ''
        }`
      : payload.estimatedTotalQuintals !== undefined
        ? `~${escapeHtml(String(payload.estimatedTotalQuintals))} Qtl`
        : '—';

  const submittedIst = (() => {
    try {
      return new Date(payload.submittedAt).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }) + ' IST';
    } catch {
      return payload.submittedAt;
    }
  })();

  const rows = [
    renderRow('Request ID', `<strong style="color:#ecc86e;font-family:monospace;">${escapeHtml(payload.requestId)}</strong>`),
    renderRow('Customer Name', escapeHtml(payload.sellerName)),
    renderRow(
      'Phone Number',
      `<a href="tel:${escapeHtml(safePhoneDigits)}" style="color:#ecc86e;text-decoration:none;font-family:monospace;">${escapeHtml(payload.phone)}</a>`
    ),
    renderRow(
      'Email Address',
      payload.email ? escapeHtml(payload.email) : '<span style="color:#8f8774;">Not provided</span>'
    ),
    renderRow('Customer Role', escapeHtml(formatRoleLabel(payload.sellerCategory))),
    renderRow('Village / Town', escapeHtml(payload.village || '—')),
    renderRow('District', escapeHtml(payload.district || '—')),
    renderRow('Full Address', escapeHtml(payload.address || '—')),
    renderRow(
      'Google Maps Location',
      safeMapsUrl
        ? `<a href="${escapeHtml(safeMapsUrl)}" target="_blank" style="color:#ecc86e;text-decoration:underline;">Open Location Pin</a>`
        : '<span style="color:#8f8774;">Not provided</span>'
    ),
    renderRow('Requested Visit Date', escapeHtml(payload.preferredDate || 'Flexible')),
    renderRow('Preferred Time', escapeHtml(payload.preferredTime || 'Flexible')),
    renderRow('Commodities', escapeHtml(payload.commoditiesSummary)),
    renderRow('Quantity & Unit', quantityLine),
    renderRow('Product Details', escapeHtml(payload.productDetails || '—')),
    renderRow('Additional Notes', escapeHtml(payload.instructions || '—')),
    renderRow('Submitted At', escapeHtml(submittedIst)),
  ].join('');

  return `
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1.0" />
    <title>New Visit Request - Adarsh Traders</title>
  </head>
  <body style="margin:0;padding:0;background:#0b0d0c;font-family:Arial,Helvetica,sans-serif;color:#f5efe2;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0b0d0c;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:#121614;border:1px solid #d4a94855;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="height:4px;background:linear-gradient(90deg,#9c7233,#ecc86e,#9c7233);"></td>
            </tr>
            <tr>
              <td style="padding:24px 24px 14px 24px;">
                <p style="margin:0 0 6px 0;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#d4a948;">Adarsh Traders · Inspection Alert</p>
                <h1 style="margin:0;font-size:22px;color:#f5efe2;font-weight:700;">New Visit Request</h1>
                <p style="margin:8px 0 0 0;font-size:13px;color:#b8b09c;">
                  Request ID: <strong style="color:#ecc86e;font-family:monospace;">${escapeHtml(payload.requestId)}</strong>
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:0 16px 20px 16px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0f1311;border:1px solid #262c28;border-radius:8px;overflow:hidden;">
                  ${rows}
                </table>
              </td>
            </tr>
            ${
              safeAdminUrl
                ? `<tr>
                    <td style="padding:0 24px 24px 24px;" align="center">
                      <a href="${escapeHtml(safeAdminUrl)}" target="_blank" style="display:inline-block;padding:12px 24px;background:#d4a948;color:#0b0d0c;font-weight:700;font-size:13px;text-decoration:none;border-radius:8px;">
                        Open Adarsh Traders Admin Panel
                      </a>
                    </td>
                  </tr>`
                : ''
            }
            <tr>
              <td style="padding:14px 24px;background:#0a0d0b;border-top:1px solid #262c28;font-size:11px;color:#8f8774;">
                Adarsh Traders · Jam Rozivada, Ta. Bhanvad, Di. Devbhumi Dwarka, Gujarat<br />
                This automated notification was sent via Resend transactional email.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
  `.trim();
}

export function buildVisitEmailText(payload: VisitEmailPayload): string {
  const lines = [
    `New Visit Request - Adarsh Traders - ${payload.requestId}`,
    `--------------------------------------------------`,
    `Request ID: ${payload.requestId}`,
    `Customer Name: ${payload.sellerName}`,
    `Phone Number: ${payload.phone}`,
    `Email Address: ${payload.email || 'Not provided'}`,
    `Customer Role: ${formatRoleLabel(payload.sellerCategory)}`,
    `Village: ${payload.village || '—'}`,
    `District: ${payload.district || '—'}`,
    `Address: ${payload.address || '—'}`,
    `Google Maps: ${sanitizeHttpUrl(payload.mapsUrl) || 'Not provided'}`,
    `Requested Visit Date: ${payload.preferredDate || 'Flexible'}`,
    `Preferred Time: ${payload.preferredTime || 'Flexible'}`,
    `Commodities: ${payload.commoditiesSummary}`,
    `Quantity & Unit: ${payload.quantity || '—'} ${formatUnitLabel(payload.unit)} (~${payload.estimatedTotalQuintals ?? 0} Qtl)`,
    `Product Details: ${payload.productDetails || '—'}`,
    `Additional Notes: ${payload.instructions || '—'}`,
    `Submitted At: ${payload.submittedAt}`,
    payload.adminPanelUrl ? `Admin Panel: ${sanitizeHttpUrl(payload.adminPanelUrl)}` : '',
  ];
  return lines.filter(Boolean).join('\n');
}

function stripQuotes(value?: string): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export async function sendVisitRequestNotificationEmail(
  payload: VisitEmailPayload
): Promise<VisitEmailResult> {
  const apiKey = stripQuotes(process.env.RESEND_API_KEY);
  const recipient =
    stripQuotes(process.env.VISIT_NOTIFICATION_EMAIL) || 'adarshtraders009@gmail.com';
  const fromAddress =
    stripQuotes(process.env.RESEND_FROM_EMAIL) || 'Adarsh Traders <onboarding@resend.dev>';

  if (!apiKey || apiKey.startsWith('MY_') || apiKey === 'your_resend_api_key') {
    console.warn(
      `[visit-email] RESEND_API_KEY not configured; skipped email for visit ${payload.requestId}.`
    );
    return {
      sent: false,
      status: 'unconfigured',
      message:
        'Visit saved, but email notification is not configured yet (set RESEND_API_KEY in .env).',
    };
  }

  try {
    const resend = new Resend(apiKey);
    const subject = `New Visit Request - Adarsh Traders - ${payload.requestId}`;
    const { data, error } = await resend.emails.send({
      from: fromAddress,
      to: [recipient],
      replyTo: payload.email ? payload.email : undefined,
      subject,
      html: buildVisitEmailHtml(payload),
      text: buildVisitEmailText(payload),
    });

    if (error) {
      const safeMsg = (error.message || 'Resend rejected the email request.').slice(0, 220);
      console.warn(`[visit-email] Resend failed for visit ${payload.requestId}: ${safeMsg}`);
      return {
        sent: false,
        status: 'failed',
        message: 'Visit saved, but email notification could not be delivered.',
        error: safeMsg,
      };
    }

    return {
      sent: true,
      status: 'sent',
      emailId: data?.id,
      message: `Notification email sent to ${recipient}.`,
    };
  } catch (err) {
    const safeMsg =
      err instanceof Error ? err.message.slice(0, 220) : 'Unexpected email delivery error.';
    console.warn(`[visit-email] Exception sending email for visit ${payload.requestId}: ${safeMsg}`);
    return {
      sent: false,
      status: 'failed',
      message: 'Visit saved, but email notification encountered an error.',
      error: safeMsg,
    };
  }
}
