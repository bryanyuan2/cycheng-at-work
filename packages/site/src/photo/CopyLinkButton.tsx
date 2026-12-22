import { useState } from "react";
import { useHref } from "react-router";
import { Button, Toast, useTranslation } from "@gallery/ui";
import { LinkIcon } from "../layout/icons.tsx";

/** Full URL of a photo page, including the site's base path (the router basename). */
export function usePhotoUrl(id: string): string {
  const href = useHref(`/photo/${id}`);
  return new URL(href, window.location.origin).toString();
}

/** Uses the Web Share API where the device has it, otherwise copies the link (AC-8.11). */
export function CopyLinkButton({ id, title }: { id: string; title: string }) {
  const { t } = useTranslation();
  const url = usePhotoUrl(id);
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator.share === "function";
  const onClick = async () => {
    if (canShare) {
      try {
        await navigator.share({ url, title });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        // Sharing failed for another reason: fall back to copying.
      }
    }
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
        onClick={() => {
          void onClick();
        }}
      >
        <LinkIcon />
        <span>{canShare ? t("photo.share") : t("photo.copyLink")}</span>
      </Button>
      <Toast open={copied} onOpenChange={setCopied} title={t("photo.linkCopied")} />
    </>
  );
}
