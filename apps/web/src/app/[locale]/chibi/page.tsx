import { ChibiStudio } from "@/components/chibi/ChibiStudio";

// Auth is enforced by middleware; the studio itself keeps no server data.
export default function ChibiPage() {
  return <ChibiStudio />;
}
