/** Compares the parsed hostname, so sec.gov.example.com does not pass. */
export function isSecUrl(url: string): boolean {
  if (!URL.canParse(url)) return false;
  const { protocol, hostname, username, port } = new URL(url);
  return (
    protocol === "https:" &&
    (hostname === "sec.gov" || hostname.endsWith(".sec.gov")) &&
    username === "" &&
    port === ""
  );
}
