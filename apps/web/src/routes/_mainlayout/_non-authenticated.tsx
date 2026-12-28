import {
  createFileRoute,
  Outlet,
  Link,
  useLocation,
  redirect,
} from "@tanstack/react-router";
import { authClient } from "@/lib/auth-client";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

export const Route = createFileRoute("/_mainlayout/_non-authenticated")({
  beforeLoad: async () => {
    const { data } = await authClient.getSession();
    if (data) throw redirect({ to: "/" });
  },
  component: AuthLayout,
});

function AuthLayout() {
  const location = useLocation();
  const isSignIn = location.pathname === "/sign-in";

  return (
    <div className="max-w-md mx-auto p-5 min-h-screen flex flex-col">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {isSignIn ? "Don't have an account?" : "Already have an account?"}{" "}
          <Link
            to={isSignIn ? "/sign-up" : "/sign-in"}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {isSignIn ? "Sign up" : "Sign in"}
          </Link>
        </p>

        <ThemeToggle />
      </div>
      <div className="flex flex-col items-center justify-center flex-1">
        <div className="flex flex-col gap-6 py-12 w-full ">
          <p className="text-center font-bold text-xl">Ark Graph</p>
          <Outlet />
        </div>
      </div>
    </div>
  );
}
