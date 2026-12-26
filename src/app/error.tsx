"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="message-page">
      <h1>This page didn&rsquo;t load</h1>
      <p className="muted">
        The server couldn&rsquo;t be reached or had a problem. Your saved documents aren&rsquo;t affected.
      </p>
      <button className="button primary" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
