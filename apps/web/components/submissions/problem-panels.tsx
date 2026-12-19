'use client';

import { useEffect, useRef, useState } from 'react';
import { CodeWorkbench } from './code-workbench';
import { ProblemStats } from './problem-stats';

interface Props {
  problemCode: string;
  allowedLanguages: string[];
  stats: {
    totalSubmissions: number;
    acceptedSubmissions: number;
    solvedUsers: number;
    acceptanceRate: number | null;
  } | null;
}

type Panel = 'submit' | 'stats';

export function ProblemPanels({ problemCode, allowedLanguages, stats }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState<Panel | null>(null);
  const [openedSubmit, setOpenedSubmit] = useState(false);
  const [initialLanguage, setInitialLanguage] = useState<string>();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (active && dialog && !dialog.open) dialog.showModal();
  }, [active]);

  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    if (search.get('editor') === '1') {
      const timer = window.setTimeout(() => {
        const requestedLanguage = search.get('language');
        if (requestedLanguage && allowedLanguages.includes(requestedLanguage)) {
          setInitialLanguage(requestedLanguage);
        }
        setOpenedSubmit(true);
        setActive('submit');
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [allowedLanguages]);

  function open(panel: Panel) {
    if (panel === 'submit') setOpenedSubmit(true);
    setActive(panel);
  }

  function close() {
    dialogRef.current?.close();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => open('submit')}
        className="inline-flex h-9 items-center rounded-md bg-[var(--mars-primary)] px-4 text-sm font-semibold text-white transition hover:brightness-110"
      >
        提交程式碼
      </button>
      <button
        type="button"
        onClick={() => open('stats')}
        className="inline-flex h-9 items-center rounded-md border border-[var(--mars-border)] bg-white px-4 text-sm font-semibold text-[var(--mars-text-primary)] transition hover:bg-[var(--mars-surface)]"
      >
        評測統計
      </button>
      <dialog
        ref={dialogRef}
        aria-label={active === 'submit' ? '提交程式碼' : '評測統計'}
        onClose={() => setActive(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        className={`mars-problem-dialog ${active === 'submit' ? 'mars-problem-dialog-wide' : ''}`}
      >
        <div className="p-4 md:p-5">
          <div className="mb-4 flex justify-end">
            <button
              type="button"
              onClick={close}
              className="rounded-md border border-[var(--mars-border)] px-4 py-2 text-sm font-medium hover:bg-[var(--mars-surface)]"
            >
              關閉視窗
            </button>
          </div>
          {openedSubmit && (
            <div hidden={active !== 'submit'}>
              <CodeWorkbench
                problemCode={problemCode}
                allowedLanguages={allowedLanguages}
                initialLanguage={initialLanguage}
                embedded
              />
            </div>
          )}
          {active === 'stats' && (
            <div>
              {stats ? (
                <ProblemStats {...stats} embedded />
              ) : (
                <p className="text-[var(--mars-text-secondary)]">
                  目前無法載入評測統計。
                </p>
              )}
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}
