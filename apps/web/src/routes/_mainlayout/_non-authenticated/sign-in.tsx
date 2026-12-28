import { createFileRoute } from "@tanstack/react-router";

import EmailPasswordSignIn from "@/features/sign-in/email-password";
import SocialMediaSignIn from "@/features/sign-in/social-media";

export const Route = createFileRoute("/_mainlayout/_non-authenticated/sign-in")(
  {
    component: () => (
      <>
        <EmailPasswordSignIn />
        {import.meta.env.VITE_GOOGLE_AUTH === "true" && <SocialMediaSignIn />}
      </>
    ),
  },
);
