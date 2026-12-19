const BRAND = {
  name: 'CampusBites',
  tagline: 'Campus Food Discovery & Digital Menus',
  canvas: '#FAF7F2',
  surface: '#FFFFFF',
  surfaceSubtle: '#F2EDE4',
  border: '#E4DDD0',
  primary: '#1B4332',
  primaryTint: '#E8F0EB',
  accent: '#C86D3B',
  accentTint: '#F8ECE4',
  ink: '#1F2421',
  inkMuted: '#5A625C',
  inkSubtle: '#78807A',
};

const FONT_STACK =
  "'Plus Jakarta Sans', 'Segoe UI', Roboto, Helvetica, Arial, -apple-system, sans-serif";

export function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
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

function formatEventTimestamp(dateInput) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput || Date.now());
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString();
  }
  try {
    return `${new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    }).format(date)} IST`;
  } catch {
    return date.toUTCString();
  }
}

function buildEmailLayout({ preheader, accentColor = BRAND.primary, heading, bodyHtml, footerNote }) {
  const safePreheader = escapeHtml(preheader || heading || BRAND.name);
  const safeHeading = escapeHtml(heading);
  const safeFooterNote = escapeHtml(
    footerNote ||
      'This is an automated transactional email from CampusBites. Please do not reply directly to this message.'
  );

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="X-UA-Compatible" content="IE=edge" />
    <title>${safeHeading} — ${BRAND.name}</title>
    <style>
      @media only screen and (max-width: 600px) {
        .cb-container { width: 100% !important; padding: 16px 12px !important; }
        .cb-card-body { padding: 24px 20px !important; }
        .cb-header { padding: 20px !important; }
        .cb-otp { font-size: 28px !important; letter-spacing: 6px !important; }
        .cb-btn { display: block !important; text-align: center !important; width: 100% !important; box-sizing: border-box !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background-color:${BRAND.canvas};font-family:${FONT_STACK};color:${BRAND.ink};-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${safePreheader}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${BRAND.canvas};width:100%;">
      <tr>
        <td align="center" class="cb-container" style="padding:32px 16px;">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px;background-color:${BRAND.surface};border:1px solid ${BRAND.border};border-radius:10px;overflow:hidden;">
            <tr>
              <td class="cb-header" style="background-color:${BRAND.primary};padding:22px 32px;border-bottom:3px solid ${accentColor};">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td>
                      <div style="font-size:20px;font-weight:700;color:#FFFFFF;letter-spacing:-0.01em;">${BRAND.name}</div>
                      <div style="font-size:12px;font-weight:500;color:#D8E5DD;margin-top:2px;">${BRAND.tagline}</div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td class="cb-card-body" style="padding:32px;">
                <h1 style="margin:0 0 16px 0;font-size:22px;line-height:1.3;font-weight:700;color:${BRAND.ink};">${safeHeading}</h1>
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="background-color:${BRAND.surfaceSubtle};padding:20px 32px;border-top:1px solid ${BRAND.border};">
                <p style="margin:0 0 6px 0;font-size:12px;line-height:1.5;color:${BRAND.inkMuted};">${safeFooterNote}</p>
                <p style="margin:0;font-size:12px;line-height:1.5;color:${BRAND.inkSubtle};">&copy; ${new Date().getFullYear()} ${BRAND.name}. Discover campus canteens, compare menu prices, and rate dishes.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function buildButtonHtml(label, url, color = BRAND.primary) {
  const safeUrl = sanitizeUrl(url);
  if (!safeUrl) return '';
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;">
  <tr>
    <td align="center" style="border-radius:6px;background-color:${color};">
      <a href="${escapeHtml(safeUrl)}" class="cb-btn" style="display:inline-block;padding:12px 24px;font-family:${FONT_STACK};font-size:15px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:6px;">${escapeHtml(label)}</a>
    </td>
  </tr>
</table>`;
}

function buildFallbackLinkHtml(url) {
  const safeUrl = sanitizeUrl(url);
  if (!safeUrl) return '';
  return `<p style="margin:16px 0 0 0;font-size:12px;line-height:1.5;color:${BRAND.inkMuted};">If the button does not work, copy and paste this link into your browser:</p>
<p style="margin:6px 0 0 0;padding:10px 12px;background-color:${BRAND.surfaceSubtle};border:1px solid ${BRAND.border};border-radius:6px;font-size:12px;line-height:1.5;color:${BRAND.primary};word-break:break-all;">${escapeHtml(safeUrl)}</p>`;
}

function buildOtpBlockHtml(otpCode, expiresInMinutes) {
  const safeOtp = escapeHtml(otpCode);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;">
  <tr>
    <td align="center" style="background-color:${BRAND.primaryTint};border:1px solid ${BRAND.border};border-radius:8px;padding:20px 16px;">
      <div style="font-size:11px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${BRAND.primary};margin-bottom:8px;">Verification Code</div>
      <div class="cb-otp" style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:${BRAND.ink};font-variant-numeric:tabular-nums;">${safeOtp}</div>
      <div style="font-size:12px;color:${BRAND.inkMuted};margin-top:8px;">Expires in ${Number(expiresInMinutes) || 10} minutes</div>
    </td>
  </tr>
</table>`;
}

/**
 * 1. Email verification OTP template (with optional fallback verification link).
 */
export function renderVerificationOtpEmail({
  name,
  otpCode,
  verificationUrl,
  expiresInMinutes = 10,
}) {
  const recipientName = name || 'there';
  const safeName = escapeHtml(recipientName);
  const safeMinutes = Number(expiresInMinutes) || 10;
  const safeUrl = sanitizeUrl(verificationUrl);
  const subject = 'Your CampusBites verification code';

  const textLines = [
    `CampusBites — Verify your email`,
    '',
    `Hi ${recipientName},`,
    '',
    `Use the verification code below to confirm your CampusBites email address:`,
    '',
    `Code: ${otpCode}`,
    `Expires in: ${safeMinutes} minutes`,
    '',
  ];
  if (safeUrl) {
    textLines.push('You can also verify directly using this link:', safeUrl, '');
  }
  textLines.push(
    'For your security, never share this code with anyone.',
    'If you did not create a CampusBites account, you can safely ignore this email.'
  );

  const bodyHtml = `
    <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:${BRAND.ink};">Hi ${safeName},</p>
    <p style="margin:0 0 8px 0;font-size:15px;line-height:1.6;color:${BRAND.ink};">Enter the one-time verification code below to confirm your email address and activate your CampusBites account.</p>
    ${buildOtpBlockHtml(otpCode, safeMinutes)}
    ${safeUrl ? buildButtonHtml('Verify email address', safeUrl) : ''}
    <p style="margin:16px 0 0 0;font-size:13px;line-height:1.55;color:${BRAND.inkMuted};">For your security, never share this code with anyone. CampusBites staff will never ask for your verification code.</p>
    ${safeUrl ? buildFallbackLinkHtml(safeUrl) : ''}
  `;

  return {
    subject,
    text: textLines.join('\n'),
    html: buildEmailLayout({
      preheader: `Your CampusBites verification code expires in ${safeMinutes} minutes.`,
      heading: 'Verify your email address',
      bodyHtml,
      footerNote:
        'If you did not request this verification code, no action is needed and you can safely ignore this email.',
    }),
  };
}

/**
 * Email verification link template (compatible with existing link-based verification flow;
 * embeds the OTP block automatically if otpCode is also provided).
 */
export function renderVerificationEmail({
  name,
  verificationUrl,
  otpCode,
  expiresInMinutes = 60,
}) {
  if (otpCode) {
    return renderVerificationOtpEmail({ name, otpCode, verificationUrl, expiresInMinutes });
  }

  const recipientName = name || 'there';
  const safeName = escapeHtml(recipientName);
  const safeMinutes = Number(expiresInMinutes) || 60;
  const safeUrl = sanitizeUrl(verificationUrl);
  const subject = 'Verify your CampusBites email';

  const text = [
    'CampusBites — Verify your email',
    '',
    `Hi ${recipientName},`,
    '',
    'Please confirm your email address to activate your CampusBites account:',
    safeUrl,
    '',
    `This link expires in ${safeMinutes} minutes.`,
    'If you did not create a CampusBites account, you can safely ignore this email.',
  ].join('\n');

  const bodyHtml = `
    <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:${BRAND.ink};">Hi ${safeName},</p>
    <p style="margin:0 0 8px 0;font-size:15px;line-height:1.6;color:${BRAND.ink};">Confirm your email address to activate your CampusBites account and start discovering menus, comparing prices, and rating dishes across campus canteens.</p>
    ${buildButtonHtml('Verify email address', safeUrl)}
    <p style="margin:16px 0 0 0;font-size:13px;line-height:1.55;color:${BRAND.inkMuted};">This verification link expires in ${safeMinutes} minutes.</p>
    ${buildFallbackLinkHtml(safeUrl)}
  `;

  return {
    subject,
    text,
    html: buildEmailLayout({
      preheader: 'Confirm your email address to activate your CampusBites account.',
      heading: 'Verify your email address',
      bodyHtml,
      footerNote:
        'If you did not create a CampusBites account, no action is needed and you can safely ignore this email.',
    }),
  };
}

/**
 * 2. Password reset email template.
 */
export function renderPasswordResetEmail({ name, resetUrl, expiresInMinutes = 60 }) {
  const recipientName = name || 'there';
  const safeName = escapeHtml(recipientName);
  const safeMinutes = Number(expiresInMinutes) || 60;
  const safeUrl = sanitizeUrl(resetUrl);
  const subject = 'Reset your CampusBites password';

  const text = [
    'CampusBites — Password reset',
    '',
    `Hi ${recipientName},`,
    '',
    'We received a request to reset the password for your CampusBites account.',
    'Use the link below to choose a new password:',
    safeUrl,
    '',
    `This link expires in ${safeMinutes} minutes and can only be used once.`,
    'If you did not request a password reset, you can safely ignore this email—your account remains secure.',
  ].join('\n');

  const bodyHtml = `
    <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:${BRAND.ink};">Hi ${safeName},</p>
    <p style="margin:0 0 8px 0;font-size:15px;line-height:1.6;color:${BRAND.ink};">We received a request to reset the password for your CampusBites account. Click the button below to choose a new password.</p>
    ${buildButtonHtml('Reset password', safeUrl)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 0 0;">
      <tr>
        <td style="background-color:${BRAND.accentTint};border-left:3px solid ${BRAND.accent};padding:12px 14px;border-radius:4px;">
          <p style="margin:0;font-size:13px;line-height:1.5;color:${BRAND.ink};"><strong>Security notice:</strong> This link expires in ${safeMinutes} minutes and can be used once. Resetting your password signs out active sessions on all devices.</p>
        </td>
      </tr>
    </table>
    ${buildFallbackLinkHtml(safeUrl)}
  `;

  return {
    subject,
    text,
    html: buildEmailLayout({
      preheader: `Reset your CampusBites password. Link expires in ${safeMinutes} minutes.`,
      accentColor: BRAND.accent,
      heading: 'Reset your password',
      bodyHtml,
      footerNote:
        'If you did not request a password reset, no action is needed and your current password will stay unchanged.',
    }),
  };
}

/**
 * 3. Welcome email template.
 */
export function renderWelcomeEmail({ name, appUrl }) {
  const recipientName = name || 'there';
  const safeName = escapeHtml(recipientName);
  const safeUrl = sanitizeUrl(appUrl);
  const subject = 'Welcome to CampusBites';

  const textLines = [
    'Welcome to CampusBites',
    '',
    `Hi ${recipientName},`,
    '',
    'Your CampusBites email is verified and your account is ready.',
    '',
    'Here is what you can do on CampusBites:',
    '- Browse campus canteens and live opening hours',
    '- Explore digital menus with prices in INR',
    '- Compare similar dishes across canteens',
    '- Save your favourite dishes and discover highly rated meals',
    '',
  ];
  if (safeUrl) {
    textLines.push('Start exploring:', safeUrl, '');
  }
  textLines.push('Happy discovering,', 'The CampusBites team');

  const bodyHtml = `
    <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:${BRAND.ink};">Hi ${safeName},</p>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:${BRAND.ink};">Your email address is verified and your CampusBites account is ready to use.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${BRAND.surfaceSubtle};border:1px solid ${BRAND.border};border-radius:8px;margin:0 0 8px 0;">
      <tr>
        <td style="padding:18px 20px;">
          <div style="font-size:13px;font-weight:700;color:${BRAND.primary};text-transform:uppercase;letter-spacing:0.05em;margin-bottom:10px;">What you can do</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:14px;line-height:1.55;color:${BRAND.ink};">
            <tr><td style="padding:4px 0;">&bull;&nbsp;Check open campus canteens and weekly schedules</td></tr>
            <tr><td style="padding:4px 0;">&bull;&nbsp;Browse digital menus with up-to-date prices in INR</td></tr>
            <tr><td style="padding:4px 0;">&bull;&nbsp;Compare similar dishes across canteens by price and rating</td></tr>
            <tr><td style="padding:4px 0;">&bull;&nbsp;Filter by dietary preference, budget, and availability</td></tr>
          </table>
        </td>
      </tr>
    </table>
    ${safeUrl ? buildButtonHtml('Explore campus menus', safeUrl) : ''}
    <p style="margin:12px 0 0 0;font-size:14px;line-height:1.55;color:${BRAND.inkMuted};">See you around campus,<br />The CampusBites team</p>
  `;

  return {
    subject,
    text: textLines.join('\n'),
    html: buildEmailLayout({
      preheader: 'Your CampusBites account is verified and ready to explore.',
      heading: 'Welcome to CampusBites',
      bodyHtml,
    }),
  };
}

const SECURITY_EVENT_DEFAULTS = {
  password_changed: {
    subject: 'Your CampusBites password was changed',
    title: 'Password changed',
    message:
      'Your CampusBites password was updated from your account settings. All other active sessions have been signed out for your protection.',
  },
  password_reset: {
    subject: 'Your CampusBites password was reset',
    title: 'Password reset completed',
    message:
      'Your CampusBites password was reset using a recovery link. All active sessions have been signed out so only you can sign in.',
  },
  logout_all: {
    subject: 'All CampusBites sessions signed out',
    title: 'Signed out from all devices',
    message:
      'All active sign-in sessions for your CampusBites account were revoked. You will need to sign in again on your devices.',
  },
  phone_verified: {
    subject: 'Phone number linked to your CampusBites account',
    title: 'Phone number verified',
    message:
      'A mobile phone number was verified and linked to your CampusBites account.',
  },
  generic: {
    subject: 'CampusBites account security notification',
    title: 'Account security update',
    message: 'A security-related change was made to your CampusBites account.',
  },
};

/**
 * 4. Account security notification email template.
 */
export function renderSecurityNotificationEmail({
  name,
  eventType = 'generic',
  eventTitle,
  message,
  occurredAt,
  actionUrl,
  actionLabel = 'Secure your account',
}) {
  const defaults = SECURITY_EVENT_DEFAULTS[eventType] || SECURITY_EVENT_DEFAULTS.generic;
  const recipientName = name || 'there';
  const safeName = escapeHtml(recipientName);
  const resolvedTitle = eventTitle || defaults.title;
  const resolvedMessage = message || defaults.message;
  const formattedTime = formatEventTimestamp(occurredAt);
  const safeUrl = sanitizeUrl(actionUrl);
  const subject = eventTitle ? `CampusBites security alert: ${eventTitle}` : defaults.subject;

  const textLines = [
    `CampusBites — Security notification`,
    '',
    `Hi ${recipientName},`,
    '',
    `${resolvedTitle}`,
    resolvedMessage,
    '',
    `Time: ${formattedTime}`,
    '',
    'If this was you, no further action is needed.',
    'If you did not make this change, reset your password immediately.',
  ];
  if (safeUrl) {
    textLines.push('', `${actionLabel}: ${safeUrl}`);
  }

  const bodyHtml = `
    <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:${BRAND.ink};">Hi ${safeName},</p>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:${BRAND.ink};">${escapeHtml(resolvedMessage)}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${BRAND.accentTint};border:1px solid ${BRAND.border};border-left:3px solid ${BRAND.accent};border-radius:6px;margin:0 0 16px 0;">
      <tr>
        <td style="padding:14px 16px;font-size:13px;line-height:1.55;color:${BRAND.ink};">
          <div><strong>Event:</strong> ${escapeHtml(resolvedTitle)}</div>
          <div style="margin-top:4px;"><strong>Time:</strong> ${escapeHtml(formattedTime)}</div>
        </td>
      </tr>
    </table>
    <p style="margin:0 0 8px 0;font-size:14px;line-height:1.55;color:${BRAND.inkMuted};">If you made this change, you can safely ignore this notification. If you do not recognize this activity, reset your password right away to protect your account.</p>
    ${safeUrl ? buildButtonHtml(actionLabel, safeUrl, BRAND.accent) : ''}
    ${safeUrl ? buildFallbackLinkHtml(safeUrl) : ''}
  `;

  return {
    subject,
    text: textLines.join('\n'),
    html: buildEmailLayout({
      preheader: `${resolvedTitle} on your CampusBites account.`,
      accentColor: BRAND.accent,
      heading: resolvedTitle,
      bodyHtml,
      footerNote:
        'You received this security alert because an important change occurred on your CampusBites account.',
    }),
  };
}
