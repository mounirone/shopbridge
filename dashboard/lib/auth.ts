import Cookies from 'js-cookie';

const ACCESS_TOKEN_KEY = 'sb_access_token';
const REFRESH_TOKEN_KEY = 'sb_refresh_token';

/**
 * In production, prefer issuing the access token as an httpOnly cookie
 * set by a Next.js Route Handler that proxies /auth/login, so it's
 * never readable by client JS at all. This client-side cookie approach
 * is the simpler blueprint version — swap in the Route Handler pattern
 * before shipping if XSS exposure of the token is a concern for your
 * threat model.
 */
export const auth = {
  getAccessToken(): string | undefined {
    return Cookies.get(ACCESS_TOKEN_KEY);
  },
  getRefreshToken(): string | undefined {
    return Cookies.get(REFRESH_TOKEN_KEY);
  },
  setTokens(accessToken: string, refreshToken: string): void {
    Cookies.set(ACCESS_TOKEN_KEY, accessToken, { expires: 1 / 96, sameSite: 'strict' }); // ~15 min
    Cookies.set(REFRESH_TOKEN_KEY, refreshToken, { expires: 30, sameSite: 'strict' });
  },
  clear(): void {
    Cookies.remove(ACCESS_TOKEN_KEY);
    Cookies.remove(REFRESH_TOKEN_KEY);
  },
  isAuthenticated(): boolean {
    return !!this.getAccessToken();
  },
};
