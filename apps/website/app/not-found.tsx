import SiteLayout from "./(site)/layout";
import SiteNotFound from "./(site)/not-found";

export const dynamic = "force-static";

// Unmatched URLs skip the (site) route group. Reuse its layout only here,
// since notFound() inside a site route already has the surrounding layout.
export default function NotFound() {
  return (
    <SiteLayout>
      <SiteNotFound />
    </SiteLayout>
  );
}
