const GITHUB_CLIENT_ID = 'Ov23liqUihQ0rzHxdE0F';
const COOKIE_NAME = 'appgardn_session';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = url.hostname;
    const subdomain = host.split('.')[0];

    // Root domain — serve main site or landing page
    if (subdomain === 'appgardn' || subdomain === 'www') {
      const session = await getSession(request, env);
      return new Response(landingPage(session), {
        headers: { 'Content-Type': 'text/html' },
      });
    }

    // API routes for registration + auth
    if (subdomain === 'api') {
      return handleApi(request, env);
    }

    // Extract app name from first path segment
    const pathParts = url.pathname.split('/').filter(Boolean);
    const appName = pathParts[0];

    // No app specified — show user's app list
    if (!appName) {
      return showUserApps(subdomain, env);
    }

    // Look up the upstream URL
    const key = `${subdomain}/${appName}`;
    let upstream = await env.ROUTES.get(key);

    // If no app found, check if this is an asset request from a proxied app
    if (!upstream) {
      const referer = request.headers.get('Referer');
      if (referer) {
        const refUrl = new URL(referer);
        const refParts = refUrl.pathname.split('/').filter(Boolean);
        const refApp = refParts[0];
        if (refApp) {
          const refKey = `${subdomain}/${refApp}`;
          const refUpstream = await env.ROUTES.get(refKey);
          if (refUpstream) {
            const assetUrl = refUpstream.replace(/\/$/, '') + url.pathname + (url.search || '');
            const proxyHeaders = new Headers(request.headers);
            proxyHeaders.set('Host', new URL(refUpstream).host);
            return fetch(new Request(assetUrl, {
              method: request.method,
              headers: proxyHeaders,
              redirect: 'manual',
            }));
          }
        }
      }

      return new Response(`App "${appName}" not found for user "${subdomain}"`, {
        status: 404,
      });
    }

    // Strip the app name prefix, forward the rest
    const remainingPath = '/' + pathParts.slice(1).join('/');
    const search = url.search || '';
    const upstreamUrl = upstream.replace(/\/$/, '') + remainingPath + search;

    // Proxy the request
    const proxyHeaders = new Headers(request.headers);
    proxyHeaders.set('Host', new URL(upstream).host);
    proxyHeaders.set('X-Forwarded-Host', host);
    proxyHeaders.set('X-Forwarded-Proto', 'https');
    proxyHeaders.set('Accept-Encoding', 'identity');
    proxyHeaders.delete('cf-connecting-ip');

    const proxyRequest = new Request(upstreamUrl, {
      method: request.method,
      headers: proxyHeaders,
      body: request.body,
      redirect: 'manual',
    });

    const response = await fetch(proxyRequest);

    // If HTML response, rewrite asset paths to include app prefix
    const contentType = response.headers.get('Content-Type') || '';
    if (contentType.includes('text/html')) {
      const html = await response.text();
      const prefix = `/${appName}/`;
      const re = new RegExp(`(src|href)="\/(?!${appName}\/)`, 'g');
      const rewritten = html.replace(re, `$1="${prefix}`);
      const newHeaders = new Headers(response.headers);
      newHeaders.set('X-Served-By', 'appgardn');
      newHeaders.delete('x-frame-options');
      newHeaders.delete('content-encoding');
      newHeaders.delete('content-length');
      return new Response(rewritten, {
        status: response.status,
        statusText: response.statusText,
        headers: newHeaders,
      });
    }

    const newHeaders = new Headers(response.headers);
    newHeaders.set('X-Served-By', 'appgardn');
    newHeaders.delete('x-frame-options');

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: newHeaders,
    });
  },
};

// ─── Auth helpers ───

async function getSession(request, env) {
  const cookie = parseCookies(request.headers.get('Cookie') || '');
  const token = cookie[COOKIE_NAME];
  if (!token) return null;

  const session = await env.ROUTES.get(`_session:${token}`);
  if (!session) return null;
  return JSON.parse(session);
}

function parseCookies(cookieStr) {
  const cookies = {};
  cookieStr.split(';').forEach((pair) => {
    const [key, ...val] = pair.trim().split('=');
    if (key) cookies[key] = val.join('=');
  });
  return cookies;
}

