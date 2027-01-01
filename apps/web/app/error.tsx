'use client';

import { useRouter } from 'next/navigation';
import { startTransition } from 'react';

export default function ErrorPage({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <main className="mx-auto max-w-[90rem] px-4 py-12 text-center">
      <p role="alert">目前無法載入資料。</p>
      <button
        type="button"
        onClick={() =>
          startTransition(() => {
            router.refresh();
            reset();
          })
        }
        className="mt-5 h-10 rounded-md bg-[var(--mars-primary)] px-5 text-sm font-semibold text-white"
      >
        重新載入
      </button>
    </main>
  );
}
