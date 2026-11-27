# Google login through the frontend domain

## Restore the Tinh Gọn deployment

Use the existing backend hostname while the frontend is served as a static site.
In Tinh Gọn, set the frontend build variable and redeploy the frontend:

```ini
VITE_API_URL=https://aptisesolvn-1-backend.n1.tinhgon.xyz/api
```

On the backend service, use the original Google callback and frontend origin:

```ini
GOOGLE_REDIRECT_URI=https://aptisesolvn-1-backend.n1.tinhgon.xyz/login/oauth2/code/google
AUTH_COOKIE_SECURE=true
APP_CORS=https://aptisesolvn-1.n1.tinhgon.xyz,https://www.aptislingo.site,https://aptislingo.site
FRONTEND_URL=https://aptislingo.site
```

Redeploy the backend if its variables changed. Keep the backend callback listed
in Google Cloud's Authorized redirect URIs. This restores the cross-site
deployment, where Safari may still block authentication cookies.

## Production on Nginx

Production currently redirects `www.aptislingo.site` to `aptislingo.site`.
Use `https://aptislingo.site` as the canonical frontend origin for this
deployment. If `/api/ui-settings` or `/oauth2/authorization/google` returns the
frontend HTML, configure these locations in the Nginx server for that domain,
alongside the existing SPA fallback:

```nginx
location ~ ^/(api/|oauth2/authorization/|login/oauth2/) {
    proxy_pass https://aptisesolvn-1-backend.n1.tinhgon.xyz;
    proxy_ssl_server_name on;
    proxy_set_header Host aptisesolvn-1-backend.n1.tinhgon.xyz;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

The upstream in this example is the backend origin embedded in the live frontend
bundle. Ensure the SPA fallback does
not take precedence over the proxy location.

For this deployment, use `VITE_API_URL=/api` when building the frontend and
use the following settings on the backend. Add the exact callback URI to the
OAuth web client in Google Cloud before switching the backend.

```env
FRONTEND_URL=https://aptislingo.site
GOOGLE_REDIRECT_URI=https://aptislingo.site/login/oauth2/code/google
AUTH_COOKIE_SECURE=true
SERVER_SERVLET_SESSION_COOKIE_SECURE=true
SERVER_SERVLET_SESSION_COOKIE_SAME_SITE=lax
```

Include `https://aptislingo.site` in `APP_CORS`. Validate Nginx with `nginx -t`
before reloading it. Check that `/api/ui-settings` returns JSON and
`/oauth2/authorization/google` redirects to Google with the apex callback URI.
Then verify `/api/auth/session` returns 200 after signing in on iPhone.

## Vercel deployment with a www canonical domain

The Vercel rewrites in `frontend/vercel.json` proxy API and OAuth requests to
`https://aptisesol-production.up.railway.app`. The browser must start and finish
OAuth on the same frontend host so the OAuth session and JWT cookies belong to
that host instead of a third-party Railway site.

## Deployment

1. Deploy the backend and frontend changes in this checkout.
2. In Google Cloud, open the OAuth web client and add this Authorized redirect URI
   (retain the old URI until migration is verified):
   `https://www.aptislingo.site/login/oauth2/code/google`.
3. Set these Railway backend variables and redeploy:

   ```env
   FRONTEND_URL=https://www.aptislingo.site
   GOOGLE_REDIRECT_URI=https://www.aptislingo.site/login/oauth2/code/google
   AUTH_COOKIE_SECURE=true
   SERVER_SERVLET_SESSION_COOKIE_SECURE=true
   SERVER_SERVLET_SESSION_COOKIE_SAME_SITE=lax
   ```

   Include `https://www.aptislingo.site` in `APP_CORS`, preserving other required
   origins. Spring CORS validation still applies to proxied requests carrying an
   Origin header.

4. On the Vercel frontend project, set `VITE_API_URL=/api` for Production and
   redeploy. Vite embeds this value at build time.
5. Start login from `https://www.aptislingo.site`. Keep the apex domain redirect
   to `www` so the host remains consistent.

## Verification

- Open `/api/ui-settings` to check that the proxy returns API data, not HTML.
- Google authorization's `redirect_uri` must be the exact frontend URI above.
- `/oauth2/authorization/google` must set the session cookie on the frontend host.
- The callback `/login/oauth2/code/google` must receive that same session cookie
  and set the auth cookies before redirecting to `/oauth2/callback`.
- `/api/auth/session` must return 200 on iPhone and desktop after login.

Local development can keep `VITE_API_URL=http://localhost:8080/api` and omit
`GOOGLE_REDIRECT_URI` to retain Spring's default redirect URI template.
Deployment and real-device OAuth verification must be completed separately;
local builds do not verify Vercel cookie forwarding or Google Cloud settings.
