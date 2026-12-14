export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === 'www.incomeproof.co' || url.hostname === 'incomeproof.pages.dev') {
      url.protocol = 'https:';
      url.host = 'incomeproof.co';
      return Response.redirect(url.toString(), 301);
    }
    return env.ASSETS.fetch(request);
  },
};
