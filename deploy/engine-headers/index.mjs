// Optional reverse proxy for a GitHub Pages origin behind Cloudflare.
// Pass through the existing response, including CSP, status and streaming body.
export default {
  async fetch(request) {
    const { pathname } = new URL(request.url);
    const origin = await fetch(request);
    if (!['/study-room/', '/study-room/index.html'].includes(pathname)
        && !pathname.startsWith('/src/engine/')) return origin;
    const response = new Response(origin.body, origin);
    response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    response.headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
    return response;
  }
};
