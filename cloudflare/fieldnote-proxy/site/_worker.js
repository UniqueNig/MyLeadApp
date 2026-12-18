// Fieldnote forwarder on Cloudflare Pages (myfieldnote.pages.dev).
//
// Some networks (Airtel Nigeria, for example) can't reach the addresses that
// myleadapp.onrender.com resolves to. Cloudflare's addresses work there, so
// this forwarder serves the app on a pages.dev address and fetches every
// request from Render on Cloudflare's network.

const UPSTREAM = "https://myleadapp.onrender.com";

// Hop-by-hop and Cloudflare-added headers that must not be passed on.
const DROP_REQUEST_HEADERS = [
  "host",
  "cf-connecting-ip",
  "cf-ipcountry",
  "cf-ray",
  "cf-visitor",
  "x-forwarded-proto",
  "x-real-ip",
];

const forwarder = {
  async fetch(request) {
    const incoming = new URL(request.url);
    const upstreamUrl = new URL(incoming.pathname + incoming.search, UPSTREAM);
    const upstreamOrigin = new URL(UPSTREAM).origin;

    const headers = new Headers(request.headers);
    for (const name of DROP_REQUEST_HEADERS) headers.delete(name);

    // The app only accepts saves from its own origin. A request made from this
    // forwarder's own pages is same-origin, so present it as the app's origin.
    // Requests from any other site keep their real Origin and are still refused.
    if (headers.get("origin") === incoming.origin) headers.set("origin", upstreamOrigin);
    const referer = headers.get("referer");
    if (referer && referer.startsWith(incoming.origin)) {
      headers.set("referer", upstreamOrigin + referer.slice(incoming.origin.length));
    }

    const hasBody = !["GET", "HEAD"].includes(request.method);
    const response = await fetch(upstreamUrl, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: "manual",
    });

    // Keep redirects on this address.
    const outHeaders = new Headers(response.headers);
    const location = outHeaders.get("location");
    if (location && location.startsWith(upstreamOrigin)) {
      outHeaders.set("location", incoming.origin + location.slice(upstreamOrigin.length));
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: outHeaders,
    });
  },
};

export default forwarder;
