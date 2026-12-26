import { Outlet } from "react-router";
import { Header } from "./Header.tsx";

/** Header on top, then the page (FR-8.1: header, tag bar and photo area stacked top to bottom). */
export function Layout() {
  return (
    <div className="group/app flex min-h-screen flex-col overflow-x-clip bg-background text-foreground">
      <Header />
      <main className="flex w-full flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  );
}
