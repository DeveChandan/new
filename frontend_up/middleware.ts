import createMiddleware from 'next-intl/middleware';
import { routing } from './routing';

export default createMiddleware(routing);

export const config = {
    // Match internationalized pathnames as well as root-level entry routes like /download
    matcher: [
        '/',
        '/(en|hi|bn|te|ta|mr|gu|kn|ml|pa|or|as)/:path*',
        '/((?!api|_next|_vercel|downloads|.*\\..*).*)'
    ]
};
