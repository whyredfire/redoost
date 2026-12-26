import { AgentDemo } from "@/components/agent-demo";
import { Architecture } from "@/components/architecture";
import { FeatureTour } from "@/components/feature-tour";
import { UseCases } from "@/components/landing-sections";
import { TerminalSection } from "@/components/terminal-section";
import { cn } from "@/lib/cn";
import { inset, sheet } from "@/lib/layout";

export const SectionStack = () => (
  <div class="space-y-4">
    {[AgentDemo, UseCases, FeatureTour, TerminalSection, Architecture].map(
      (Section) => (
        <div class={cn(sheet, inset, "*:border-t-0 max-md:*:py-8")}>
          <Section />
        </div>
      )
    )}
  </div>
);
