/**
 * Whether this visit came from Google Classroom. Teachers assign the quiz to
 * students who may be minors, so those visits are shown no affiliate offers.
 *
 * Best effort: a visit that arrives without a referrer is not recognised.
 */
const HOST = "classroom.google.com";
const KEY = "classroom-visit";

function referredByClassroom(): boolean {
  try {
    return new URL(document.referrer).hostname === HOST;
  } catch {
    // An empty referrer is not a URL.
    return false;
  }
}

/** Call on landing: signing in with Google replaces the referrer. */
export function rememberClassroomVisit(): void {
  if (!referredByClassroom()) return;
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    // Storage is blocked. The referrer still covers this page load.
  }
}

export function isClassroomVisit(): boolean {
  if (referredByClassroom()) return true;
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
