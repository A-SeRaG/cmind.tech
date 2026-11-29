// CMind HR email templates (interview invitation, acceptance & offer).
// Ported from the standalone CMind Email Builder. Output is table-based inline-styled HTML
// so it survives Gmail and Outlook. Every user value goes through esc() or safeUrl().

export const DEFAULT_LOGO = 'https://cmind.tech/assets/logo.png';

export interface OfferData {
  name: string; first: string; position: string; msg: string; start: string; type: string;
  location: string; report: string; deadline: string; docs: string;
  useUpload: boolean; uploadUrl: string; useContract: boolean; contractUrl: string;
  useOrient: boolean; orient: string;
  useLms: boolean; lmsUrl: string; lmsUser: string; lmsPass: string;
  hr: string; sign: string; logoUrl: string;
}

export interface InterviewData {
  name: string; first: string; position: string; book: string; useDeadline: boolean; deadline: string;
  format: string; duration: string; where: string; usePrep: boolean; prep: string;
  hr: string; sign: string; logo: string;
}

const first = (v: { first: string; name: string }) => v.first.trim() || v.name.trim().split(/\s+/)[0] || 'there';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'} as Record<string, string>)[c] ?? c);
const fmtDate = (v: string) => {
  if (!v) return '';
  const d = new Date(v + 'T00:00:00');
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
};
const safeUrl = (u: string) => /^https?:\/\//i.test(u || '') ? esc(u) : '';
const btn = (href: string, label: string) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:10px;"><tr><td style="background:#12666D;border:1px solid #12F0F0;border-radius:8px;"><a href="${href}" style="display:inline-block;padding:9px 18px;color:#ffffff;font-size:13.5px;font-weight:700;text-decoration:none;">${label} &nbsp;→</a></td></tr></table>`;
const TBC = '<span style="color:#8FB7BC;font-weight:600;">To be confirmed</span>';


export const offerSubject = (v: OfferData) => `Congratulations, ${first(v)}! You're accepted as ${/^[aeiou]/i.test(v.position) ? 'an' : 'a'} ${v.position || 'team member'} at CMind 🎉`;

const row = (icon: string, label: string, val: string, last?: boolean) => {
  const b = last ? '' : 'border-bottom:1px solid #164B55;';
  return `<tr><td style="padding:14px 20px;${b}color:#8FB7BC;font-size:13px;width:40%;">${icon} &nbsp;${label}</td><td style="padding:14px 20px;${b}color:#ffffff;font-size:14px;font-weight:700;">${val}</td></tr>`;
};

const step = (n: number, style: string, title: string, text: string) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:16px;"><tr>
<td width="48" valign="top"><div style="width:36px;height:36px;border-radius:10px;${style}font-weight:800;font-size:14px;line-height:36px;text-align:center;font-family:Consolas,'Courier New',monospace;">${String(n).padStart(2,'0')}</div></td>
<td style="color:#ffffff;font-size:14.5px;line-height:1.55;"><strong>${title}</strong><br><span style="color:#8FB7BC;">${text}</span></td>
</tr></table>`;

const stepStyles = [
  'background:#12F0F0;color:#05141A;',
  'background:#12666D;color:#ffffff;',
  'background:#0E2A34;border:1px solid #12F0F0;color:#12F0F0;line-height:34px;',
  'background:#0E2A34;border:1px solid #1C5560;color:#A9CDD2;line-height:34px;'
];

const lmsBlock = (v: OfferData) => {
  const url = safeUrl(v.lmsUrl);
  const r = (label: string, val: string, mono?: boolean, last?: boolean) => `<tr><td style="padding:13px 20px;${last ? '' : 'border-bottom:1px solid #164B55;'}color:#8FB7BC;font-size:13px;width:36%;">${label}</td><td style="padding:13px 20px;${last ? '' : 'border-bottom:1px solid #164B55;'}color:#ffffff;font-size:14px;font-weight:700;${mono ? "font-family:Consolas,'Courier New',monospace;letter-spacing:0.5px;" : ''}">${val}</td></tr>`;
  return `<tr><td style="padding:30px 44px 6px;">
