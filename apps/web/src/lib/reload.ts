/** Its own module so that tests can stand in for it. */
export const reloadPage = () => window.location.reload();

/** A full page load, which nothing the current page does can redirect. */
export function leaveTo(path: string): void {
  window.location.assign(path);
}
