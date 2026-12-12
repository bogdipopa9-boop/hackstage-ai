import { redirect } from "next/navigation";

/**
 * Old organizer login. Since 12 Dec fans and festivals share one sign-in screen at `/` (the crowd
 * photo); a festival account goes on to /org from there. This only forwards old links.
 */
export default function OrgLoginPage() {
  redirect("/");
}
