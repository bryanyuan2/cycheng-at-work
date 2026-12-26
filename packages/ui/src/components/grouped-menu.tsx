import * as Menu from "@radix-ui/react-dropdown-menu";
import { useId, type ReactNode } from "react";
import { cn } from "../lib/utils.ts";
import type { DropdownOption } from "./dropdown.tsx";

const CHECK_MARK = "\u2713";
const ITEM_CLASS = "flex min-h-11 cursor-pointer items-center gap-2 rounded px-3 py-2 text-sm outline-none data-[highlighted]:bg-muted";

/** One choice out of several, the current one checked. */
export interface MenuChoiceGroup {
  kind: "choice";
  label: string;
  options: DropdownOption[];
  value: string;
  onValueChange: (value: string) => void;
}

/** Links to other sites, each opening in a new tab. */
export interface MenuLinkGroup {
  kind: "links";
  label: string;
  links: { href: string; label: string; icon?: ReactNode }[];
}

export type MenuGroup = MenuChoiceGroup | MenuLinkGroup;

export interface GroupedMenuProps {
  /** Accessible name of the button. */
  "aria-label": string;
  /** Content of the button, usually an icon. */
  trigger: ReactNode;
  groups: MenuGroup[];
  className?: string;
}

function Group({ group }: { group: MenuGroup }) {
  const labelId = useId();
  const label = (
    <Menu.Label id={labelId} className="px-3 pt-2 pb-1 text-xs font-semibold text-muted-foreground">
      {group.label}
    </Menu.Label>
  );
  if (group.kind === "links") {
    return (
      <Menu.Group aria-labelledby={labelId}>
        {label}
        {group.links.map((l) => (
          <Menu.Item key={l.href} asChild>
            <a href={l.href} target="_blank" rel="noopener noreferrer" className={ITEM_CLASS}>
              {l.icon}
              {l.label}
            </a>
          </Menu.Item>
        ))}
      </Menu.Group>
    );
  }
  return (
    <Menu.RadioGroup aria-labelledby={labelId} value={group.value} onValueChange={group.onValueChange}>
      {label}
      {group.options.map((o) => (
        <Menu.RadioItem key={o.value} value={o.value} className={cn(ITEM_CLASS, "data-[state=checked]:font-semibold")}>
          {/* The check mark's room is kept, so the labels line up. */}
          <span className="w-4 shrink-0">
            <Menu.ItemIndicator>{CHECK_MARK}</Menu.ItemIndicator>
          </span>
          {o.label}
        </Menu.RadioItem>
      ))}
    </Menu.RadioGroup>
  );
}

/** One button for several small menus, each a named group, where there is no room for a button each. */
export function GroupedMenu({ trigger, groups, className, ...rest }: GroupedMenuProps) {
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={rest["aria-label"]}
        className={cn(
          "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors hover:bg-muted data-[state=open]:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          className,
        )}
      >
        {trigger}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="end"
          collisionPadding={8}
          className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-56 overflow-y-auto rounded-md border border-border bg-card p-1 text-card-foreground shadow-md"
        >
          {groups.map((g, i) => (
            <div key={g.label}>
              {i > 0 ? <Menu.Separator className="my-1 h-px bg-border" /> : null}
              <Group group={g} />
            </div>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
