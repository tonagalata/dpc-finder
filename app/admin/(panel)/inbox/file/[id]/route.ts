import { isAdmin } from '@/lib/auth';
import { attachment } from '@/lib/email';

// Downloads an attachment. Always as a download (never shown inline), so a file can't run as a page on this site.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return new Response('Not found', { status: 404 });
  const a = await attachment(Number((await params).id));
  if (!a) return new Response('Not found', { status: 404 });
  const name = a.name.replace(/[^\w.\- ]+/g, '_').slice(0, 150) || 'attachment';
  return new Response(new Uint8Array(a.content), {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(a.name)}`,
      'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; sandbox"
    }
  });
}