function generateToken() {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

function sessionCookie(token, maxAge = 60 * 60 * 24 * 30) {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}; Domain=.appgardn.com`;
}

// ─── API handler ───

async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;

  // ─── Auth routes (no session required) ───

  // GET /auth/login — redirect to GitHub OAuth
  if (path === '/auth/login') {
    const state = generateToken();
    await env.ROUTES.put(`_oauth_state:${state}`, '1', { expirationTtl: 300 });
    const ghUrl = `https://github.com/login/oauth/authorize?client_id=${GITHUB_CLIENT_ID}&redirect_uri=https://api.appgardn.com/auth/callback&scope=read:user,repo&state=${state}`;
    return Response.redirect(ghUrl, 302);
  }

  // GET /auth/callback — handle GitHub OAuth callback
  if (path === '/auth/callback') {
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');

    if (!code || !state) {
      return jsonResponse({ error: 'Missing code or state' }, 400);
    }

    // Verify state
    const validState = await env.ROUTES.get(`_oauth_state:${state}`);
    if (!validState) {
      return jsonResponse({ error: 'Invalid or expired state' }, 400);
    }
    await env.ROUTES.delete(`_oauth_state:${state}`);

    // Exchange code for access token
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        client_id: GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
      }),
    });
    const tokenData = await tokenRes.json();

    if (tokenData.error) {
      return jsonResponse({ error: tokenData.error_description }, 400);
    }

    // Get GitHub user info
    const userRes = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        'User-Agent': 'appgardn',
      },
    });
    const ghUser = await userRes.json();

    // Create session
    const sessionToken = generateToken();
    const session = {
      username: ghUser.login.toLowerCase(),
      github_id: ghUser.id,
      avatar: ghUser.avatar_url,
      access_token: tokenData.access_token,
    };
    // Session expires in 30 days
    await env.ROUTES.put(`_session:${sessionToken}`, JSON.stringify(session), {
      expirationTtl: 60 * 60 * 24 * 30,
    });

    // Claim the username if not already claimed
    const existingOwner = await env.ROUTES.get(`_owner:${session.username}`);
    if (!existingOwner) {
      await env.ROUTES.put(`_owner:${session.username}`, String(ghUser.id));
    }

    // Redirect to landing page with session cookie
    return new Response(null, {
      status: 302,
      headers: {
        Location: 'https://appgardn.com',
        'Set-Cookie': sessionCookie(sessionToken),
      },
    });
  }

  // GET /auth/logout
  if (path === '/auth/logout') {
    const cookie = parseCookies(request.headers.get('Cookie') || '');
    const token = cookie[COOKIE_NAME];
    if (token) {
      await env.ROUTES.delete(`_session:${token}`);
    }
    return new Response(null, {
      status: 302,
      headers: {
        Location: 'https://appgardn.com',
        'Set-Cookie': sessionCookie('', 0),
      },
    });
  }

  // GET /auth/me — return current user
  if (path === '/auth/me') {
    const session = await getSession(request, env);
    if (!session) {
      return jsonResponse({ error: 'Not logged in' }, 401);
    }
    return jsonResponse({
      username: session.username,
      avatar: session.avatar,
    });
  }

  // ─── Protected routes (session required) ───

  // POST /register — register an app
  if (request.method === 'POST' && path === '/register') {
    const session = await getSession(request, env);
    if (!session) {
      return jsonResponse({ error: 'Login required. Visit https://api.appgardn.com/auth/login' }, 401);
    }

    const { app, upstream } = await request.json();
    const username = session.username;

    if (!app || !upstream) {
      return jsonResponse({ error: 'app and upstream are required' }, 400);
    }

    if (!/^[a-z0-9-]+$/.test(app)) {
      return jsonResponse({ error: 'app name must be lowercase alphanumeric with hyphens' }, 400);
    }

    try {
      new URL(upstream);
    } catch {
      return jsonResponse({ error: 'upstream must be a valid URL' }, 400);
    }

    // Verify user owns this namespace
    const owner = await env.ROUTES.get(`_owner:${username}`);
    if (owner && owner !== String(session.github_id)) {
      return jsonResponse({ error: 'Username claimed by another account' }, 403);
    }

    const key = `${username}/${app}`;
    await env.ROUTES.put(key, upstream);

    const userApps = JSON.parse((await env.ROUTES.get(`_user:${username}`)) || '[]');
    if (!userApps.includes(app)) {
      userApps.push(app);
      await env.ROUTES.put(`_user:${username}`, JSON.stringify(userApps));
    }

    return jsonResponse({
      registered: true,
      domain: `${username}.appgardn.com/${app}`,
      upstream,
    });
  }

  // GET /apps/:username — list a user's apps (public, no auth needed)
  if (request.method === 'GET' && path.startsWith('/apps/')) {
    const parts = path.split('/').filter(Boolean);
    const username = parts[1];

    if (parts.length === 2) {
      const userApps = JSON.parse((await env.ROUTES.get(`_user:${username}`)) || '[]');
      const apps = [];
      for (const app of userApps) {
        const upstream = await env.ROUTES.get(`${username}/${app}`);
        apps.push({ app, upstream, url: `${username}.appgardn.com/${app}` });
      }
      return jsonResponse({ username, apps });
    }
  }

  // DELETE /apps/:username/:app — remove an app (auth required, must own namespace)
  if (request.method === 'DELETE' && path.startsWith('/apps/')) {
    const session = await getSession(request, env);
    if (!session) {
      return jsonResponse({ error: 'Login required' }, 401);
    }

    const parts = path.split('/').filter(Boolean);
    const username = parts[1];
    const app = parts[2];

    if (!username || !app) {
      return jsonResponse({ error: 'username and app required' }, 400);
    }

    // Verify user owns this namespace
    if (session.username !== username) {
      return jsonResponse({ error: 'You can only delete your own apps' }, 403);
    }

    await env.ROUTES.delete(`${username}/${app}`);

    const userApps = JSON.parse((await env.ROUTES.get(`_user:${username}`)) || '[]');
    const updated = userApps.filter((a) => a !== app);
    await env.ROUTES.put(`_user:${username}`, JSON.stringify(updated));

    return jsonResponse({ deleted: true, app: `${username}/${app}` });
  }

  return jsonResponse({ error: 'Not found' }, 404);
}

