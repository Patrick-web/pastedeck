/**
 * A share from another app arrives as a POST to /share, which the service worker takes. If it
 * reaches the server instead (the worker wasn't running yet), nothing is kept: the app opens
 * and says the share didn't come through.
 */
export const onRequest = ({ request }: { request: Request }): Response => Response.redirect(new URL("/?share=failed", request.url).toString(), 303);
