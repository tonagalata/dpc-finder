// Sets up two-step sign-in for the admin dashboard.
//   node scripts/admin-2fa.mjs
// Prints a new secret. Add it to your authenticator app (1Password, Google Authenticator, Authy...), then set
// ADMIN_TOTP_SECRET to the same value in your environment variables (Netlify → Site configuration → Environment
// variables) and redeploy. From then on, signing in needs the password and the app's 6-digit code.
// Keep the secret private: anyone with it and the password can sign in.
import { randomBytes } from 'node:crypto';

const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const bytes = randomBytes(20);
let bits = '';
for (const b of bytes) bits += b.toString(2).padStart(8, '0');
const secret = bits.match(/.{5}/g).map(c => A[parseInt(c, 2)]).join('');
const label = encodeURIComponent('DPC Finder:admin');
const uri = `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent('DPC Finder')}&algorithm=SHA1&digits=6&period=30`;

console.log(`
Secret (type this into your authenticator app, or set it as ADMIN_TOTP_SECRET):

  ${secret.match(/.{4}/g).join(' ')}

In your app, choose "Enter a setup key" (or similar) and type the secret above. Some apps (1Password, for
example) also accept this setup link pasted in directly. Don't paste the secret into websites or QR generators.

  ${uri}

Then set ADMIN_TOTP_SECRET=${secret} and redeploy.
`);
