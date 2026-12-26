import { Badge } from "@/components/ui/badge";

const colors: Record<string, string> = {
  "Analyzing": "bg-[#f4efff] text-[#6f4c9e] dark:bg-[#382d58] dark:text-[#d6bcff]",
  "Offer made": "bg-[#fff4e7] text-[#8a5f1c] dark:bg-[#493519] dark:text-[#f7d49a]",
  "Under contract": "bg-[#e9f7ef] text-[#23704a] dark:bg-[#153d36] dark:text-[#92e4bd]",
  "Closed": "bg-[#e7f6ed] text-[#1d6b46] dark:bg-[#153d36] dark:text-[#92e4bd]",
  "Lost": "bg-[#f2f3f4] text-[#5d6672] dark:bg-[#303744] dark:text-[#c1cbd7]",
};
const defaultColor = "bg-[#edf3ff] text-[#3a63b4] dark:bg-[#223a5a] dark:text-[#a8c5ff]";

export default function StageBadge({ stage }: { stage: string }) {
  return <Badge className={colors[stage] ?? defaultColor}>{stage}</Badge>;
}
