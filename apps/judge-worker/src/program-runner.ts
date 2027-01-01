import {
  type CompiledProgram,
  type Judge0Adapter,
  type Judge0Result,
  type JudgeRequest,
} from './judge0.adapter';

const MAX_BATCH_CASES = 32;
const MIN_CASE_BUDGET_MS = 30;

/** Runs one submission against many inputs with as few sandboxes as possible. */
export class ProgramRunner {
  /** How many cases to try in one sandbox. 1 means batching is off. */
  batchSize: number;
  private program?: CompiledProgram;
  private compileFailure?: Judge0Result;
  private compileTried = false;

  constructor(
    private readonly adapter: Judge0Adapter,
    private readonly request: Omit<JudgeRequest, 'stdin' | 'program'>,
    private readonly caseCount: number,
  ) {
    this.batchSize = Math.max(
      1,
      Math.min(
        MAX_BATCH_CASES,
        caseCount,
        Math.floor(request.timeLimitMs / MIN_CASE_BUDGET_MS),
      ),
    );
  }

  /**
   * Returns results for the leading cases that ran cleanly. The whole batch
   * gets the time limit of a single case, so every returned case is within it.
   * `runAloneOffset` marks a case that needs a sandbox of its own.
   */
  async runBatch(stdins: Buffer[]): Promise<{
    results: Judge0Result[];
    runAloneOffset?: number;
  }> {
    await this.compileOnce();
    if (this.compileFailure) {
      this.batchSize = 1;
      return { results: [] };
    }
    const batch = await this.adapter.executeBatch({
      ...this.request,
      stdins,
      program: this.program,
    });
    if (!batch) {
      this.batchSize = 1;
      return { results: [] };
    }
    if (batch.compileFailure) {
      this.compileFailure = batch.compileFailure;
      this.batchSize = 1;
      return { results: [] };
    }
    if (batch.results) {
      const { results } = batch;
      return results.length < stdins.length
        ? { results, runAloneOffset: results.length }
        : { results };
    }
    // Out of time. Retry with the cases that finished, and if they were quick
    // then the next one is slow by itself.
    this.batchSize = Math.max(
      1,
      Math.min(batch.casesWithinLimit, stdins.length - 1),
    );
    return batch.finishedMs < this.request.timeLimitMs / 2
      ? { results: [], runAloneOffset: batch.casesWithinLimit }
      : { results: [] };
  }

  async runOne(stdin: Buffer): Promise<Judge0Result> {
    if (this.caseCount > 1) await this.compileOnce();
    return (
      this.compileFailure ??
      this.adapter.execute({ ...this.request, stdin, program: this.program })
    );
  }

  private async compileOnce() {
    if (this.compileTried) return;
    this.compileTried = true;
    const compiled = await this.adapter.compile(
      this.request.sourceCode,
      this.request.languageId,
    );
    if (compiled && 'status' in compiled) this.compileFailure = compiled;
    else if (compiled) this.program = compiled;
  }
}
