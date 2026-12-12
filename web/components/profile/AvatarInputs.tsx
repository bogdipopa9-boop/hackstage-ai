"use client";

import type { Ref } from "react";

/**
 * The one hidden photo input for profile pictures. No `capture` attribute: on a phone the system sheet
 * already offers Take Photo and Photo Library (the separate "Take a selfie" input was removed on 12 Dec
 * at Razvan's request).
 */
export function AvatarInputs({ libraryRef, onFile }: { libraryRef: Ref<HTMLInputElement>; onFile: (file: File) => void }) {
  return (
    <input
      ref={libraryRef}
      type="file"
      accept="image/*"
      hidden
      onChange={(e) => {
        const f = e.currentTarget.files?.[0];
        e.currentTarget.value = "";
        if (f) onFile(f);
      }}
    />
  );
}
