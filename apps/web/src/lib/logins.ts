/** Login details of accounts just created or given a new password. Shown once, then gone. */
export interface Issued { name: string; email: string; role: 'student' | 'teacher' | 'school_admin'; password: string }

const csvCell = (v: string) => `"${v.replace(/"/g, '""')}"`;

export function downloadLoginsCsv(rows: Issued[], filename = 'cmind-logins.csv') {
  const lms = `${window.location.origin}${import.meta.env.BASE_URL}`;
  const csv = ['name,email,password,role,login_link', ...rows.map(r => [r.name, r.email, r.password, r.role, lms].map(csvCell).join(','))].join('\r\n');
  // BOM so Excel opens Arabic names correctly.
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

