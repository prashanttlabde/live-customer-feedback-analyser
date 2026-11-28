import { guardMutation } from "@/lib/mode";

/** Admin mutation entry point. Actions are implemented stage by stage. */
export async function POST(request: Request): Promise<Response> {
  const blocked = guardMutation(request);
  if (blocked) return blocked;
  return Response.json(
    { error: "Action not implemented yet" },
    { status: 501 },
  );
}
