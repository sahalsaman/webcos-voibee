import { notFound, redirect } from "next/navigation";

/**
 * Replaced: a package's activities are now its own included and add-on activities,
 * chosen in the booking popup and priced on the server. Old links go back to the review.
 */
export default async function BookingActivitiesPage({ searchParams }: { searchParams: Promise<{ package?: string }> }) {
  const slug = (await searchParams).package;
  if (!slug) notFound();
  redirect(`/booking-review?package=${encodeURIComponent(slug)}`);
}
