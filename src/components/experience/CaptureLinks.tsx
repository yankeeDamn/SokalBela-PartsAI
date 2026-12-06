import Link from "next/link";
import { Icon } from "./Icon";
const methods = [
  ["camera", "Open camera"],
  ["upload", "Upload image"],
  ["barcode", "Scan barcode"],
] as const;
export function CaptureLinks({
  params = {},
  workspace = false,
}: {
  params?: Record<string, string>;
  workspace?: boolean;
}) {
  return (
    <nav
      className="capture-links"
      aria-label={
        workspace ? "Customer discovery options" : "Part discovery options"
      }
    >
      {methods.map(([mode, label]) => {
        const query = new URLSearchParams({
          ...params,
          ...(workspace ? { section: "capture" } : { camera: "1" }),
          mode,
        });
        return (
          <Link
            key={mode}
            href={
              (workspace ? "/operations/?" : "/discover/?") +
              query +
              (mode === "upload"
                ? "#capture-upload"
                : mode === "barcode"
                  ? "#capture-barcode"
                  : workspace
                    ? "#capture"
                    : "#camera")
            }
            aria-label={
              mode === "camera"
                ? "Open camera · Identify with a photo"
                : undefined
            }
          >
            <Icon name={mode} size={18} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
