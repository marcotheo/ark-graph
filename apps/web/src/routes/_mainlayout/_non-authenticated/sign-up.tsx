import { createFileRoute } from "@tanstack/react-router";
import EmailPasswordSignUp from "@/features/sign-up/email-password";
import SocialMediaSignUp from "@/features/sign-up/social-media";

export const Route = createFileRoute("/_mainlayout/_non-authenticated/sign-up")(
  {
    component: () => (
      <>
        <EmailPasswordSignUp />
        {import.meta.env.VITE_GOOGLE_AUTH === "true" && <SocialMediaSignUp />}
      </>
    ),
  },
);
