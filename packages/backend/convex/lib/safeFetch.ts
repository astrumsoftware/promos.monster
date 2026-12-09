"use node";

import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

const blockedSubnets = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blockedSubnets.addSubnet(net, bits, "ipv4");
}
for (const [net, bits] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["fec0::", 10],
  ["ff00::", 8],
  ["2001:db8::", 32],
] as const) {
  blockedSubnets.addSubnet(net, bits, "ipv6");
}

function embeddedIpv4(ip: string): string | null {
  const v = ip.toLowerCase();
  const dotted = v.match(/^(?:::ffff:|::|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted?.[1]) return dotted[1];
  const hex = v.match(/^(?:::ffff:|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex?.[1] && hex[2]) {
    const a = parseInt(hex[1], 16);
    const b = parseInt(hex[2], 16);
    return `${a >> 8}.${a & 255}.${b >> 8}.${b & 255}`;
  }
  return null;
}

export function isPrivateIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, "").split("%")[0] ?? "";
  const family = isIP(clean);
  if (family === 4) return blockedSubnets.check(clean, "ipv4");
  if (family === 6) {
    const v4 = embeddedIpv4(clean);
    if (v4) return blockedSubnets.check(v4, "ipv4");
    return blockedSubnets.check(clean, "ipv6");
  }
  return true;
}

export async function isPublicUrl(url: string): Promise<boolean> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return false;
  if (u.username || u.password) return false;
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost")) return false;
  if (isIP(host)) return !isPrivateIp(host);
  try {
    const ips = await lookup(host, { all: true, verbatim: true });
    return ips.length > 0 && ips.every((r) => !isPrivateIp(r.address));
  } catch {
    return false;
  }
}

export class BlockedAddressError extends Error {
  constructor(url: string) {
    super(`Endereco local/privado bloqueado: ${url}`);
  }
}

export async function safeFetch(
  url: string,
  init: RequestInit = {},
  maxHops = 5
): Promise<Response> {
  const follow = (init.redirect ?? "follow") === "follow";
  let current = url;
  for (let hop = 0; ; hop++) {
    if (!(await isPublicUrl(current))) throw new BlockedAddressError(current);
    const res = await fetch(current, { ...init, redirect: "manual" });
    const location = res.headers.get("location");
    if (!follow || res.status < 300 || res.status >= 400 || !location) return res;
    if (hop >= maxHops) throw new Error("Redirecionamentos demais.");
    await res.body?.cancel().catch(() => {});
    current = new URL(location, current).toString();
  }
}
