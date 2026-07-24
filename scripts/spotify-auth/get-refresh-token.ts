// One-time script: authorize against Spotify (PKCE, no client secret — same
// public-app pattern as K-Shelf) and print a refresh_token to paste into
// Cloudflare Pages env vars. Never writes the token to disk.
//
// Before running: add http://127.0.0.1:8888/callback as a redirect URI on
// the Spotify app (dashboard.spotify.com/applications) in addition to its
// existing ones.
//
// Usage: npx tsx scripts/spotify-auth/get-refresh-token.ts

import { createServer } from "node:http";
import { randomBytes, createHash } from "node:crypto";

const CLIENT_ID = "af102f75697746ccbc32cdd3e24e7a55"; // K-Shelf's Spotify app, reused for SPOTlightIFY
const PORT = 8888;
const REDIRECT_URI = `http://127.0.0.1:${PORT}/callback`;
const SCOPE = "user-read-currently-playing";

function base64url(input: Buffer): string {
  return input.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

const codeVerifier = base64url(randomBytes(64));
const codeChallenge = base64url(createHash("sha256").update(codeVerifier).digest());

const authorizeUrl = new URL("https://accounts.spotify.com/authorize");
authorizeUrl.search = new URLSearchParams({
  client_id: CLIENT_ID,
  response_type: "code",
  redirect_uri: REDIRECT_URI,
  code_challenge_method: "S256",
  code_challenge: codeChallenge,
  scope: SCOPE,
}).toString();

const server = createServer((req, res) => {
  void (async () => {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
    if (url.pathname !== "/callback") {
      res.writeHead(404).end();
      return;
    }

    const code = url.searchParams.get("code");
    const error = url.searchParams.get("error");

    if (error || !code) {
      res.writeHead(400, { "Content-Type": "text/plain" }).end(`Auth failed: ${error ?? "no code"}`);
      console.error("Authorization failed:", error ?? "no code returned");
      server.close();
      return;
    }

    const tokenRes = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: REDIRECT_URI,
        client_id: CLIENT_ID,
        code_verifier: codeVerifier,
      }),
    });

    if (!tokenRes.ok) {
      const body = await tokenRes.text();
      res.writeHead(500, { "Content-Type": "text/plain" }).end("Token exchange failed — see terminal.");
      console.error("Token exchange failed:", body);
      server.close();
      return;
    }

    const tokens = (await tokenRes.json()) as { refresh_token?: string };
    if (!tokens.refresh_token) {
      res.writeHead(500, { "Content-Type": "text/plain" }).end("No refresh_token in response — see terminal.");
      console.error("No refresh_token in the token response — check the app's redirect URIs/scopes.");
      server.close();
      return;
    }

    res
      .writeHead(200, { "Content-Type": "text/plain; charset=utf-8" })
      .end("Authorization complete — you can close this tab and return to the terminal.");

    console.log("\nSPOTIFY_REFRESH_TOKEN=" + tokens.refresh_token);
    console.log(
      "\nCopy the value above into Cloudflare Pages -> spotlightify -> Settings -> Environment variables " +
        "(Production, Encrypt). Never commit it.\n",
    );

    server.close();
  })();
});

server.listen(PORT, () => {
  console.log("Open this URL to authorize:\n");
  console.log(authorizeUrl.toString());
  console.log(`\nWaiting for the callback on ${REDIRECT_URI} ...`);
});
