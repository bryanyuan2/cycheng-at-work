import { Button, useTranslation } from "@gallery/ui";

export function Loading() {
  const { t } = useTranslation();
  return (
    <p role="status" className="px-4 py-16 text-center text-muted-foreground">
      {t("common.loading")}
    </p>
  );
}

export function LoadError({ onRetry, partial = false }: { onRetry: () => void; partial?: boolean }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="flex flex-wrap items-center justify-center gap-3 px-4 py-8 text-center">
      <span>{partial ? t("site.yearLoadFailed") : t("site.loadFailed")}</span>
      <Button variant="outline" size="sm" onClick={onRetry}>
        {t("common.retry")}
      </Button>
    </div>
  );
}
