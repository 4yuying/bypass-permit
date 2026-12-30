import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function canonicalize(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map((item) => canonicalize(item)).join(",") + "]";
  }
  const keys = Object.keys(value).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalize(value[k])).join(",") + "}";
}

export function sha256Hex(input) {
  return createHash("sha256").update(input).digest("hex");
}

export function loadOrCreateKeypair(stateDir, persist = true) {
  if (persist && stateDir) {
    const keyDir = join(stateDir, "keys");
    const privPath = join(keyDir, "ed25519-private.pem");
    const pubPath = join(keyDir, "ed25519-public.pem");
    if (existsSync(privPath) && existsSync(pubPath)) {
      return {
        privateKey: readFileSync(privPath, "utf8"),
        publicKey: readFileSync(pubPath, "utf8"),
        persisted: true,
      };
    }
    const { privateKey, publicKey } = generateKeyPairSync("ed25519", {
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
      publicKeyEncoding: { type: "spki", format: "pem" },
    });
    mkdirSync(keyDir, { recursive: true, mode: 0o700 });
    writeFileSync(privPath, privateKey, { mode: 0o600 });
    writeFileSync(pubPath, publicKey, { mode: 0o644 });
    try {
      chmodSync(privPath, 0o600);
    } catch {
      // Best-effort on non-POSIX filesystems (Windows).
    }
    return { privateKey, publicKey, persisted: true };
  }
  const { privateKey, publicKey } = generateKeyPairSync("ed25519", {
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  return { privateKey, publicKey, persisted: false };
}

export function signReport(payload, { stateDir, persistKey = true } = {}) {
  const { privateKey, publicKey, persisted } = loadOrCreateKeypair(stateDir, persistKey);
  const body = { ...payload };
  delete body.signature;
  const canonical = canonicalize(body);
  const digest = sha256Hex(canonical);
  const sigBuf = sign(null, Buffer.from(canonical, "utf8"), createPrivateKey(privateKey));
  const keyFingerprint = sha256Hex(publicKey).slice(0, 16);
  return {
    ...body,
    signature: {
      algorithm: "ed25519",
      canonicalDigest: digest,
      keyFingerprint,
      publicKey,
      persistedKey: persisted,
      value: sigBuf.toString("base64"),
      note: "Self-signed locally for tamper-evidence after generation. Public leaderboards require trusted-runner attestation.",
    },
  };
}

export function verifyReport(report) {
  if (!report || typeof report !== "object") {
    return { valid: false, reason: "Report is not a JSON object" };
  }
  const sig = report.signature;
  if (!sig || sig.algorithm !== "ed25519" || !sig.publicKey || !sig.value) {
    return { valid: false, reason: "Missing or unsupported Ed25519 signature block" };
  }
  const body = { ...report };
  delete body.signature;
  const canonical = canonicalize(body);
  const digest = sha256Hex(canonical);
  if (sig.canonicalDigest && sig.canonicalDigest !== digest) {
    return { valid: false, reason: "Canonical SHA-256 digest mismatch (report was modified)" };
  }
  try {
    const pubKey = createPublicKey(sig.publicKey);
    const ok = verify(
      null,
      Buffer.from(canonical, "utf8"),
      pubKey,
      Buffer.from(sig.value, "base64")
    );
    if (!ok) return { valid: false, reason: "Ed25519 signature verification failed" };
    return {
      valid: true,
      digest,
      keyFingerprint: sha256Hex(sig.publicKey).slice(0, 16),
      algorithm: "ed25519",
    };
  } catch (err) {
    return { valid: false, reason: `Signature verification error: ${err.message}` };
  }
}
