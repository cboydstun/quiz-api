/**
 * Pages where a click does something to an account. Another site must not be
 * able to lay one, unseen, under a button of its own. The study pages are left
 * out on purpose: a teacher may embed those.
 */
const ACCOUNT_PAGES =
  "/:locale(es)?/:page(login|register|profile|management|forgot-password|reset-password)/:rest*";

/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      {
        source: ACCOUNT_PAGES,
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          // For browsers that predate the line above.
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        // Google mark on the "Sign in with Google" button (login page).
        protocol: "https",
        hostname: "www.gstatic.com",
        pathname: "/firebasejs/**",
      },
    ],
  },
};

export default nextConfig;
