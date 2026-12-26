import { useState } from "react";
import { useHref } from "react-router";
import { Button, LinkIcon, Toast, useTranslation } from "@gallery/ui";
import { TOOL_BUTTON_CLASS } from "./toolbar.ts";

/** Full URL of a photo page, including the site's base path (the router basename). */
export function usePhotoUrl(id: string): string {
  const href = useHref(`/photo/${id}`);
  return new URL(href, window.location.origin).toString();
}

/**
 * The "Share" button: copies the photo's link on every device, without the Web Share sheet,
 * and shows a toast at the bottom right (AC-8.11, owner decision of 2026-12-25).
 */
export function CopyLinkButton({ id }: { id: string }) {
  const { t } = useTranslation();
  const url = usePhotoUrl(id);
  const [copied, setCopied] = useState(false);
  const onClick = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch (error) {
      console.error("could not copy the link", error);
    }
  };
  return (
    <>
      <Button
        variant="outline"
        className={TOOL_BUTTON_CLASS}
        onClick={() => {
          void onClick();
        }}
      >
        <LinkIcon />
        <span className="max-sm:sr-only">{t("photo.share")}</span>
      </Button>
      <Toast open={copied} onOpenChange={setCopied} title={t("photo.linkCopied")} />
    </>
  );
}
