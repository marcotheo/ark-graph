import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_mainlayout/_authenticated/")({
  component: Home,
});

function Home() {
  const { user } = Route.useRouteContext();
  async function signOut() {
    const { error } = await authClient.signOut();
    if (error) return toast.error("Could not sign out. Please try again.");
    window.location.replace("/sign-in");
  }
  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-5">
      <h1 className="text-2xl font-semibold">Ark Graph</h1>
      <p>Signed in as {user.email}</p>
      <Button onClick={signOut}>Sign out</Button>
    </main>
  );
}
