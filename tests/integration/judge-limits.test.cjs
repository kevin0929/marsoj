const { Response } = globalThis;
const { Buffer } = require('node:buffer');
const process = require('node:process');
const {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest: jestApi,
  test,
} = require('@jest/globals');
const {
  findJudgeLimitViolation,
  getJudgeLimits,
} = require('../../packages/validation/index.cjs');
const {
  Judge0Adapter,
} = require('../../apps/judge-worker/dist/judge0.adapter');

const {
  ProgramRunner,
} = require('../../apps/judge-worker/dist/program-runner');

afterEach(() => jestApi.restoreAllMocks());

test('judge limits accept a problem at the limit and reject one above it', () => {
  const limits = getJudgeLimits({
    JUDGE0_MAX_CPU_TIME_SECONDS: '30',
    JUDGE0_MAX_WALL_TIME_SECONDS: '60',
    JUDGE0_MAX_MEMORY_KIB: '262144',
  });
  const atLimit = { timeLimitMs: 30_000, memoryLimitKiB: 262_144 };
  expect(findJudgeLimitViolation(atLimit, limits)).toBeNull();
  expect(
    findJudgeLimitViolation({ ...atLimit, timeLimitMs: 30_001 }, limits),
  ).toContain('30001 ms');
  expect(
    findJudgeLimitViolation({ ...atLimit, memoryLimitKiB: 262_145 }, limits),
  ).toContain('262145 KiB');
  expect(() => getJudgeLimits({ JUDGE0_MAX_MEMORY_KIB: 'lots' })).toThrow(
    'JUDGE0_MAX_MEMORY_KIB',
  );
});

test('the worker refuses a problem above the limits before calling Judge0', async () => {
  const fetchMock = jestApi.spyOn(globalThis, 'fetch');
  const previous = process.env.JUDGE0_API_URL;
  process.env.JUDGE0_API_URL = 'http://judge0.test';
  try {
    await expect(
      new Judge0Adapter().execute({
        sourceCode: '',
        stdin: Buffer.alloc(0),
        languageId: 54,
        timeLimitMs: 3_600_001,
        memoryLimitKiB: 1024,
      }),
    ).rejects.toThrow('超過評測上限');
    expect(fetchMock).not.toHaveBeenCalled();
  } finally {
    if (previous === undefined) delete process.env.JUDGE0_API_URL;
    else process.env.JUDGE0_API_URL = previous;
  }
});

