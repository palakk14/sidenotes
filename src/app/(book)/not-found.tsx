import Link from "next/link";
import { PaperState } from "./ui";

export default function NotFound() {
  return (
    <PaperState message="This page couldn’t be found.">
      <Link href="/">Back to Side Notes</Link>
    </PaperState>
  );
}
