import { clearExam } from "./exam-session";
import { clearAllPendingRuns } from "./pending-run";
import { clearTrailSession } from "./trail-session";

/** What somebody left unfinished in this tab is theirs, not the next person's. */
export function forgetRuns(): void {
  clearAllPendingRuns();
  clearExam();
  clearTrailSession();
}
