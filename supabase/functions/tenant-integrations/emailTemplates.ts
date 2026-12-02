export interface SchoolEmailBranding {
  institutionName: string;
  institutionAcronym: string;
  primaryColor: string;
  logoUrl?: string | null;
  officialEmail?: string | null;
  officialPhone?: string | null;
  campusAddress?: string | null;
  portalUrl: string;
}

export type SchoolEmailTemplateType =
  | 'PASSWORD_RESET'
  | 'APPLICATION_RECEIVED'
  | 'ADMISSION_OFFER'
  | 'FEE_RECEIPT'
  | 'WELCOME_STUDENT'
  | 'WELCOME_STAFF'
  | 'CBT_EXAM_NOTICE'
  | 'GENERAL_ANNOUNCEMENT';

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderSummaryRows(rows: { label: string; value: string }[]): string {
  if (!rows.length) return '';
  const items = rows
    .filter((r) => r.value)
    .map(
      (r) => `
      <tr>
        <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;font-size:12px;color:#64748B;width:40%;font-weight:600;">${esc(r.label)}</td>
        <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#0F172A;font-weight:600;">${esc(r.value)}</td>
      </tr>`
    )
    .join('');
  return `
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:20px 0;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:4px;border-collapse:separate;overflow:hidden;">
      ${items}
    </table>`;
}

/**
 * Xiroly-Style Per-School Institutional Email Shell
 * - Strictly 4px border radius
 * - Inter / system sans-serif typography
 * - Zero emojis, calm institutional tone
 * - 100% isolated to the sending school's brand color, logo, name, and contact footer
 */
