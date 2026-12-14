import { Suspense } from "react";

/**
 * Admin pages read the session (cookies) before anything else. Rendering them inside
 * their own Suspense keeps navigations and post-action refreshes instant: the skeleton
 * shows at once and the page streams in.
 */
export function streamed<P extends object>(Page: (props: P) => Promise<React.ReactNode>) {
  return function StreamedPage(props: P) {
    return (
      <Suspense fallback={<AdminSkeleton />}>
        <Page {...props} />
      </Suspense>
    );
  };
}

export function AdminSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="skeleton h-10 w-60 rounded-full" />
      <div className="skeleton h-96 rounded-3xl" />
    </div>
  );
}
