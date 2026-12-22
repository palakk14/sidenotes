"use client";

import { Button, PaperState } from "./ui";

export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <PaperState error message="This page couldn’t load.">
      <Button onClick={() => retry()}>Try again</Button>
    </PaperState>
  );
}