function wrapShell(
  brand: SchoolEmailBranding,
  opts: {
    badge: string;
    heading: string;
    greeting: string;
    intro: string;
    rows?: { label: string; value: string }[];
    ctaLabel?: string;
    ctaUrl?: string;
    footnote?: string;
  }
): string {
  const accent = /^#[0-9a-f]{3,8}$/i.test(brand.primaryColor || '') ? brand.primaryColor : '#0F7640';
  const logoHtml = brand.logoUrl
    ? `<img src="${esc(brand.logoUrl)}" alt="${esc(brand.institutionName)}" width="40" height="40" style="display:block;width:40px;height:40px;border-radius:4px;object-fit:contain;background:#FFFFFF;padding:3px;border:1px solid rgba(255,255,255,0.25);" />`
    : `<div style="width:40px;height:40px;border-radius:4px;background:rgba(255,255,255,0.16);color:#FFFFFF;font-size:13px;font-weight:800;line-height:40px;text-align:center;">${esc((brand.institutionAcronym || brand.institutionName).slice(0, 4).toUpperCase())}</div>`;

  const ctaHtml =
    opts.ctaLabel && opts.ctaUrl
      ? `<div style="margin:24px 0 8px 0;">
           <a href="${esc(opts.ctaUrl)}" style="display:inline-block;background:${accent};color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:700;padding:12px 22px;border-radius:4px;">${esc(opts.ctaLabel)}</a>
         </div>`
      : '';

  const contactParts = [brand.officialEmail, brand.officialPhone, brand.campusAddress].filter(Boolean);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${esc(opts.heading)} — ${esc(brand.institutionName)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#F1F5F9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:4px;overflow:hidden;">
          <!-- School Branded Header -->
          <tr>
            <td style="background-color:${accent};padding:22px 28px;">
              <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
                <tr>
                  <td style="width:48px;vertical-align:middle;">${logoHtml}</td>
                  <td style="padding-left:14px;vertical-align:middle;">
                    <div style="font-size:16px;font-weight:800;color:#FFFFFF;line-height:1.25;">${esc(brand.institutionName)}</div>
                    <div style="font-size:11px;color:rgba(255,255,255,0.82);margin-top:2px;">Official Institutional Portal</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:28px;">
              <div style="display:inline-block;padding:4px 10px;border-radius:4px;background:#F1F5F9;border:1px solid #E2E8F0;font-size:10px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#334155;margin-bottom:14px;">
                ${esc(opts.badge)}
              </div>
              <h1 style="margin:0 0 12px 0;font-size:20px;font-weight:800;color:#0F172A;line-height:1.3;">${esc(opts.heading)}</h1>
              <p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#334155;">${esc(opts.greeting)}</p>
              <p style="margin:0 0 16px 0;font-size:14px;line-height:1.65;color:#334155;">${esc(opts.intro)}</p>
              ${renderSummaryRows(opts.rows || [])}
              ${ctaHtml}
              ${
                opts.footnote
                  ? `<p style="margin:20px 0 0 0;font-size:12px;line-height:1.6;color:#64748B;">${esc(opts.footnote)}</p>`
                  : ''
              }
            </td>
          </tr>

          <!-- School Footer -->
          <tr>
            <td style="background:#F8FAFC;border-top:1px solid #E2E8F0;padding:18px 28px;font-size:11px;line-height:1.6;color:#64748B;">
              <div style="font-weight:700;color:#334155;margin-bottom:4px;">${esc(brand.institutionName)}</div>
              ${contactParts.length ? `<div>${esc(contactParts.join(' • '))}</div>` : ''}
              <div style="margin-top:6px;color:#94A3B8;">This is an automated institutional communication from ${esc(brand.institutionName)}. Please do not reply directly unless instructed.</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildSchoolEmail(
  template: SchoolEmailTemplateType,
  brand: SchoolEmailBranding,
  data: Record<string, any>
): { subject: string; html: string } {
  const recipientName = String(data.recipientName || data.fullName || 'Portal User').trim();

  switch (template) {
    case 'PASSWORD_RESET':
      return {
        subject: `Password Reset Request — ${brand.institutionName}`,
        html: wrapShell(brand, {
          badge: 'Account Security',
          heading: 'Reset Your Portal Password',
          greeting: `Hello ${recipientName},`,
          intro: `We received a request to reset the password for your ${brand.institutionName} portal account. Click the button below to choose a new password.`,
          rows: [
            { label: 'Institution', value: brand.institutionName },
            { label: 'Account Email', value: String(data.email || '') },
          ],
          ctaLabel: 'Reset Password',
          ctaUrl: String(data.resetUrl || brand.portalUrl),
          footnote: 'This secure link expires automatically. If you did not request a password reset, you can safely ignore this email and your password will remain unchanged.',
        }),
      };

    case 'APPLICATION_RECEIVED':
      return {
        subject: `Application Received (${data.applicationNumber || 'Submitted'}) — ${brand.institutionName}`,
        html: wrapShell(brand, {
          badge: 'Admissions Office',
          heading: 'Application Successfully Received',
          greeting: `Dear ${recipientName},`,
          intro: `Thank you for applying to ${brand.institutionName}. Your online admission application has been logged and is now under review by the Admissions Office.`,
          rows: [
            { label: 'Application Number', value: String(data.applicationNumber || 'Pending') },
            { label: 'Programme', value: String(data.programme || 'Selected Programme') },
            { label: 'Academic Session', value: String(data.session || '') },
            { label: 'Current Status', value: 'Submitted / Under Screening' },
          ],
          ctaLabel: 'Check Admission Status',
          ctaUrl: `${brand.portalUrl.replace(/\/$/, '')}/check-admission`,
          footnote: 'Keep your Application Number safe. You will be notified as soon as your screening schedule or admission status is updated.',
        }),
      };

    case 'ADMISSION_OFFER':
      return {
        subject: `Provisional Admission Offer — ${brand.institutionName}`,
        html: wrapShell(brand, {
          badge: 'Office of the Registrar',
          heading: 'Congratulations — Provisional Admission Offered',
          greeting: `Dear ${recipientName},`,
          intro: `We are pleased to inform you that you have been offered provisional admission into ${brand.institutionName}. Sign in to the student portal to view your admission letter and complete clearance.`,
          rows: [
            { label: 'Application Number', value: String(data.applicationNumber || '') },
            { label: 'Admitted Programme', value: String(data.programme || '') },
            { label: 'Academic Session', value: String(data.session || '') },
            { label: 'Admission Status', value: 'PROVISIONALLY ADMITTED' },
          ],
          ctaLabel: 'Accept Offer & Sign In',
          ctaUrl: `${brand.portalUrl.replace(/\/$/, '')}/login`,
          footnote: 'Please complete your acceptance and registration clearance before the published deadline.',
        }),
      };

    case 'FEE_RECEIPT':
      return {
        subject: `Official Payment Receipt (${data.receiptNumber || 'Verified'}) — ${brand.institutionName}`,
        html: wrapShell(brand, {
          badge: 'Bursary Department',
          heading: 'Official Fee Payment Receipt',
          greeting: `Dear ${recipientName},`,
          intro: `Your fee payment to ${brand.institutionName} has been verified and posted to your student financial ledger.`,
          rows: [
            { label: 'Receipt Number', value: String(data.receiptNumber || '') },
            { label: 'Fee Description', value: String(data.feeTitle || 'Institutional Fee') },
            { label: 'Amount Paid', value: String(data.amountFormatted || '') },
            { label: 'Payment Reference', value: String(data.reference || '') },
            { label: 'Session / Period', value: String(data.session || '') },
          ],
          ctaLabel: 'View Receipt in Portal',
          ctaUrl: `${brand.portalUrl.replace(/\/$/, '')}/bursary`,
          footnote: 'This receipt is electronically verified by the Bursary ledger. Retain this email for your financial records.',
        }),
      };

    case 'WELCOME_STUDENT':
      return {
        subject: `Welcome to ${brand.institutionName} Student Portal`,
        html: wrapShell(brand, {
          badge: 'Student Onboarding',
          heading: 'Your Student Portal Account Is Ready',
          greeting: `Welcome ${recipientName},`,
          intro: `Your official student account at ${brand.institutionName} has been activated. Sign in to register courses, track attendance, pay fees, and access e-learning materials.`,
          rows: [
            { label: 'Student ID / Matric No.', value: String(data.matricNumber || '') },
            { label: 'Portal Email', value: String(data.email || '') },
            { label: 'Programme', value: String(data.programme || '') },
          ],
          ctaLabel: 'Sign In to Portal',
          ctaUrl: `${brand.portalUrl.replace(/\/$/, '')}/login`,
        }),
      };

    case 'WELCOME_STAFF':
      return {
        subject: `Staff Portal Account Created — ${brand.institutionName}`,
        html: wrapShell(brand, {
          badge: 'Staff Administration',
          heading: 'Your Institutional Staff Account Is Active',
          greeting: `Hello ${recipientName},`,
          intro: `An official staff account has been created for you on the ${brand.institutionName} portal.`,
          rows: [
            { label: 'Assigned Role', value: String(data.role || 'Staff') },
            { label: 'Email', value: String(data.email || '') },
            { label: 'Department', value: String(data.department || 'Administration') },
          ],
          ctaLabel: 'Open Staff Portal',
          ctaUrl: `${brand.portalUrl.replace(/\/$/, '')}/login`,
          footnote: 'For security, please change your temporary password immediately after your first sign-in.',
        }),
      };

    case 'CBT_EXAM_NOTICE':
      return {
        subject: `${data.examTitle || 'CBT Assessment Notice'} — ${brand.institutionName}`,
        html: wrapShell(brand, {
          badge: 'Examinations & CBT',
          heading: String(data.examTitle || 'Computer-Based Assessment Scheduled'),
          greeting: `Dear ${recipientName},`,
          intro: String(
            data.message ||
              `An official CBT assessment has been scheduled for you on the ${brand.institutionName} portal.`
          ),
          rows: [
            { label: 'Assessment', value: String(data.examTitle || '') },
            { label: 'Schedule / Window', value: String(data.schedule || '') },
            { label: 'Duration / Score', value: String(data.durationOrScore || '') },
          ],
          ctaLabel: 'Open CBT Portal',
          ctaUrl: `${brand.portalUrl.replace(/\/$/, '')}/learning`,
        }),
      };

    case 'GENERAL_ANNOUNCEMENT':
    default:
      return {
        subject: `${data.title || 'Official Notice'} — ${brand.institutionName}`,
        html: wrapShell(brand, {
          badge: String(data.category || 'Official Notice'),
          heading: String(data.title || 'Institutional Circular'),
          greeting: `Dear ${recipientName},`,
          intro: String(data.body || ''),
          ctaLabel: data.ctaLabel ? String(data.ctaLabel) : 'Open School Portal',
          ctaUrl: String(data.ctaUrl || brand.portalUrl),
        }),
      };
  }
}