<p style="margin:0 0 4px;color:#12F0F0;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;font-family:Consolas,'Courier New',monospace;">// LMS Access</p>
<p style="margin:0 0 6px;color:#ffffff;font-size:24px;font-weight:800;">Your <em style="color:#12F0F0;">CMind LMS</em> Login</p>
<p style="margin:0 0 16px;color:#8FB7BC;font-size:14px;line-height:1.6;">Use these details to sign in to our learning platform.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0E2A34;border:1px solid #12F0F0;border-radius:14px;">
${r('🌐 &nbsp;Platform', url ? `<a href="${url}" style="color:#12F0F0;text-decoration:none;">${url.replace(/^https?:\/\//i,'')}</a>` : TBC)}${r('✉️ &nbsp;Email / Username', esc(v.lmsUser) || TBC, true)}${r('🔑 &nbsp;Password', esc(v.lmsPass) || TBC, true, true)}
</table>
${url ? btn(url, 'Log in to the LMS') : ''}
<p style="margin:12px 0 0;color:#6F99A0;font-size:12.5px;line-height:1.5;">🔒 For your security, please change your password after your first login and don't share these details with anyone.</p>
</td></tr>`;
};

export const buildOffer = (v: OfferData) => {
  const pos = esc(v.position || 'Team Member');
  const hr = esc(v.hr || 'hr@cmind.tech');
  const logo = safeUrl(v.logoUrl) || DEFAULT_LOGO;
  const start = fmtDate(v.start), deadline = fmtDate(v.deadline), orient = fmtDate(v.orient);
  const docs = v.docs.split('\n').map(s => s.trim()).filter(Boolean);
  const docText = docs.length > 1 ? docs.slice(0,-1).map(esc).join(', ') + ' and ' + esc(docs[docs.length - 1]) : esc(docs[0] || '');

  const steps: [string, string][] = [];
  steps.push(['Confirm Your Acceptance', `Reply to this email${deadline ? ` by <strong style="color:#12F0F0;">${deadline}</strong>` : ''} to confirm you're joining us.`]);
  const up = v.useUpload ? safeUrl(v.uploadUrl) : '';
  if (docs.length) steps.push(['Send Your Documents', up ? `Please upload: ${docText}.${btn(up, 'Upload My Documents')}` : `Please send us: ${docText}.`]);
  const cu = safeUrl(v.contractUrl);
  if (v.useContract) steps.push(['Sign Your Contract', cu ? `Review your contract, sign it, and send it back to us.${btn(cu, 'View My Contract')}` : `Your contract is attached to this email as a PDF. Please review it, sign it, and send it back to us.`]);
  if (v.useOrient) steps.push(['Onboarding &amp; Training', `Join our orientation${orient ? ` on <strong style="color:#12F0F0;">${orient}</strong>` : ''} to meet the team and get everything you need to start.`]);
  const stepsHtml = steps.map((s, i) => step(i + 1, stepStyles[Math.min(i, 3)], s[0], s[1])).join('');

  const mailSubject = encodeURIComponent(`Offer Acceptance - ${v.name || first(v)} - ${v.position || 'Position'}`);
  const mailBody = encodeURIComponent(`Dear CMind HR Team,\n\nI accept the offer and confirm that I will start working from the start date${start ? ` (${start})` : ''}.\n\nBest regards,\n${v.name || ''}`);
  const mailto = `mailto:${hr}?subject=${mailSubject}&amp;body=${mailBody}`;

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="color-scheme" content="dark"><title>Welcome, New Mind! | CMind</title></head>
<body style="margin:0;padding:0;background:#05141A;font-family:'Segoe UI',Tahoma,Arial,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">Congratulations, ${esc(first(v))}! You've been accepted as ${pos} at CMind.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#05141A;background-image:linear-gradient(rgba(18,240,240,0.05) 1px,transparent 1px),linear-gradient(90deg,rgba(18,240,240,0.05) 1px,transparent 1px);background-size:32px 32px;padding:32px 12px;"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;"><tr>
<td style="padding:0 6px 12px;color:#12F0F0;font-size:11px;font-family:Consolas,'Courier New',monospace;letter-spacing:1px;">&gt; application.status = "accepted"</td>
<td align="right" style="padding:0 6px 12px;"><a href="https://cmind.tech" style="color:#7FDCE0;font-size:12px;font-weight:700;text-decoration:none;">cmind.tech</a></td></tr></table>
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#0A1F28;border:1px solid #164B55;border-radius:20px;overflow:hidden;">
<tr><td align="center" style="background:#081B23;background-image:radial-gradient(circle at 50% 22%,rgba(18,240,240,0.32) 0,rgba(18,240,240,0) 50%),linear-gradient(180deg,#0B2530 0%,#081B23 100%);padding:40px 30px;">
<img src="${logo}" width="130" alt="CMind" style="display:block;margin:0 auto;border:0;">
<p style="margin:24px 0 10px;color:#12F0F0;font-size:12px;font-weight:700;letter-spacing:4px;text-transform:uppercase;font-family:Consolas,'Courier New',monospace;">// New Mind Unlocked</p>
<h1 style="margin:0;color:#ffffff;font-size:36px;line-height:1.15;font-weight:800;">Welcome, New Mind,<br>to <em style="color:#12F0F0;">CMind</em>!</h1>
<p style="margin:16px auto 0;max-width:440px;color:#A9CDD2;font-size:15px;line-height:1.6;">Congratulations, <strong style="color:#ffffff;">${esc(first(v))}</strong>! You've been accepted for the position of</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:18px;"><tr><td style="background:#12F0F0;border-radius:30px;padding:11px 30px;color:#05141A;font-size:15px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;">✅ ${pos}</td></tr></table>
</td></tr>
<tr><td style="height:3px;line-height:3px;font-size:0;background:#12F0F0;">&nbsp;</td></tr>
<tr><td style="padding:36px 44px 8px;color:#D6ECEE;font-size:15.5px;line-height:1.75;">
<p style="margin:0 0 16px;">Dear <strong style="color:#ffffff;">${esc(v.name || first(v))}</strong>,</p>
<p style="margin:0 0 16px;">We're delighted to inform you that, after reviewing your application and interview, you have been <strong style="color:#12F0F0;">accepted for the ${pos} position at CMind</strong>. Congratulations!</p>
${v.msg ? `<p style="margin:0;">${esc(v.msg)}</p>` : ''}
</td></tr>
<tr><td style="padding:34px 44px 6px;">
<p style="margin:0 0 4px;color:#12F0F0;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;font-family:Consolas,'Courier New',monospace;">// Position Details</p>
<p style="margin:0 0 16px;color:#ffffff;font-size:24px;font-weight:800;">Your <em style="color:#12F0F0;">Role</em> at a Glance</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0E2A34;border:1px solid #1C5560;border-radius:14px;">
${row('💼','Position',pos)}${row('📅','Start Date',start || TBC)}${row('⏱️','Employment Type',esc(v.type) || TBC)}${row('📍','Location',esc(v.location) || TBC)}${row('👤','Reporting To',esc(v.report) || TBC,true)}
</table></td></tr>
<tr><td style="padding:36px 44px 6px;">
<p style="margin:0 0 4px;color:#12F0F0;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;font-family:Consolas,'Courier New',monospace;">// Next Steps</p>
<p style="margin:0 0 18px;color:#ffffff;font-size:24px;font-weight:800;">From <em style="color:#12F0F0;">Accepted</em> to Future-Ready</p>
${stepsHtml}
</td></tr>
${v.useLms ? lmsBlock(v) : ''}
<tr><td align="center" style="padding:24px 44px 8px;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" style="background:#12F0F0;border-radius:10px;">
<a href="${mailto}" style="display:inline-block;padding:14px 36px;color:#05141A;font-size:15px;font-weight:800;text-decoration:none;letter-spacing:0.5px;">Confirm My Acceptance &nbsp;→</a></td></tr></table>
<p style="margin:12px 0 0;color:#6F99A0;font-size:12.5px;">Questions? Reach us anytime at <a href="mailto:${hr}" style="color:#12F0F0;text-decoration:none;font-weight:700;">${hr}</a></p>
</td></tr>
<tr><td style="padding:34px 44px 6px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-left:3px solid #12F0F0;"><tr><td style="padding:6px 0 6px 20px;">
<p style="margin:0;color:#ffffff;font-size:21px;line-height:1.35;font-weight:800;">The Future Belongs to <em style="color:#12F0F0;">Prepared Minds</em></p>
<p style="margin:8px 0 0;color:#A9CDD2;font-size:14.5px;line-height:1.6;">and now you're one of the minds preparing them. Welcome to the team! 🚀</p>
</td></tr></table></td></tr>
<tr><td style="padding:32px 44px 36px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #164B55;"><tr><td style="padding-top:20px;color:#A9CDD2;font-size:14.5px;line-height:1.6;">
Best regards,<br><strong style="font-size:18px;color:#ffffff;">${esc(v.sign || 'The CMind Team')}</strong></td></tr></table></td></tr>
<tr><td align="center" style="background:#05141A;border-top:1px solid #164B55;padding:30px 24px;">
<p style="margin:0 0 4px;color:#12F0F0;font-size:20px;font-weight:800;letter-spacing:1.5px;">Shape the Future Mind</p>
<p style="margin:0 0 16px;color:#6F99A0;font-size:12px;letter-spacing:1px;">The Future Aligned &amp; Education Redefined Powered by CMind</p>
<p style="margin:0;font-size:13px;"><a href="https://cmind.tech" style="color:#ffffff;font-weight:700;text-decoration:none;">cmind.tech</a><span style="color:#12F0F0;">&nbsp;·&nbsp;</span><a href="mailto:${hr}" style="color:#ffffff;font-weight:700;text-decoration:none;">${hr}</a></p>
<p style="margin:8px 0 0;color:#6F99A0;font-size:12px;">Cairo, Egypt</p>
</td></tr>
</table></td></tr></table></body></html>`;
};

export const interviewSubject = (v: InterviewData) => `Great news, ${first(v)}! You've moved to the interview stage at CMind 🎯`;

