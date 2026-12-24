import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { verifyClerkSession } from "../src/server/auth/clerk-session.ts";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const other = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
const origin = "https://groundwork.example.test";
const config = { origin, jwtKey: publicKey.export({ type: "spki", format: "pem" }) };
const now = Math.floor(Date.now() / 1000);
const payload = { iss: "https://clerk.example.test", sub: "user_test", sid: "sess_test", iat: now, nbf: now - 1, exp: now + 60, azp: origin };

function makeToken(claims, key = privateKey, category = "cl_B7d4PD111AAA") {
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const message = encode({ typ: "JWT", alg: "RS256", kid: "fixture", cat: category }) + "." + encode(claims);
  return message + "." + sign("RSA-SHA256", Buffer.from(message), key).toString("base64url");
}

const verify = token => verifyClerkSession(token, config);
assert.equal((await verify(makeToken(payload)))?.sub, payload.sub);
for (const changes of [
  { exp: now - 90 },
  { nbf: now + 90 },
  { azp: "https://other.example.test" },
  { azp: undefined },
  { sid: undefined },
  { sub: "" },
  { sts: "pending" },
]) {
  assert.equal(await verify(makeToken({ ...payload, ...changes })), null);
}
assert.equal(await verify(makeToken(payload, other)), null);
assert.equal(await verify(makeToken(payload, privateKey, "cl_B7d4PD222AAA")), null);
assert.equal(await verify("invalid-session"), null);
assert.equal(await verify(""), null);
console.log("Clerk SDK verification passed for signed test sessions and denied wrong-origin, expired and invalid sessions.");
