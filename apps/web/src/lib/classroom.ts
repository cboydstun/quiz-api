/**
 * Whether this visitor came from Google Classroom. Teachers assign the quiz to
 * students who may be minors, so those visits are shown no affiliate offers.
 *
 * Best effort: a visit that arrives without a referrer is not recognised.
 */
const HOSTS = [
  "classroom.google.com",
  // The Android app: links opened from it carry an android-app:// referrer.
  "com.google.android.apps.classroom",
];
const KEY = "classroom-visit-until";
/** The privacy policy states this period. */
const REMEMBER_MS = 24 * 60 * 60 * 1000;

function referredByClassroom(): boolean {
  try {
    return HOSTS.includes(new URL(document.referrer).hostname);
  } catch {
    // An empty referrer is not a URL.
    return false;
  }
}

/**
 * Call on landing: signing in with Google replaces the referrer. Kept in
 * localStorage because sessionStorage does not reach a link opened in a new tab.
 */
export function rememberClassroomVisit(): void {
  if (!referredByClassroom()) return;
  try {
    localStorage.setItem(KEY, String(Date.now() + REMEMBER_MS));
  } catch {
    // Storage is blocked. The referrer still covers this page load.
  }
}

export function isClassroomVisit(): boolean {
  if (referredByClassroom()) return true;
  try {
    return Date.now() < Number(localStorage.getItem(KEY));
  } catch {
    return false;
  }
}
