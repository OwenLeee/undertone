"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="plain">
      <h1>Something went wrong</h1>
      <p>Starting again usually fixes it. Likes and chats from this visit are gone.</p>
      <button type="button" className="btn cream" onClick={reset}>
        Start again
      </button>
    </main>
  );
}
