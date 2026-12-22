import { Link } from "react-router";
import { Button, useTranslation } from "@gallery/ui";

/** Friendly not-found page with a link home: "photo" for unknown or hidden photo ids, "page" for other paths. */
export function NotFound({ variant }: { variant: "photo" | "page" }) {
  const { t } = useTranslation();
  const photo = variant === "photo";
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">{photo ? t("photo.notFound.title") : t("site.notFound.title")}</h1>
      <p className="text-muted-foreground">{photo ? t("photo.notFound.description") : t("site.notFound.description")}</p>
      <Button asChild>
        <Link to="/">{photo ? t("photo.notFound.back") : t("common.backToHome")}</Link>
      </Button>
    </section>
  );
}
