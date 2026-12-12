"use client";

import type { Ref } from "react";

/** Hidden inputs: photo library, plus a front camera selfie input when selfieRef is given. */
export function AvatarInputs({
  selfieRef,
  libraryRef,
  onFile,
}: {
  selfieRef?: Ref<HTMLInputElement>;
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
      {selfieRef ? <input ref={selfieRef} type="file" accept="image/*" capture="user" hidden onChange={handle} /> : null}
      <input ref={libraryRef} type="file" accept="image/*" hidden onChange={handle} />
    </>
  );
}
