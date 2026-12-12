import { redirect } from "next/navigation";

/** The organizer onboarding was removed on 12 Dec; old links land on /org. */
export default function OrgWelcomePage() {
  redirect("/org");
}
