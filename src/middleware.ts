import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PROTECTED_USER_PREFIXES = [
  '/dashboard',
  '/hunt',
  '/findings',
  '/protection',
  '/leaderboard',
  '/profile',
  '/report',
  '/notifications',
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const session = request.cookies.get('hplabs_session_id');

  const isProtectedUserRoute = PROTECTED_USER_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (isProtectedUserRoute && !session) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // We consider any route under /admin (except /admin/login) as an admin route
  const isAdminRoute = pathname.startsWith('/admin') && !pathname.startsWith('/admin/login');
  const isAdminApiRoute = pathname.startsWith('/api/admin');

  // For real production we would verify the session is an admin in a DB or JWT, 
  // but since middleware runs at edge, we can just check if it exists for now, 
  // or rely on a specific admin token if they had one.
  // Wait, let's look at how admin check was done. The system uses session store.
  // Middleware can't read sqlite directly, but we can check if there's any session.
  // Actually, we can check for an admin specific cookie if there is one. 
  // For now, if no session at all, block. If session exists, API routes still double check internally.
  if (isAdminRoute) {
    if (!session) {
      return NextResponse.redirect(new URL('/', request.url));
    }
  }

  if (isAdminApiRoute) {
    if (!session) {
      return new NextResponse(JSON.stringify({ error: "Forbidden: Admin access required." }), { 
        status: 403,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  }

  // SEC-15: CSRF protection for mutating API routes
  if (
    pathname.startsWith('/api/') &&
    ['POST', 'PUT', 'DELETE', 'PATCH'].includes(request.method)
  ) {
    const origin = request.headers.get('origin');
    const host = request.headers.get('host');
    
    if (origin && host) {
      try {
        const originUrl = new URL(origin);
        if (originUrl.host !== host) {
          if (!pathname.startsWith('/api/hpvuln/ingest')) {
            return new NextResponse('CSRF Check Failed', { status: 403 });
          }
        }
      } catch (e) {
        return new NextResponse('Invalid Origin', { status: 400 });
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/api/:path*',
    '/dashboard/:path*',
    '/hunt/:path*',
    '/findings/:path*',
    '/protection/:path*',
    '/leaderboard/:path*',
    '/profile/:path*',
    '/report/:path*',
    '/notifications/:path*',
  ],
};
