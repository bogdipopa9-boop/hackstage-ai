"use client";

import type { Ref } from "react";

/** Two hidden inputs: front camera selfie and photo library. */
export function AvatarInputs({
  selfieRef,
  libraryRef,
  onFile,
}: {
  selfieRef: Ref<HTMLInputElement>;
  libraryRef: Ref<HTMLInputElement>;
  onFile: (file: File) => void;
}) {
  const handle = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (f) onFile(f);
  };
  return (
    <>
      <input ref={selfieRef} type="file" accept="image/*" capture="user" hidden onChange={handle} />
      <input ref={libraryRef} type="file" accept="image/*" hidden onChange={handle} />
    </>
  );
}
