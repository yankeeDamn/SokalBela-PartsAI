import { currentUser } from "@/server/auth";
import { failure, json } from "@/server/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await currentUser();
    return json({ user: user ? { name: user.name } : null });
  } catch (error) {
    return failure(error);
  }
}