describe('compiling once for all testcases', () => {
  const previous = process.env.JUDGE0_API_URL;
  const encode = (value) => Buffer.from(value).toString('base64');
  const cpp = {
    source_file: 'main.cpp',
    compile_cmd: 'g++ %s main.cpp',
    run_cmd: './a.out',
  };
  const elf = Buffer.from('\x7fELF binary', 'latin1');

  beforeEach(() => {
    process.env.JUDGE0_API_URL = 'http://judge0.test';
  });
  afterEach(() => {
    if (previous === undefined) delete process.env.JUDGE0_API_URL;
    else process.env.JUDGE0_API_URL = previous;
  });

  function mockJudge0(language, result, createStatus = 201) {
    const bodies = [];
    jestApi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      if (url.includes('/languages/'))
        return Promise.resolve(Response.json(language));
      if (init?.method === 'POST') {
        bodies.push(JSON.parse(init.body));
        return Promise.resolve(
          Response.json({ token: 't' }, { status: createStatus }),
        );
      }
      return Promise.resolve(Response.json(result));
    });
    return bodies;
  }

  test('reuses the binary instead of sending the source again', async () => {
    const bodies = mockJudge0(cpp, {
      status: { id: 3, description: 'Accepted' },
      stdout: encode(elf.toString('base64')),
    });
    const adapter = new Judge0Adapter();
    const program = await adapter.compile('int main(){}', 54);
    await adapter.execute({
      sourceCode: 'int main(){}',
      stdin: Buffer.from('1'),
      languageId: 54,
      timeLimitMs: 1000,
      memoryLimitKiB: 65_536,
      program,
    });
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toMatchObject({ language_id: 89, cpu_time_limit: 1 });
    expect(bodies[1]).not.toHaveProperty('source_code');
    const files = Buffer.from(bodies[1].additional_files, 'base64');
    expect(files.includes(elf)).toBe(true);
  });

  test('reports a compilation error', async () => {
    mockJudge0(cpp, { status: { id: 6, description: 'Compilation Error' } });
    await expect(new Judge0Adapter().compile('x', 54)).resolves.toMatchObject({
      status: 'compilation_error',
    });
  });

  test('falls back when the language or Judge0 cannot do it', async () => {
    const bodies = mockJudge0({ source_file: 'script.py', compile_cmd: null });
    await expect(new Judge0Adapter().compile('', 71)).resolves.toBeNull();
    expect(bodies).toHaveLength(0);
    jestApi.restoreAllMocks();
    mockJudge0(cpp, {}, 422);
    await expect(new Judge0Adapter().compile('', 54)).resolves.toBeNull();
    jestApi.restoreAllMocks();
    mockJudge0(cpp, {
      status: { id: 8, description: 'Runtime Error (SIGXFSZ)' },
    });
    await expect(new Judge0Adapter().compile('', 54)).resolves.toBeNull();
  });

  const limits = { timeLimitMs: 1000, memoryLimitKiB: 65_536 };
  const request = { sourceCode: 'int main(){}', languageId: 54, ...limits };
  const inputs = ['1', '2', '3'].map((value) => Buffer.from(value));
  const batchOutput = (times, outputs) =>
    Buffer.concat([
      Buffer.from(times.map((time) => `T ${time} 0.000\n`).join('')),
      ...(outputs
        ? [
            Buffer.from(
              `E\n${outputs.map((value) => `${value.length}\n`).join('')}${outputs.join('')}`,
            ),
          ]
        : []),
    ]).toString('base64');

  test('runs several testcases in one sandbox under a single time limit', async () => {
    const bodies = mockJudge0(cpp, {
      status: { id: 3, description: 'Accepted' },
      stdout: batchOutput(['0.010', '0.020', '0.030'], ['a\n', '', 'E\nT 1']),
    });
    const adapter = new Judge0Adapter();
    jestApi.spyOn(adapter, 'compile').mockResolvedValue({
      binary: elf,
      runCommand: './a.out',
    });
    const runner = new ProgramRunner(adapter, request, 3);
    const { results, runAloneOffset } = await runner.runBatch(inputs);
    expect(results.map((result) => result.stdout.toString())).toEqual([
      'a\n',
      '',
      'E\nT 1',
    ]);
    expect(results.map((result) => result.executionTimeMs)).toEqual([
      10, 20, 30,
    ]);
    expect(runAloneOffset).toBeUndefined();
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ cpu_time_limit: 1, cpu_extra_time: 0 });
  });

  test('isolates the testcase that stopped the batch', async () => {
    mockJudge0(cpp, {
      status: { id: 3, description: 'Accepted' },
      stdout: batchOutput(['0.010'], ['a']),
    });
    const adapter = new Judge0Adapter();
    jestApi.spyOn(adapter, 'compile').mockResolvedValue({
      binary: elf,
      runCommand: './a.out',
    });
    const runner = new ProgramRunner(adapter, request, 3);
    await expect(runner.runBatch(inputs)).resolves.toMatchObject({
      results: [{ status: 'accepted' }],
      runAloneOffset: 1,
    });
  });

  test('never trusts sandbox timings when the batch exceeds the limit', async () => {
    mockJudge0(cpp, {
      status: { id: 5, description: 'Time Limit Exceeded' },
      stdout: batchOutput(['0.001', '0.001', '0.001'], ['a', 'b', 'c']),
    });
    const adapter = new Judge0Adapter();
    jestApi.spyOn(adapter, 'compile').mockResolvedValue({
      binary: elf,
      runCommand: './a.out',
    });
    const runner = new ProgramRunner(adapter, request, 3);
    const { results } = await runner.runBatch(inputs);
    expect(results).toEqual([]);
    expect(runner.batchSize).toBe(2);
  });
});
