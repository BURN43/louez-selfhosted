import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

/** Every range that is not the public internet: private, loopback, link-local, shared, documentation, multicast. */
const INTERNAL_RANGES: ReadonlyArray<[string, number, "ipv4" | "ipv6"]> = [
  ["0.0.0.0", 8, "ipv4"],
  ["10.0.0.0", 8, "ipv4"],
  ["100.64.0.0", 10, "ipv4"],
  ["127.0.0.0", 8, "ipv4"],
  ["169.254.0.0", 16, "ipv4"],
  ["172.16.0.0", 12, "ipv4"],
  ["192.0.0.0", 24, "ipv4"],
  ["192.0.2.0", 24, "ipv4"],
  ["192.168.0.0", 16, "ipv4"],
  ["198.18.0.0", 15, "ipv4"],
  ["198.51.100.0", 24, "ipv4"],
  ["203.0.113.0", 24, "ipv4"],
  ["224.0.0.0", 3, "ipv4"],
];

const internal = new BlockList();
for (const [address, prefix, family] of INTERNAL_RANGES) {
  internal.addSubnet(address, prefix, family);
}

// Only 2000::/3 is public IPv6. Inside it, 6to4 and Teredo carry an IPv4 address of anyone's choice.
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
const tunnelledV6 = new BlockList();
tunnelledV6.addSubnet("2001::", 32, "ipv6");
tunnelledV6.addSubnet("2001:db8::", 32, "ipv6");
tunnelledV6.addSubnet("2002::", 16, "ipv6");

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !internal.check(address, "ipv4");
  if (family === 6) {
    return publicV6.check(address, "ipv6") && !tunnelledV6.check(address, "ipv6");
  }
  return false;
}

export class InternalHostError extends Error {
  readonly code = "EINTERNALHOST";
}

/**
 * The address to connect to for a host someone typed in the dashboard. Refused
 * when any of its addresses is internal. The caller connects to the address
 * returned, never to the name again, so a second DNS answer changes nothing.
 */
export async function resolvePublicHost(
  host: string,
  resolve: (host: string) => Promise<Array<{ address: string }>> = (name) =>
    lookup(name, { all: true }),
): Promise<string> {
  const addresses = await resolve(host);
  const [first] = addresses;
  if (!first || !addresses.every(({ address }) => isPublicAddress(address))) {
    throw new InternalHostError("The mail server is not on the public internet.");
  }
  return first.address;
}
