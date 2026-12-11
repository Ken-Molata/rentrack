import { ErrorPage } from "@/components/ErrorPage";
import { RetryButton } from "./RetryButton";

export default async function TooMany({ searchParams }: { searchParams: Promise<{ retry?: string }> }) {
  const retry = Math.min(60, Math.max(1, Number((await searchParams).retry) || 30));
  return (
    <ErrorPage code="429" tone="yellow" icon="clock" title="Too many requests" action={<RetryButton seconds={retry} />}>
      You&apos;ve hit the limit of 100 actions per minute. Wait a moment and try again.
    </ErrorPage>
  );
}
