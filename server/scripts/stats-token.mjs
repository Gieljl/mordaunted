// Prints a fresh token for the /stats page: 32 random bytes (256 bits), far
// past guessing. Store it as the repository secret STATS_TOKEN (the deploy
// workflow puts it on the worker) or with `wrangler secret put STATS_TOKEN`,
// and in your password manager: the /stats page asks for it.
console.log(Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url"));
