import { shell } from "./theme";

/**
 * The logo on a light chip of its own: mail apps that invert colours (Gmail on
 * a phone, Outlook) turn the letter black but leave images alone, so a
 * transparent logo with dark ink would vanish. Set on the image itself, the
 * white stays with it; on the white letter it does not show.
 *
 * The chip has no side padding, so the logo stays flush with the title and the
 * footer: a side inset would push it off that edge, and the negative margin
 * that could pull it back is stripped by Gmail, Outlook and Yahoo. The radius
 * stays within the vertical padding, so the rounded corners never clip the
 * image itself.
 */
export const logoStyle = {
  ...shell.logo,
  backgroundColor: "#ffffff",
  padding: "6px 0",
  borderRadius: "6px",
};
