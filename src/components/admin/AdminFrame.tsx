import { AdminShell } from "./AdminShell";
import type { ComponentProps } from "react";
type Props = ComponentProps<typeof AdminShell> & {
  inAdmin: boolean;
  className?: string;
};
export function AdminFrame({
  inAdmin,
  className = "content management-page",
  ...props
}: Props) {
  return inAdmin ? (
    <AdminShell {...props} />
  ) : (
    <main id="main" className={className}>
      {props.children}
    </main>
  );
}
