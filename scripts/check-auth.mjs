// Fails the build if anything in the admin or clinic dashboards can run without checking who's signed in.
//   npm run check:auth
//
// Checks, under app/admin and app/clinic:
//   - every exported server action ('use server' files) checks the session before doing anything else
//   - every page, layout and route handler checks the session
// The few things that must work while signed out (signing in, accepting an invite) are listed in PUBLIC.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const AREAS = ['app/admin', 'app/clinic'];
// A call to one of these, awaited, counts as checking the session.
const GUARD = /await\s+(requireAdmin|isAdmin|guard|me|currentClinic|inviteFor)\s*\(/;
// [file, export or "*" for the whole file]: allowed to run signed out, and why.
const PUBLIC = new Map([
  ['app/admin/actions.ts#login', 'signing in'],
  ['app/admin/actions.ts#logout', 'signing out only clears the session'],
  ['app/clinic/actions.ts#clinicLogin', 'signing in'],
  ['app/clinic/actions.ts#clinicLogout', 'signing out only clears the session'],
  ['app/clinic/actions.ts#setPassword', 'accepting an invite; checked against the invite token'],
  ['app/admin/login/page.tsx#*', 'the sign-in page'],
  ['app/admin/login/LoginForm.tsx#*', 'the sign-in form'],
  ['app/clinic/login/page.tsx#*', 'the sign-in page']
]);

const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const problems = [];
let checked = 0;

for (const area of AREAS) {
  for (const abs of walk(join(ROOT, area)).filter(f => /\.(ts|tsx)$/.test(f))) {
    const file = relative(ROOT, abs);
    const src = readFileSync(abs, 'utf8');
    if (PUBLIC.has(`${file}#*`)) continue;

    if (/^\s*['"]use server['"]/.test(src)) {
      // Each exported action: its first statements must include an awaited guard.
      for (const m of src.matchAll(/export\s+(?:async\s+function\s+(\w+)|const\s+(\w+)\s*=)/g)) {
        const name = m[1] || m[2];
        checked++;
        if (PUBLIC.has(`${file}#${name}`)) continue;
        const start = src.indexOf('{', m.index + m[0].length);
        const head = src.slice(start, start + 220);
        if (!GUARD.test(head)) problems.push(`${file}: action "${name}" doesn't check the session first`);
      }
      continue;
    }
    if (/(^|\/)(page|layout|route)\.tsx?$/.test(file)) {
      checked++;
      if (!GUARD.test(src)) problems.push(`${file}: doesn't check the session`);
    }
  }
}

if (problems.length) {
  console.error(`Auth check failed. Everything in the dashboards must check who's signed in:\n  ${problems.join('\n  ')}\n` +
    `Add "await requireAdmin()" (admin) or "await me()" / "await currentClinic()" (clinic) at the top. ` +
    `If it really must work signed out, add it to PUBLIC in scripts/check-auth.mjs with the reason.`);
  process.exit(1);
}
console.log(`Auth check passed: ${checked} dashboard actions, pages and routes all check the session.`);
