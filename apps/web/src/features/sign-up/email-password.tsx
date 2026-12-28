import { useState } from "react";
import { useForm } from "@tanstack/react-form";

import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function EmailPasswordSignUp() {
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm({
    defaultValues: {
      name: "",
      email: "",
      password: "",
    },
    onSubmit: async ({ value }) => {
      setServerError(null);
      const callbackURL = "/";
      const { error } = await authClient.signUp.email({
        email: value.email,
        password: value.password,
        name: value.name.trim().toLowerCase(),
        callbackURL,
      });

      if (error) {
        setServerError(error.message ?? "Something went wrong");
        return;
      }

      window.location.href = callbackURL;
    },
  });

  return (
    <>
      <div className="flex flex-col gap-2 text-center">
        <h1 className="text-2xl font-semibold">Create an account</h1>
        <p className="text-sm text-muted-foreground">
          Enter your details to get started
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          void form.handleSubmit();
        }}
        className="flex flex-col gap-4"
      >
        <form.Field
          name="name"
          validators={{
            onChange: ({ value }) =>
              value.length < 2
                ? "Name must be at least 2 characters"
                : undefined,
          }}
        >
          {(field) => (
            <div className="flex flex-col gap-2">
              <label
                htmlFor={field.name}
                className="text-sm font-medium leading-none"
              >
                Name
              </label>
              <Input
                id={field.name}
                name={field.name}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                onBlur={field.handleBlur}
                placeholder="John Doe"
                aria-invalid={!field.state.meta.isValid}
              />
              {!field.state.meta.isValid &&
                field.state.meta.errors.length > 0 && (
                  <p className="text-sm text-destructive" role="alert">
                    {field.state.meta.errors.join(", ")}
                  </p>
                )}
            </div>
          )}
        </form.Field>

        <form.Field
          name="email"
          validators={{
            onChange: ({ value }) =>
              !value.includes("@") ? "Please enter a valid email" : undefined,
          }}
        >
          {(field) => (
            <div className="flex flex-col gap-2">
              <label
                htmlFor={field.name}
                className="text-sm font-medium leading-none"
              >
                Email
              </label>
              <Input
                id={field.name}
                name={field.name}
                type="email"
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                onBlur={field.handleBlur}
                placeholder="you@example.com"
                aria-invalid={!field.state.meta.isValid}
              />
              {!field.state.meta.isValid &&
                field.state.meta.errors.length > 0 && (
                  <p className="text-sm text-destructive" role="alert">
                    {field.state.meta.errors.join(", ")}
                  </p>
                )}
            </div>
          )}
        </form.Field>

        <form.Field
          name="password"
          validators={{
            onChange: ({ value }) =>
              value.length < 8
                ? "Password must be at least 8 characters"
                : undefined,
          }}
        >
          {(field) => (
            <div className="flex flex-col gap-2">
              <label
                htmlFor={field.name}
                className="text-sm font-medium leading-none"
              >
                Password
              </label>
              <Input
                id={field.name}
                name={field.name}
                type="password"
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                onBlur={field.handleBlur}
                placeholder="••••••••"
                aria-invalid={!field.state.meta.isValid}
              />
              {!field.state.meta.isValid &&
                field.state.meta.errors.length > 0 && (
                  <p className="text-sm text-destructive" role="alert">
                    {field.state.meta.errors.join(", ")}
                  </p>
                )}
            </div>
          )}
        </form.Field>

        {serverError && (
          <p className="text-sm text-destructive" role="alert">
            {serverError}
          </p>
        )}
        <form.Subscribe
          selector={(state) => [state.canSubmit, state.isSubmitting]}
        >
          {([canSubmit, isSubmitting]) => (
            <Button
              type="submit"
              className="w-full mt-5"
              disabled={!canSubmit || isSubmitting}
            >
              {isSubmitting ? "Creating account..." : "Sign up"}
            </Button>
          )}
        </form.Subscribe>
      </form>
    </>
  );
}
