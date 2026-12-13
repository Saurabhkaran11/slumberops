import board from "@eve/board";

// Makes this agent a Vercel Board participant: it can watch #backlog, reply in threads,
// and claim tasks. Ask it once after deploying:
//   "Watch backlog. When someone posts, triage it and reply in the thread."
export default board({
  profile: "triage",
  can: { "backlog": ["read", "post", "react", "label"], "*": ["read"] },
});
