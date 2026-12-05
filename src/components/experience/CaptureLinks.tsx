import Link from "next/link";
import { Icon } from "./Icon";
const methods = [
  ["camera", "Camera"],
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
    <nav className="capture-links" aria-label="Identify a part">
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
              (workspace ? "#capture" : "#camera")
            }
            aria-label={
              mode === "camera" ? "Camera · Identify with a photo" : undefined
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
