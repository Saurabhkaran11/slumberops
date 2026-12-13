import { eveChannel } from "eve/channels/eve";
import { localDev, placeholderAuth, vercelOidc, vercelSubject } from "eve/channels/auth";

export default eveChannel({
  auth: [
    // Lets the eve TUI and your Vercel deployments reach the deployed agent.
    // Also admits the SlumberOps app project (any environment) on this team.
    vercelOidc({
      subjects: [
        vercelSubject({
          teamSlug: process.env.SLUMBEROPS_TEAM_SLUG || "saurabhkaran11s-projects",
          projectName: process.env.SLUMBEROPS_PROJECT_NAME || "slumberops",
          environment: "*",
        }),
      ],
    }),
    // Open on localhost for `eve dev` and the REPL; ignored in production.
    localDev(),
    // This placeholder will not allow browser requests in production.
    // Replace it with your app's auth provider, like Auth.js or Clerk,
    // or use none() for a public demo.
    placeholderAuth(),
  ],
});
