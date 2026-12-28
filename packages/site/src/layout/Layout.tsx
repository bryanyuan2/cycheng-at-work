import { Outlet } from "react-router";
import { cn } from "@gallery/ui";
import { Header } from "./Header.tsx";
import { useMainPage, useOpenAtTop } from "./main-pages.ts";
import { SideNav } from "./SideNav.tsx";

/**
 * Header on top, then the page (FR-8.1: header, tag bar and photo area stacked top to bottom). On the
 * wall and the statistics page the side menu takes the left 144 px of the column from `lg` up.
 */
export function Layout() {
  const page = useMainPage();
  useOpenAtTop();
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-background text-foreground">
      <Header />
      <div className={cn("flex w-full flex-1", page && "mx-auto max-w-screen-2xl")}>
        {page ? <SideNav current={page} /> : null}
        <main className={cn("flex w-full min-w-0 flex-1 flex-col", page && "lg:pl-36")}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
