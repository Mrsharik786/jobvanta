/**
 * Public origin of this deployment, without a trailing slash. APP_URL wins. On
 * Render, RENDER_EXTERNAL_URL is the service's public URL (for example
 * https://jobvanta.onrender.com), so links and emails work there without APP_URL.
 */
export function appOrigin(fallback = 'http://localhost:3000'): string {
  const value = process.env.APP_URL?.trim() || process.env.RENDER_EXTERNAL_URL?.trim() || fallback;
  return value.replace(/\/+$/, '');
}
