/**
 * Where the site's contact buttons go: your email if site.yml has one,
 * otherwise the Discord server invite. Null (no button) when both are empty.
 */
export function contactLink(
  site: { email: string; discordServer: string },
  emailSubject: string,
  discordLabel: string
): { href: string; label: string; target?: "_blank"; rel?: string } | null {
  if (site.email) {
    return {
      href: `mailto:${site.email}?subject=${encodeURIComponent(emailSubject)}`,
      label: site.email,
    };
  }
  if (site.discordServer) {
    return { href: site.discordServer, label: discordLabel, target: "_blank", rel: "noopener noreferrer" };
  }
  return null;
}
