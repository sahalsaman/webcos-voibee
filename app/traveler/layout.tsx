export const dynamic = "force-dynamic";
import { Suspense } from "react";
import { requireRole } from "@/lib/session";
import { Navbar } from "@/components/site/navbar";
import { Footer } from "@/components/site/footer";

/** Profile, My Bookings and Wishlist use the public site layout and theme (navbar, footer, mobile tab bar). */
export default async function TravelerLayout({ children }: { children: React.ReactNode }) {
  await requireRole(["traveler"]);
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-28 sm:px-6 sm:py-10 md:pb-10 lg:px-8">{children}</main>
      <Suspense fallback={null}>
        <Footer />
      </Suspense>
    </div>
  );
}
