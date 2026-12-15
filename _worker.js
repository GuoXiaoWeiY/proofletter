export default {
  fetch(request, env) {
    const url = new URL(request.url);
    let canonicalize = false;
    if (url.hostname === 'www.incomeproof.co' || url.hostname === 'incomeproof.pages.dev') {
      url.protocol = 'https:';
      url.host = 'incomeproof.co';
      canonicalize = true;
    }
    if (url.pathname.toLowerCase().endsWith('/index.html')) {
      url.pathname = url.pathname.slice(0, -'index.html'.length);
      canonicalize = true;
    } else if (url.pathname.toLowerCase().endsWith('.html') && url.pathname.toLowerCase() !== '/404.html') {
      url.pathname = url.pathname.slice(0, -'.html'.length);
      canonicalize = true;
    }
    if (canonicalize) {
      return Response.redirect(url.toString(), 301);
    }
    return env.ASSETS.fetch(request);
  },
};