// ─── Pages ───

async function showUserApps(username, env) {
  const userApps = JSON.parse((await env.ROUTES.get(`_user:${username}`)) || '[]');

  if (userApps.length === 0) {
    return new Response(`No apps registered for "${username}"`, { status: 404 });
  }

  const links = userApps
    .map((app) => `<li><a href="/${app}">${app}</a></li>`)
    .join('\n');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${username} — appgardn</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 600px; margin: 80px auto; padding: 0 20px; }
    h1 { font-size: 1.5rem; }
    ul { list-style: none; padding: 0; }
    li { margin: 12px 0; }
    a { color: #2563eb; text-decoration: none; font-size: 1.1rem; }
    a:hover { text-decoration: underline; }
    .subdomain { color: #6b7280; font-size: 0.9rem; }
  </style>
</head>
<body>
  <h1>${username}'s apps</h1>
  <p class="subdomain">${username}.appgardn.com</p>
  <ul>${links}</ul>
</body>
</html>`;

  return new Response(html, { headers: { 'Content-Type': 'text/html' } });
}

function landingPage(session) {
  const authSection = session
    ? `<div class="user">
        <img src="${session.avatar}" width="32" height="32" style="border-radius:50%;vertical-align:middle" />
        <strong>${session.username}</strong>
        <a href="https://api.appgardn.com/auth/logout" class="btn btn-secondary">Logout</a>
        <br><br>
        <p>Your namespace: <a href="https://${session.username}.appgardn.com"><code>${session.username}.appgardn.com</code></a></p>
      </div>`
    : `<a href="https://api.appgardn.com/auth/login" class="btn">Sign in with GitHub</a>`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>appgardn</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 600px; margin: 80px auto; padding: 0 20px; color: #1e1e1e; }
    h1 { font-size: 2rem; }
    code { background: #f3f4f6; padding: 2px 6px; border-radius: 4px; font-size: 0.9em; }
    pre { background: #f3f4f6; padding: 16px; border-radius: 8px; overflow-x: auto; }
    .btn { display: inline-block; background: #1e1e1e; color: white; padding: 10px 20px; border-radius: 6px; text-decoration: none; font-weight: 500; margin-top: 12px; }
    .btn:hover { background: #333; }
    .btn-secondary { background: #6b7280; padding: 6px 14px; font-size: 0.85rem; margin-left: 12px; }
    .user { margin: 20px 0; }
    .user img { margin-right: 8px; }
    .example { color: #6b7280; margin-top: 40px; }
  </style>
</head>
<body>
  <h1>appgardn</h1>
  <p>Claim a subdomain. Link your apps. Done.</p>

  ${authSection}

  <h2>How it works</h2>
  <ol>
    <li>Sign in with GitHub</li>
    <li>Your GitHub username becomes your namespace</li>
    <li>Add your app's deploy URL (Vercel, Railway, anywhere)</li>
    <li>Your app is live at <code>username.appgardn.com/app-name</code></li>
  </ol>

  <h2>API</h2>
  <pre>
# Register an app (requires login cookie or session)
curl -X POST https://api.appgardn.com/register \\
  -H "Content-Type: application/json" \\
  -b "appgardn_session=YOUR_TOKEN" \\
  -d '{"app":"my-app","upstream":"https://my-app.up.railway.app"}'

# List apps (public)
curl https://api.appgardn.com/apps/sk

# Remove an app (requires login)
curl -X DELETE https://api.appgardn.com/apps/sk/my-app \\
  -b "appgardn_session=YOUR_TOKEN"</pre>

  <div class="example">
    <p>Example: <a href="https://sk.appgardn.com/manual-kb">sk.appgardn.com/manual-kb</a></p>
  </div>
</body>
</html>`;
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
