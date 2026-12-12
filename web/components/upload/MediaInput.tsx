"use client";

import type { Ref } from "react";

/** Hidden native multi file input (spec 07): iOS/Android show their own library / camera menu. */
export function MediaInput({
  inputRef,
  onFiles,
  disabled,
}: {
  inputRef: Ref<HTMLInputElement>;
  onFiles: (files: File[]) => void;
  disabled?: boolean;
}) {
  return (
    <input
      ref={inputRef}
      type="file"
      accept="image/*,video/*"
      multiple
      hidden
      disabled={disabled}
      onChange={(e) => {
        const files = Array.from(e.currentTarget.files ?? []);
        e.currentTarget.value = "";
        if (files.length) onFiles(files);
      }}
    />
  );
}
