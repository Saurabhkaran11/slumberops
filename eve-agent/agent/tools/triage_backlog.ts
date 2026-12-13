import { defineTool } from "eve/tools";
import { z } from "zod";
import { triage } from "../lib/triage";

export default defineTool({
  description:
    "Triage a software backlog: classify it (seo-links, accessibility, api-resilience, security, correctness, chore), assign a priority (P0-P2), " +
    "and split it into a Factory Droid Workstream of two parallel subtasks (Diagnose & Patch, Verify & Test). " +
    "Returns JSON. Always call this before answering a triage request.",
  inputSchema: z.object({
    backlog: z.string().min(1).describe("The backlog items in plain English, one per line"),
    repoUrl: z.string().optional().describe("Public GitHub repository URL, if the user gave one"),
  }),
  async execute({ backlog, repoUrl }) {
    return triage({ text: backlog, repoUrl });
  },
});
