import { useMediaStore } from "./media-store";
import { useMe } from "./me";
import { signOut } from "./session";
import { useUploads } from "./upload";

/**
 * Fan log out (and after deleting the account): signs out (a no-op in demo mode), forgets the
 * profile in memory, and drops the clips picked on this device and the upload queue, so the next
 * person on the phone does not see them.
 */
export async function fanLogOut(): Promise<void> {
  await signOut();
  useMe.getState().reset();
  useMediaStore.getState().clear();
  useUploads.getState().reset();
}
