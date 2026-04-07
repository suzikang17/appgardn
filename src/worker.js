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
      // Handle CORS preflight
      if (request.method === 'OPTIONS') {
        return new Response(null, {
          headers: corsHeaders(request),
        });
      }
      const response = await handleApi(request, env);
      // Add CORS headers to all API responses
      const headers = new Headers(response.headers);
      for (const [k, v] of Object.entries(corsHeaders(request))) {
        headers.set(k, v);
      }
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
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
      // 1. Try referer header
      const referer = request.headers.get('Referer');
      if (referer) {
        try {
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
        } catch {}
      }

      // 2. For framework paths like /_next/, check cookie first, then try all apps
      if (appName.startsWith('_next') || appName.startsWith('__next')) {
        const cookies = parseCookies(request.headers.get('Cookie') || '');
        const cookieApp = cookies['appgardn_app'];

        // Try cookie app first
        if (cookieApp) {
          const cookieUpstream = await env.ROUTES.get(`${subdomain}/${cookieApp}`);
          if (cookieUpstream) {
            const assetUrl = cookieUpstream.replace(/\/$/, '') + url.pathname + (url.search || '');
            const proxyHeaders = new Headers(request.headers);
            proxyHeaders.set('Host', new URL(cookieUpstream).host);
            const res = await fetch(new Request(assetUrl, {
              method: request.method,
              headers: proxyHeaders,
              redirect: 'manual',
            }));
            if (res.status === 200) return res;
          }
        }

        // Fallback: try all apps for this subdomain
        const userApps = JSON.parse((await env.ROUTES.get(`_user:${subdomain}`)) || '[]');
        for (const app of userApps) {
          const tryUpstream = await env.ROUTES.get(`${subdomain}/${app}`);
          if (tryUpstream) {
            const assetUrl = tryUpstream.replace(/\/$/, '') + url.pathname + (url.search || '');
            const proxyHeaders = new Headers(request.headers);
            proxyHeaders.set('Host', new URL(tryUpstream).host);
            const res = await fetch(new Request(assetUrl, {
              method: request.method,
              headers: proxyHeaders,
              redirect: 'manual',
            }));
            if (res.status === 200) return res;
          }
        }
      }

      return new Response(`App "${appName}" not found for user "${subdomain}"`, {
        status: 404,
      });
    }

    // Check if this app uses basePath mode (full path forwarding)
    const appMode = await env.ROUTES.get(`${key}:mode`);
    const useBasePath = appMode === 'basepath';

    // basePath mode: forward full path including app prefix
    // default mode: strip the app prefix, forward the rest
    const forwardPath = useBasePath
      ? url.pathname
      : '/' + pathParts.slice(1).join('/');
    const search = url.search || '';
    const upstreamUrl = upstream.replace(/\/$/, '') + forwardPath + search;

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

    // Pass through response — apps using basePath handle their own asset paths
    const contentType = response.headers.get('Content-Type') || '';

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

  // POST /claim-namespace — claim a custom namespace
  if (request.method === 'POST' && path === '/claim-namespace') {
    const session = await getSession(request, env);
    if (!session) {
      return jsonResponse({ error: 'Login required' }, 401);
    }

    const { namespace } = await request.json();
    if (!namespace || !/^[a-z0-9-]+$/.test(namespace) || namespace.length < 2 || namespace.length > 30) {
      return jsonResponse({ error: 'Namespace must be 2-30 chars, lowercase alphanumeric with hyphens' }, 400);
    }

    const reserved = ['api', 'www', 'appgardn', 'admin', 'app', 'help', 'support'];
    if (reserved.includes(namespace)) {
      return jsonResponse({ error: 'That namespace is reserved' }, 400);
    }

    const existingOwner = await env.ROUTES.get(`_owner:${namespace}`);
    if (existingOwner && existingOwner !== String(session.github_id)) {
      return jsonResponse({ error: 'Namespace already claimed by another user' }, 409);
    }

    // Claim the namespace
    await env.ROUTES.put(`_owner:${namespace}`, String(session.github_id));

    // Track which namespaces this user owns
    const userNamespaces = JSON.parse((await env.ROUTES.get(`_namespaces:${session.github_id}`)) || '[]');
    if (!userNamespaces.includes(namespace)) {
      userNamespaces.push(namespace);
      await env.ROUTES.put(`_namespaces:${session.github_id}`, JSON.stringify(userNamespaces));
    }

    return jsonResponse({ claimed: true, namespace, domain: `${namespace}.appgardn.com` });
  }

  // GET /my-namespaces — list namespaces owned by current user
  if (request.method === 'GET' && path === '/my-namespaces') {
    const session = await getSession(request, env);
    if (!session) {
      return jsonResponse({ error: 'Login required' }, 401);
    }

    const namespaces = JSON.parse((await env.ROUTES.get(`_namespaces:${session.github_id}`)) || '[]');
    // Include github username as a default namespace
    if (!namespaces.includes(session.username)) {
      namespaces.unshift(session.username);
    }
    return jsonResponse({ namespaces });
  }

  // POST /register — register an app
  if (request.method === 'POST' && path === '/register') {
    const session = await getSession(request, env);
    if (!session) {
      return jsonResponse({ error: 'Login required. Visit https://api.appgardn.com/auth/login' }, 401);
    }

    const { namespace, app, upstream, mode } = await request.json();
    const username = namespace || session.username;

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
      return jsonResponse({ error: 'You don\'t own this namespace' }, 403);
    }

    // Auto-claim if not yet claimed (for their github username)
    if (!owner) {
      await env.ROUTES.put(`_owner:${username}`, String(session.github_id));
    }

    const key = `${username}/${app}`;
    await env.ROUTES.put(key, upstream);

    // Store mode (basepath or default)
    if (mode === 'basepath') {
      await env.ROUTES.put(`${key}:mode`, 'basepath');
    } else {
      await env.ROUTES.delete(`${key}:mode`);
    }

    const userApps = JSON.parse((await env.ROUTES.get(`_user:${username}`)) || '[]');
    if (!userApps.includes(app)) {
      userApps.push(app);
      await env.ROUTES.put(`_user:${username}`, JSON.stringify(userApps));
    }

    return jsonResponse({
      registered: true,
      domain: `${username}.appgardn.com/${app}`,
      upstream,
      mode: mode || 'default',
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
      </div>
      <div class="namespace-section">
        <h3>Your Namespaces</h3>
        <div id="namespaces">Loading...</div>
        <div style="margin-top:16px">
          <input type="text" id="ns-input" placeholder="claim a namespace (e.g. sk)" style="padding:8px 12px;border:2px solid #e5e7eb;border-radius:8px;font-size:0.95rem;width:200px" />
          <button onclick="claimNs()" class="btn" style="padding:8px 16px;font-size:0.85rem;margin-left:8px;vertical-align:middle">Claim</button>
          <span id="ns-status" style="margin-left:8px;font-size:0.85rem"></span>
        </div>
      </div>
      <script>
        async function loadNamespaces() {
          const res = await fetch('https://api.appgardn.com/my-namespaces', { credentials: 'include' });
          const data = await res.json();
          const el = document.getElementById('namespaces');
          if (data.namespaces && data.namespaces.length) {
            el.innerHTML = data.namespaces.map(ns =>
              '<a href="https://' + ns + '.appgardn.com" style="display:inline-block;background:#f3f4f6;padding:6px 14px;border-radius:20px;margin:4px;text-decoration:none;color:#1e1e1e;font-size:0.9rem">' + ns + '.appgardn.com</a>'
            ).join('');
          } else {
            el.textContent = 'No namespaces yet. Claim one below!';
          }
        }
        async function claimNs() {
          const ns = document.getElementById('ns-input').value.toLowerCase().trim();
          const status = document.getElementById('ns-status');
          if (!ns) return;
          status.textContent = '...';
          const res = await fetch('https://api.appgardn.com/claim-namespace', {
            method: 'POST', credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ namespace: ns })
          });
          const data = await res.json();
          if (data.claimed) {
            status.textContent = 'Claimed!';
            status.style.color = '#16a34a';
            document.getElementById('ns-input').value = '';
            loadNamespaces();
          } else {
            status.textContent = data.error || 'Failed';
            status.style.color = '#dc2626';
          }
        }
        loadNamespaces();
        async function loadApps() {
          const res = await fetch('https://api.appgardn.com/my-namespaces', { credentials: 'include' });
          const data = await res.json();
          const sel = document.getElementById('reg-ns');
          sel.innerHTML = '';
          (data.namespaces || []).forEach(ns => {
            const opt = document.createElement('option');
            opt.value = ns; opt.textContent = ns + '.appgardn.com';
            sel.appendChild(opt);
          });
          // Load apps for each namespace
          const appsEl = document.getElementById('my-apps');
          let html = '';
          for (const ns of (data.namespaces || [])) {
            const r = await fetch('https://api.appgardn.com/apps/' + ns);
            const d = await r.json();
            if (d.apps && d.apps.length) {
              d.apps.forEach(a => {
                html += '<div style="display:flex;align-items:center;justify-content:space-between;background:#f3f4f6;padding:8px 14px;border-radius:10px;margin:6px 0">' +
                  '<div><a href="https://' + a.url + '" style="font-weight:500;color:#1e1e1e;text-decoration:none">' + a.url + '</a>' +
                  '<span style="color:#9ca3af;font-size:0.8rem;margin-left:8px">→ ' + a.upstream + '</span></div>' +
                  '<button onclick="deleteApp(\\'' + ns + '\\',\\'' + a.app + '\\')" style="background:none;border:none;color:#dc2626;cursor:pointer;font-size:0.85rem">remove</button></div>';
              });
            }
          }
          appsEl.innerHTML = html || '<p style="color:#9ca3af">No apps registered yet.</p>';
        }
        async function registerApp() {
          const ns = document.getElementById('reg-ns').value;
          const app = document.getElementById('reg-app').value.toLowerCase().trim();
          const upstream = document.getElementById('reg-upstream').value.trim();
          const status = document.getElementById('reg-status');
          if (!app || !upstream) { status.textContent = 'Fill in all fields'; status.style.color = '#dc2626'; return; }
          status.textContent = '...';
          const res = await fetch('https://api.appgardn.com/register', {
            method: 'POST', credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ namespace: ns, app, upstream })
          });
          const data = await res.json();
          if (data.registered) {
            status.innerHTML = '<span style="color:#16a34a">Live at <a href="https://' + data.domain + '">' + data.domain + '</a></span>';
            document.getElementById('reg-app').value = '';
            document.getElementById('reg-upstream').value = '';
            loadApps();
          } else {
            status.textContent = data.error || 'Failed';
            status.style.color = '#dc2626';
          }
        }
        async function deleteApp(ns, app) {
          if (!confirm('Remove ' + ns + '/' + app + '?')) return;
          await fetch('https://api.appgardn.com/apps/' + ns + '/' + app, {
            method: 'DELETE', credentials: 'include'
          });
          loadApps();
        }
        loadApps();
      </script>`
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

  ${session ? `
  <h2>Register an App</h2>
  <div style="background:#f9fafb;padding:20px;border-radius:12px;margin:16px 0">
    <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:end">
      <div>
        <label style="display:block;font-size:0.8rem;color:#6b7280;margin-bottom:4px">Namespace</label>
        <select id="reg-ns" style="padding:8px 12px;border:2px solid #e5e7eb;border-radius:8px;font-size:0.95rem"></select>
      </div>
      <div>
        <label style="display:block;font-size:0.8rem;color:#6b7280;margin-bottom:4px">App name</label>
        <input type="text" id="reg-app" placeholder="my-app" style="padding:8px 12px;border:2px solid #e5e7eb;border-radius:8px;font-size:0.95rem;width:140px" />
      </div>
      <div style="flex:1;min-width:200px">
        <label style="display:block;font-size:0.8rem;color:#6b7280;margin-bottom:4px">Upstream URL</label>
        <input type="text" id="reg-upstream" placeholder="https://my-app.vercel.app" style="padding:8px 12px;border:2px solid #e5e7eb;border-radius:8px;font-size:0.95rem;width:100%" />
      </div>
      <button onclick="registerApp()" class="btn" style="padding:8px 16px;font-size:0.85rem;margin:0;vertical-align:middle">Register</button>
    </div>
    <div id="reg-status" style="margin-top:8px;font-size:0.85rem"></div>
  </div>

  <h2>Your Apps</h2>
  <div id="my-apps">Loading...</div>
  ` : `
  <h2>How it works</h2>
  <ol>
    <li>Sign in with GitHub</li>
    <li>Claim a custom namespace (or use your GitHub username)</li>
    <li>Add your app's deploy URL (Vercel, Railway, anywhere)</li>
    <li>Your app is live at <code>namespace.appgardn.com/app-name</code></li>
  </ol>
  `}
</body>
</html>`;
}

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const allowed = origin.endsWith('.appgardn.com') || origin === 'https://appgardn.com';
  return {
    'Access-Control-Allow-Origin': allowed ? origin : 'https://appgardn.com',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Credentials': 'true',
  };
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
