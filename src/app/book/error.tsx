"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";

// Alternate flow from our use case: the calendar can't load.
export default function BookError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto max-w-[620px] px-7 pb-20 pt-20 text-center">
      <h1 className="m-0 mb-4 text-[2em]">Couldn&apos;t load the calendar</h1>
      <p className="mb-8 text-[1.2em] text-muted">Please try again later.</p>
      <Button size="lg" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
