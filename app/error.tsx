"use client";
import { ErrorPage } from "@/components/ErrorPage";
import { refId } from "@/lib/ref-id";

export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <ErrorPage code="500" tone="red" icon="warn" title="Something went wrong"
      action={<button className="btn btn-primary btn-sm" type="button" onClick={reset}>Try again</button>}>
      It&apos;s on our side. Your data is safe. Reference ID: {refId(error.digest)}.
    </ErrorPage>
  );
}