const stage = (n: number, label: string, state: 'done' | 'now' | 'later') => {
  const s = state === 'done' ? ['#12666D','#ffffff','✓','#A9CDD2']
          : state === 'now'  ? ['#12F0F0','#05141A',n,'#ffffff']
          : ['#0E2A34','#6F99A0',n,'#6F99A0'];
  const border = state === 'later' ? 'border:1px solid #1C5560;' : '';
  return `<td align="center" valign="top" style="width:33%;padding:0 4px;"><div style="width:40px;height:40px;border-radius:50%;background:${s[0]};${border}color:${s[1]};font-weight:800;font-size:16px;line-height:${state === 'later' ? 38 : 40}px;text-align:center;margin:0 auto;">${s[2]}</div><div style="margin-top:8px;color:${s[3]};font-size:13px;font-weight:700;">${label}</div><div style="margin-top:2px;color:#6F99A0;font-size:11.5px;">${state === 'done' ? 'Passed' : state === 'now' ? 'You are here' : 'Coming next'}</div></td>`;
};

export const buildInterview = (v: InterviewData) => {
  const pos = esc(v.position || 'the position');
  const hr = esc(v.hr || 'hr@cmind.tech');
  const logo = safeUrl(v.logo) || DEFAULT_LOGO;
  const book = safeUrl(v.book);
  const deadline = v.useDeadline ? fmtDate(v.deadline) : '';
  const prep = v.usePrep ? v.prep.split('\n').map(s => s.trim()).filter(Boolean) : [];
  const prepHtml = prep.length ? `<tr><td style="padding:34px 44px 6px;">
<p style="margin:0 0 4px;color:#12F0F0;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;font-family:Consolas,'Courier New',monospace;">// How to Prepare</p>
<p style="margin:0 0 16px;color:#ffffff;font-size:24px;font-weight:800;">Get Your <em style="color:#12F0F0;">Mind</em> Ready</p>
${prep.map(p => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:10px;"><tr><td width="28" valign="top" style="color:#12F0F0;font-size:16px;line-height:1.5;">▹</td><td style="color:#D6ECEE;font-size:14.5px;line-height:1.55;">${esc(p)}</td></tr></table>`).join('')}
</td></tr>` : '';
  const cta = book
    ? `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" style="background:#12F0F0;border-radius:10px;"><a href="${book}" style="display:inline-block;padding:15px 38px;color:#05141A;font-size:16px;font-weight:800;text-decoration:none;letter-spacing:0.5px;">📅 &nbsp;Book My Interview Slot &nbsp;→</a></td></tr></table>`
    : `<p style="margin:0;color:#8FB7BC;font-size:14px;">${TBC} (booking link)</p>`;

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="color-scheme" content="dark"><title>Interview Invitation | CMind</title></head>
<body style="margin:0;padding:0;background:#05141A;font-family:'Segoe UI',Tahoma,Arial,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">You've passed CV screening for ${pos}. Book your interview slot with CMind.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#05141A;background-image:linear-gradient(rgba(18,240,240,0.05) 1px,transparent 1px),linear-gradient(90deg,rgba(18,240,240,0.05) 1px,transparent 1px);background-size:32px 32px;padding:32px 12px;"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;"><tr>
<td style="padding:0 6px 12px;color:#12F0F0;font-size:11px;font-family:Consolas,'Courier New',monospace;letter-spacing:1px;">&gt; application.stage = "interview"</td>
<td align="right" style="padding:0 6px 12px;"><a href="https://cmind.tech" style="color:#7FDCE0;font-size:12px;font-weight:700;text-decoration:none;">cmind.tech</a></td></tr></table>
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#0A1F28;border:1px solid #164B55;border-radius:20px;overflow:hidden;">
<tr><td align="center" style="background:#081B23;background-image:radial-gradient(circle at 50% 22%,rgba(18,240,240,0.32) 0,rgba(18,240,240,0) 50%),linear-gradient(180deg,#0B2530 0%,#081B23 100%);padding:40px 30px;">
<img src="${logo}" width="130" alt="CMind" style="display:block;margin:0 auto;border:0;">
<p style="margin:24px 0 10px;color:#12F0F0;font-size:12px;font-weight:700;letter-spacing:4px;text-transform:uppercase;font-family:Consolas,'Courier New',monospace;">// Stage 02 Unlocked</p>
<h1 style="margin:0;color:#ffffff;font-size:34px;line-height:1.15;font-weight:800;">One Step Closer<br>to <em style="color:#12F0F0;">CMind</em>!</h1>
<p style="margin:16px auto 0;max-width:440px;color:#A9CDD2;font-size:15px;line-height:1.6;">Great news, <strong style="color:#ffffff;">${esc(first(v))}</strong>! You've passed the CV screening and you're invited to</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:18px;"><tr><td style="background:#12F0F0;border-radius:30px;padding:11px 30px;color:#05141A;font-size:15px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;">🎯 The Interview Stage</td></tr></table>
</td></tr>
<tr><td style="height:3px;line-height:3px;font-size:0;background:#12F0F0;">&nbsp;</td></tr>
<tr><td style="padding:36px 44px 8px;color:#D6ECEE;font-size:15.5px;line-height:1.75;">
<p style="margin:0 0 16px;">Dear <strong style="color:#ffffff;">${esc(v.name || first(v))}</strong>,</p>
<p style="margin:0 0 16px;">Thank you for applying for the <strong style="color:#ffffff;">${pos}</strong> position at CMind. We're happy to let you know that your CV stood out, and you've <strong style="color:#12F0F0;">successfully passed the first stage</strong> of our hiring process.</p>
<p style="margin:0;">The next step is a short interview so we can get to know you better. Please pick the time that suits you best using the button below.</p>
</td></tr>
<tr><td style="padding:30px 44px 6px;">
<p style="margin:0 0 16px;color:#12F0F0;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;font-family:Consolas,'Courier New',monospace;">// Your Hiring Journey</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0E2A34;border:1px solid #1C5560;border-radius:14px;"><tr><td style="padding:20px 10px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${stage(1,'CV Screening','done')}${stage(2,'Interview','now')}${stage(3,'Final Decision','later')}</tr></table>
</td></tr></table>
</td></tr>
<tr><td style="padding:34px 44px 6px;">
<p style="margin:0 0 4px;color:#12F0F0;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;font-family:Consolas,'Courier New',monospace;">// Interview Details</p>
<p style="margin:0 0 16px;color:#ffffff;font-size:24px;font-weight:800;">Your <em style="color:#12F0F0;">Interview</em> at a Glance</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0E2A34;border:1px solid #1C5560;border-radius:14px;">
${row('💼','Position',pos)}${row('🎥','Format',esc(v.format))}${row('⏱️','Duration',esc(v.duration))}${row('📍','Platform / Address',esc(v.where) || TBC, !deadline)}${deadline ? row('⏳','Book Before',deadline,true) : ''}
</table></td></tr>
<tr><td align="center" style="padding:32px 44px 8px;">
<p style="margin:0 0 14px;color:#ffffff;font-size:18px;font-weight:800;">Pick Your Slot</p>
${cta}
<p style="margin:12px 0 0;color:#6F99A0;font-size:12.5px;line-height:1.6;">Choose any available time${deadline ? ` before <strong style="color:#12F0F0;">${deadline}</strong>` : ''}. You'll get a calendar confirmation right after booking.</p>
</td></tr>
${prepHtml}
<tr><td style="padding:34px 44px 6px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-left:3px solid #12F0F0;"><tr><td style="padding:6px 0 6px 20px;">
<p style="margin:0;color:#ffffff;font-size:21px;line-height:1.35;font-weight:800;">The Future Belongs to <em style="color:#12F0F0;">Prepared Minds</em></p>
<p style="margin:8px 0 0;color:#A9CDD2;font-size:14.5px;line-height:1.6;">so come prepared, be yourself, and let's talk. We're looking forward to meeting you! 🚀</p>
</td></tr></table></td></tr>
<tr><td style="padding:26px 44px 0;color:#8FB7BC;font-size:13.5px;">Can't find a suitable time, or have a question? Reach us at <a href="mailto:${hr}" style="color:#12F0F0;text-decoration:none;font-weight:700;">${hr}</a></td></tr>
<tr><td style="padding:26px 44px 36px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #164B55;"><tr><td style="padding-top:20px;color:#A9CDD2;font-size:14.5px;line-height:1.6;">
Best regards,<br><strong style="font-size:18px;color:#ffffff;">${esc(v.sign || 'The CMind Team')}</strong></td></tr></table></td></tr>
<tr><td align="center" style="background:#05141A;border-top:1px solid #164B55;padding:30px 24px;">
<p style="margin:0 0 4px;color:#12F0F0;font-size:20px;font-weight:800;letter-spacing:1.5px;">Shape the Future Mind</p>
<p style="margin:0 0 16px;color:#6F99A0;font-size:12px;letter-spacing:1px;">The Future Aligned &amp; Education Redefined Powered by CMind</p>
<p style="margin:0;font-size:13px;"><a href="https://cmind.tech" style="color:#ffffff;font-weight:700;text-decoration:none;">cmind.tech</a><span style="color:#12F0F0;">&nbsp;·&nbsp;</span><a href="mailto:${hr}" style="color:#ffffff;font-weight:700;text-decoration:none;">${hr}</a></p>
<p style="margin:8px 0 0;color:#6F99A0;font-size:12px;">Cairo, Egypt</p>
</td></tr>
</table></td></tr></table></body></html>`;
};

// ── Account welcome: sent after an admin creates an LMS account ──
export interface WelcomeData {
  name: string; first: string; role: 'student' | 'teacher'; lmsUrl: string; lmsUser: string; lmsPass: string;
  hr: string; sign: string; logo: string;
}

export const welcomeSubject = (v: WelcomeData) => `${first(v)}, your CMind LMS account is ready 🔑`;

export const buildWelcome = (v: WelcomeData) => {
  const hr = esc(v.hr || 'hr@cmind.tech');
  const logo = safeUrl(v.logo) || DEFAULT_LOGO;
  const isTeacher = v.role === 'teacher';
  const lms = lmsBlock({ lmsUrl: v.lmsUrl, lmsUser: v.lmsUser, lmsPass: v.lmsPass } as OfferData);
  const steps: [string, string][] = isTeacher
    ? [['Log In', 'Use the details above to sign in to the LMS.'],
       ['Change Your Password', 'Open Settings and set a password only you know.'],
       ['Set Up Your Groups', 'Check your groups, assignments and the tracks you will teach.']]
    : [['Log In', 'Use the details above to sign in to the LMS.'],
       ['Change Your Password', 'Open Settings and set a password only you know.'],
       ['Start Your First Track', 'Every video and article you open earns points, and full marks before the deadline earn bonus points.']];
  const stepsHtml = steps.map((s, i) => step(i + 1, stepStyles[Math.min(i, 3)], s[0], s[1])).join('');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="color-scheme" content="dark"><title>Your CMind LMS account | CMind</title></head>
<body style="margin:0;padding:0;background:#05141A;font-family:'Segoe UI',Tahoma,Arial,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">Your CMind LMS account is ready. Here are your login details.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#05141A;background-image:linear-gradient(rgba(18,240,240,0.05) 1px,transparent 1px),linear-gradient(90deg,rgba(18,240,240,0.05) 1px,transparent 1px);background-size:32px 32px;padding:32px 12px;"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;"><tr>
<td style="padding:0 6px 12px;color:#12F0F0;font-size:11px;font-family:Consolas,'Courier New',monospace;letter-spacing:1px;">&gt; account.status = "active"</td>
<td align="right" style="padding:0 6px 12px;"><a href="https://cmind.tech" style="color:#7FDCE0;font-size:12px;font-weight:700;text-decoration:none;">cmind.tech</a></td></tr></table>
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#0A1F28;border:1px solid #164B55;border-radius:20px;overflow:hidden;">
<tr><td align="center" style="background:#081B23;background-image:radial-gradient(circle at 50% 22%,rgba(18,240,240,0.32) 0,rgba(18,240,240,0) 50%),linear-gradient(180deg,#0B2530 0%,#081B23 100%);padding:40px 30px;">
<img src="${logo}" width="130" alt="CMind" style="display:block;margin:0 auto;border:0;">
<p style="margin:24px 0 10px;color:#12F0F0;font-size:12px;font-weight:700;letter-spacing:4px;text-transform:uppercase;font-family:Consolas,'Courier New',monospace;">// Access Granted</p>
<h1 style="margin:0;color:#ffffff;font-size:34px;line-height:1.15;font-weight:800;">Your <em style="color:#12F0F0;">CMind LMS</em><br>Account Is Ready</h1>
<p style="margin:16px auto 0;max-width:440px;color:#A9CDD2;font-size:15px;line-height:1.6;">Welcome, <strong style="color:#ffffff;">${esc(first(v))}</strong>! You can now sign in as a ${isTeacher ? 'teacher' : 'student'}.</p>
</td></tr>
<tr><td style="height:3px;line-height:3px;font-size:0;background:#12F0F0;">&nbsp;</td></tr>
<tr><td style="padding:36px 44px 0;color:#D6ECEE;font-size:15.5px;line-height:1.75;">
<p style="margin:0 0 16px;">Dear <strong style="color:#ffffff;">${esc(v.name || first(v))}</strong>,</p>
<p style="margin:0;">${isTeacher ? 'Your teacher account on the CMind learning platform is set up. You can manage your groups, assignments and grading from one place.' : 'Your student account on the CMind learning platform is set up. Your tracks, lessons, assignments, points and badges are all waiting for you.'}</p>
</td></tr>
${lms}
<tr><td style="padding:34px 44px 6px;">
<p style="margin:0 0 4px;color:#12F0F0;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;font-family:Consolas,'Courier New',monospace;">// Next Steps</p>
<p style="margin:0 0 18px;color:#ffffff;font-size:24px;font-weight:800;">Get <em style="color:#12F0F0;">Started</em></p>
${stepsHtml}
</td></tr>
<tr><td style="padding:10px 44px 0;color:#8FB7BC;font-size:13.5px;">Trouble signing in? Reach us at <a href="mailto:${hr}" style="color:#12F0F0;text-decoration:none;font-weight:700;">${hr}</a></td></tr>
<tr><td style="padding:26px 44px 36px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #164B55;"><tr><td style="padding-top:20px;color:#A9CDD2;font-size:14.5px;line-height:1.6;">
Best regards,<br><strong style="font-size:18px;color:#ffffff;">${esc(v.sign || 'The CMind Team')}</strong></td></tr></table></td></tr>
<tr><td align="center" style="background:#05141A;border-top:1px solid #164B55;padding:30px 24px;">
<p style="margin:0 0 4px;color:#12F0F0;font-size:20px;font-weight:800;letter-spacing:1.5px;">Shape the Future Mind</p>
<p style="margin:0;font-size:13px;"><a href="https://cmind.tech" style="color:#ffffff;font-weight:700;text-decoration:none;">cmind.tech</a><span style="color:#12F0F0;">&nbsp;·&nbsp;</span><a href="mailto:${hr}" style="color:#ffffff;font-weight:700;text-decoration:none;">${hr}</a></p>
<p style="margin:8px 0 0;color:#6F99A0;font-size:12px;">Cairo, Egypt</p>
</td></tr>
</table></td></tr></table></body></html>`;
};
