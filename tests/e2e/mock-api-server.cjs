const { Buffer } = require('node:buffer');
const http = require('node:http');
const { URL } = require('node:url');
const process = require('node:process');
const problems = [
  {
    _id: 'demo-1',
    problemCode: 'A101',
    title: '兩數相加',
    description: '讀入兩個整數，輸出總和。',
    inputDescription: '一行包含兩個整數 $a$ 與 $b$。',
    outputDescription: '輸出 $a+b$。',
    constraints: '$0 \\le a,b \\le 10^9$',
    notes: '',
    samples: [{ input: '2 3\n', output: '5\n' }],
    tags: ['入門'],
    difficulty: 'easy',
    timeLimitMs: 1000,
    memoryLimitKiB: 65536,
    allowedLanguages: ['c', 'cpp', 'python', 'java'],
    checkerType: 'token',
    status: 'published',
  },
  {
    _id: 'demo-2',
    problemCode: 'A102',
    title: '區間最大值',
    description: '找出區間中的最大值。',
    inputDescription: '輸入一組整數。',
    outputDescription: '輸出最大值。',
    constraints: '數量不超過 100000。',
    notes: '',
    samples: [{ input: '3\n1 4 2\n', output: '4\n' }],
    tags: ['陣列'],
    difficulty: 'medium',
    timeLimitMs: 1000,
    memoryLimitKiB: 65536,
    allowedLanguages: ['cpp', 'python'],
    checkerType: 'token',
    status: 'published',
  },
  {
    _id: 'demo-3',
    problemCode: 'A103',
    title: '最短路徑',
    description: '求起點到終點的最短距離。',
    inputDescription: '輸入圖的節點與邊。',
    outputDescription: '輸出最短距離。',
    constraints: '節點數不超過 1000。',
    notes: '',
    samples: [{ input: '2 1\n1 2 7\n', output: '7\n' }],
    tags: ['圖論'],
    difficulty: 'hard',
    timeLimitMs: 2000,
    memoryLimitKiB: 131072,
    allowedLanguages: ['cpp'],
    checkerType: 'token',
    status: 'hidden',
  },
];
let nextProblemId = 4;
const adminContests = [];
const demoSession = {
  accessToken: 'e2e-admin-token',
  user: {
    id: 'admin-1',
    username: 'admin',
    displayName: '管理員',
    role: 'admin',
  },
};
const demoSubmissions = [
  {
    _id: 'demo-sub-1',
    status: 'accepted',
    languageKey: 'cpp',
    languageVersion: '17',
    submittedAt: '2026-12-14T04:20:00.000Z',
    judgedAt: '2026-12-14T04:20:02.000Z',
    executionTimeMs: 12,
    memoryUsageKiB: 3520,
    sourceCode:
      '#include <iostream>\nint main() { int a,b; std::cin >> a >> b; std::cout << a+b; }\n',
    problemId: { problemCode: 'A101', title: '兩數相加' },
    testcaseResults: [
      {
        testcaseNumber: 1,
        status: 'accepted',
        executionTimeMs: 12,
        memoryUsageKiB: 3520,
      },
    ],
  },
  {
    _id: 'demo-sub-2',
    status: 'wrong_answer',
    languageKey: 'python',
    languageVersion: '3.11',
    submittedAt: '2026-12-14T03:55:00.000Z',
    judgedAt: '2026-12-14T03:55:02.000Z',
    executionTimeMs: 18,
    memoryUsageKiB: 9800,
    sourceCode: 'a, b = map(int, input().split())\nprint(a - b)\n',
    problemId: { problemCode: 'A101', title: '兩數相加' },
    testcaseResults: [
      {
        testcaseNumber: 1,
        status: 'wrong_answer',
        executionTimeMs: 18,
        memoryUsageKiB: 9800,
      },
    ],
  },
  {
    _id: 'demo-sub-3',
    status: 'accepted',
    languageKey: 'cpp',
    languageVersion: '17',
    submittedAt: '2026-12-13T10:40:00.000Z',
    judgedAt: '2026-12-13T10:40:03.000Z',
    executionTimeMs: 36,
    memoryUsageKiB: 4096,
    sourceCode:
      '#include <algorithm>\n#include <iostream>\nint main() { int n; std::cin >> n; int best=0,x; while(n--) { std::cin >> x; best=std::max(best,x); } std::cout << best; }\n',
    problemId: { problemCode: 'A102', title: '區間最大值' },
    testcaseResults: [
      {
        testcaseNumber: 1,
        status: 'accepted',
        executionTimeMs: 36,
        memoryUsageKiB: 4096,
      },
    ],
  },
];
const demoLanguages = [
  {
    key: 'c',
    displayName: 'C',
    judge0Id: 50,
    version: 'GCC 9.2',
    sourceExtension: 'c',
    enabled: true,
  },
  {
    key: 'cpp',
    displayName: 'C++',
    judge0Id: 54,
    version: 'GCC 9.2',
    sourceExtension: 'cpp',
    enabled: true,
  },
  {
    key: 'python',
    displayName: 'Python',
    judge0Id: 71,
    version: '3.8',
    sourceExtension: 'py',
    enabled: true,
  },
  {
    key: 'java',
    displayName: 'Java',
    judge0Id: 62,
    version: 'OpenJDK 13',
    sourceExtension: 'java',
    enabled: true,
  },
];

const server = http.createServer((request, response) => {
  response.setHeader('content-type', 'application/json; charset=utf-8');
  if (request.headers.origin) {
    response.setHeader('access-control-allow-origin', request.headers.origin);
    response.setHeader('access-control-allow-credentials', 'true');
    response.setHeader(
      'access-control-allow-headers',
      'authorization,content-type',
    );
    response.setHeader(
      'access-control-allow-methods',
      'GET,POST,PATCH,OPTIONS',
    );
  }
  if (request.method === 'OPTIONS') {
    response.statusCode = 204;
    response.end();
    return;
  }
  if (request.url === '/api/v1/health') {
    response.end(JSON.stringify({ status: 'ok' }));
    return;
  }
  if (
    /^\/api\/v1\/(problems|contests|assets)\b/.test(request.url ?? '') &&
    !request.headers.authorization
  ) {
    response.statusCode = 401;
    response.end(JSON.stringify({ statusCode: 401 }));
    return;
  }
  if (request.url === '/api/v1/assets/legacy') {
    response.setHeader('content-type', 'image/gif');
    response.end(Buffer.from('R0lGODlhAQABAAAAACwAAAAAAQABAAA=', 'base64'));
    return;
  }
  const demoContest = {
    contestCode: 'DEMO-2026',
    title: '演算法練習賽',
    description: '練習競賽流程與排行榜。',
    rules: '禁止共用程式碼。',
    startAt: new Date(Date.now() - 3_600_000).toISOString(),
    endAt: new Date(Date.now() + 3_600_000).toISOString(),
    status: 'running',
  };
  if (request.url === '/api/v1/contests' && request.method === 'GET') {
    response.end(
      JSON.stringify({ items: [demoContest], page: 1, pageSize: 20, total: 1 }),
    );
    return;
  }
  if (
    request.url === '/api/v1/contests/DEMO-2026' &&
    request.method === 'GET'
  ) {
    response.end(JSON.stringify(demoContest));
    return;
  }
  if (
    request.url === '/api/v1/contests/DEMO-2026/standings' &&
    request.method === 'GET'
  ) {
    response.end(
      JSON.stringify({
        items: [
          {
            rank: 1,
            userId: 'student001',
            username: 'student001',
            displayName: 'student001',
            solved: 2,
            penaltyMinutes: 48,
            problems: [
              {
                problemVersionId: 'demo-v1',
                wrongAttempts: 0,
                acceptedAtMinute: 12,
                firstSolve: true,
                pendingAttempts: 0,
              },
              {
                problemVersionId: 'demo-v2',
                wrongAttempts: 1,
                acceptedAtMinute: 16,
                firstSolve: true,
                pendingAttempts: 0,
              },
            ],
          },
          {
            rank: 2,
            userId: 'student002',
            username: 'student002',
            displayName: 'student002',
            solved: 1,
            penaltyMinutes: 34,
            problems: [
              {
                problemVersionId: 'demo-v1',
                wrongAttempts: 0,
                acceptedAtMinute: 34,
                firstSolve: false,
                pendingAttempts: 0,
              },
              {
                problemVersionId: 'demo-v2',
                wrongAttempts: 2,
                acceptedAtMinute: null,
                firstSolve: false,
                pendingAttempts: 1,
              },
            ],
          },
        ],
      }),
    );
    return;
  }
  if (
    request.url === '/api/v1/contests/DEMO-2026/problems' &&
    request.method === 'GET'
  ) {
    response.end(
      JSON.stringify([
        { ...problems[0], label: 'A' },
        { ...problems[1], label: 'B' },
      ]),
    );
    return;
  }
  if (request.url === '/api/v1/contests/DEMO-2026/participation') {
    response.end(JSON.stringify({ joined: true }));
    return;
  }
  if (
    request.url === '/api/v1/contests/DEMO-2026/join' &&
    request.method === 'POST'
  ) {
    response.end(JSON.stringify({ contestId: 'demo-contest-1', joined: true }));
    return;
  }
  if (request.url === '/api/v1/auth/refresh' && request.method === 'POST') {
    if (request.headers.cookie?.includes('marsoj_demo_session=1')) {
      response.end(JSON.stringify(demoSession));
    } else {
      response.statusCode = 401;
      response.end(JSON.stringify({ statusCode: 401 }));
    }
    return;
  }
  if (request.url === '/api/v1/auth/login' && request.method === 'POST') {
    response.setHeader(
      'set-cookie',
      'marsoj_demo_session=1; HttpOnly; SameSite=Lax; Path=/',
    );
    response.end(JSON.stringify(demoSession));
    return;
  }
  if (request.url === '/api/v1/auth/logout' && request.method === 'POST') {
    response.setHeader(
      'set-cookie',
      'marsoj_demo_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0',
    );
    response.statusCode = 204;
    response.end();
    return;
  }
  if (request.url === '/api/v1/admin/problems' && request.method === 'GET') {
    response.end(JSON.stringify(problems));
    return;
  }
  if (
    request.url?.startsWith('/api/v1/admin/users') &&
    request.method === 'GET'
  ) {
    response.end(
      JSON.stringify({
        items: [
          {
            _id: 'admin-1',
            id: 'admin-1',
            username: 'admin',
            displayName: '管理員',
            role: 'admin',
            status: 'active',
          },
        ],
        total: 1,
        page: 1,
        pageSize: 20,
      }),
    );
    return;
  }
  const adminContest =
    /^\/api\/v1\/admin\/contests(?:\/([A-Z0-9_-]+)(?:\/(publish|cancel))?)?(?:\?.*)?$/.exec(
      request.url ?? '',
    );
  if (adminContest) {
    const [, code, action] = adminContest;
    const existing = adminContests.find((item) => item.contestCode === code);
    if (code && !existing) {
      response.statusCode = 404;
      response.end(JSON.stringify({ message: '找不到競賽。' }));
      return;
    }
    if (request.method === 'GET') {
      response.end(
        JSON.stringify(
          existing ?? {
            items: adminContests.map((item) => ({
              ...item,
              problemCount: item.problems.length,
            })),
            total: adminContests.length,
          },
        ),
      );
      return;
    }
    if (action) {
      existing.status = action === 'publish' ? 'upcoming' : 'cancelled';
      response.end(JSON.stringify({ status: existing.status }));
      return;
    }
    let body = '';
    request.on('data', (chunk) => {
      body += chunk;
    });
    request.on('end', () => {
      const { problemCodes, ...input } = JSON.parse(body);
      const contest = existing ?? { status: 'draft', participantCount: 0 };
      Object.assign(contest, input);
      if (problemCodes)
        contest.problems = problemCodes.map((problemCode) => ({
          problemCode,
          title: problems.find((item) => item.problemCode === problemCode)
            ?.title,
        }));
      if (!existing) adminContests.push(contest);
      response.end(JSON.stringify({ contestCode: contest.contestCode }));
    });
    return;
  }
  if (
    request.url === '/api/v1/admin/system/overview' &&
    request.method === 'GET'
  ) {
    response.end(
      JSON.stringify({
        mongo: 'connected',
        pendingSubmissions: demoSubmissions.filter(
          (item) => item.status === 'pending',
        ).length,
        judgingSubmissions: 0,
        queue: {
          available: true,
          waiting: 0,
          active: 0,
          failed: 0,
          delayed: 0,
        },
        workerOnline: true,
      }),
    );
    return;
  }
  if (
    request.url?.startsWith('/api/v1/admin/audit-logs?') &&
    request.method === 'GET'
  ) {
    response.end(
      JSON.stringify({
        items: [
          {
            _id: 'audit-1',
            actorId: 'admin-1',
            action: 'problem.publish',
            target: 'A101',
            createdAt: '2026-12-14T05:00:00.000Z',
          },
          {
            _id: 'audit-2',
            actorId: 'admin-1',
            action: 'submission.rejudge',
            target: 'demo-sub-2',
            createdAt: '2026-12-14T05:10:00.000Z',
          },
        ],
        total: 2,
        page: 1,
        pageSize: 20,
      }),
    );
    return;
  }
  if (request.url === '/api/v1/admin/languages' && request.method === 'GET') {
    response.end(JSON.stringify(demoLanguages));
    return;
  }
  if (
    request.url?.startsWith('/api/v1/admin/submissions?') &&
    request.method === 'GET'
  ) {
    const params = new URL(request.url, 'http://127.0.0.1').searchParams;
    const page = Math.max(1, Number(params.get('page') || 1));
    const pageSize = Math.min(
      100,
      Math.max(1, Number(params.get('pageSize') || 20)),
    );
    const filtered = demoSubmissions.filter(
      (item) =>
        (!params.get('problemCode') ||
          item.problemId.problemCode ===
            params.get('problemCode')?.toUpperCase()) &&
        (!params.get('status') || item.status === params.get('status')) &&
        (!params.get('language') ||
          item.languageKey === params.get('language')),
    );
    response.end(
      JSON.stringify({
        items: filtered
          .slice((page - 1) * pageSize, page * pageSize)
          .map((item) => ({
            ...item,
            sourceCode: undefined,
            userId: { username: 'student001', displayName: 'Student 001' },
          })),
        page,
        pageSize,
        total: filtered.length,
      }),
    );
    return;
  }
  const adminSubmission =
    /^\/api\/v1\/admin\/submissions\/(demo-sub-\d+)$/.exec(request.url ?? '');
  if (adminSubmission && request.method === 'GET') {
    const submission = demoSubmissions.find(
      (item) => item._id === adminSubmission[1],
    );
    response.statusCode = submission ? 200 : 404;
    response.end(
      JSON.stringify(
        submission
          ? {
              ...submission,
              userId: { username: 'student001', displayName: 'Student 001' },
            }
          : { message: 'Submission not found.' },
      ),
    );
    return;
  }
  const adminRejudge =
    /^\/api\/v1\/admin\/submissions\/(demo-sub-\d+)\/rejudge$/.exec(
      request.url ?? '',
    );
  if (adminRejudge && request.method === 'POST') {
    const submission = demoSubmissions.find(
      (item) => item._id === adminRejudge[1],
    );
    if (submission) submission.status = 'pending';
    response.statusCode = submission ? 202 : 404;
    response.end(
      JSON.stringify(
        submission
          ? { id: submission._id, status: 'pending' }
          : { message: 'Not found' },
      ),
    );
    return;
  }
  const languageMatch = /^\/api\/v1\/admin\/languages\/([^/]+)$/.exec(
    request.url ?? '',
  );
  if (languageMatch && request.method === 'PATCH') {
    let body = '';
    request.on('data', (chunk) => {
      body += chunk;
    });
    request.on('end', () => {
      const language = demoLanguages.find(
        (item) => item.key === languageMatch[1],
      );
      if (language) Object.assign(language, JSON.parse(body));
      response.end(
        JSON.stringify(language ?? { message: 'Language not found.' }),
      );
    });
    return;
  }
  if (request.url === '/api/v1/admin/assets' && request.method === 'POST') {
    response.end(
      JSON.stringify({
        id: 'image-e2e',
        url: '/api/v1/assets/image-e2e',
        contentType: 'image/png',
        size: 68,
      }),
    );
    return;
  }
  if (request.url === '/api/v1/admin/problems' && request.method === 'POST') {
    let body = '';
    request.on('data', (chunk) => {
      body += chunk;
    });
    request.on('end', () => {
      const problem = {
        ...JSON.parse(body),
        _id: `demo-${nextProblemId++}`,
        status: 'draft',
      };
      problems.push(problem);
      response.end(JSON.stringify(problem));
    });
    return;
  }
  const adminProblem = /^\/api\/v1\/admin\/problems\/([^/]+)$/.exec(
    request.url ?? '',
  );
  if (adminProblem && request.method === 'GET') {
    const problem = problems.find((item) => item._id === adminProblem[1]);
    response.statusCode = problem ? 200 : 404;
    response.end(JSON.stringify(problem ?? { message: 'Problem not found.' }));
    return;
  }
  if (adminProblem && request.method === 'PATCH') {
    let body = '';
    request.on('data', (chunk) => {
      body += chunk;
    });
    request.on('end', () => {
      const problem = problems.find((item) => item._id === adminProblem[1]);
      if (!problem) {
        response.statusCode = 404;
        response.end(JSON.stringify({ message: 'Problem not found.' }));
        return;
      }
      Object.assign(problem, JSON.parse(body));
      response.end(JSON.stringify(problem));
    });
    return;
  }
  if (
    /^\/api\/v1\/admin\/problems\/[^/]+\/testcases$/.test(request.url ?? '') &&
    request.method === 'POST'
  ) {
    response.end(JSON.stringify({ files: 2 }));
    return;
  }
  if (request.url === '/api/v1/languages' && request.method === 'GET') {
    response.end(JSON.stringify(demoLanguages));
    return;
  }
  if (
    request.url?.startsWith('/api/v1/submissions/solved-problems?') &&
    request.method === 'GET'
  ) {
    const ids = new Set(
      new URL(request.url, 'http://127.0.0.1').searchParams
        .get('problemIds')
        ?.split(',') ?? [],
    );
    response.end(
      JSON.stringify({
        problemIds: problems
          .filter(
            (problem) =>
              ids.has(problem._id) &&
              demoSubmissions.some(
                (submission) =>
                  submission.problemId.problemCode === problem.problemCode &&
                  submission.status === 'accepted',
              ),
          )
          .map((problem) => problem._id),
      }),
    );
    return;
  }
  if (
    request.url?.startsWith('/api/v1/submissions?') &&
    request.method === 'GET'
  ) {
    const params = new URL(request.url, 'http://127.0.0.1').searchParams;
    const page = Math.max(1, Number(params.get('page') || 1));
    const pageSize = Math.min(
      100,
      Math.max(1, Number(params.get('pageSize') || 20)),
    );
    const filtered = demoSubmissions.filter(
      (item) =>
        (!params.get('problemCode') ||
          item.problemId.problemCode ===
            params.get('problemCode')?.toUpperCase()) &&
        (!params.get('status') || item.status === params.get('status')) &&
        (!params.get('language') ||
          item.languageKey === params.get('language')),
    );
    response.end(
      JSON.stringify({
        items: filtered.slice((page - 1) * pageSize, page * pageSize),
        page,
        pageSize,
        total: filtered.length,
      }),
    );
    return;
  }
  const demoSubmissionMatch = /^\/api\/v1\/submissions\/(demo-sub-\d+)$/.exec(
    request.url ?? '',
  );
  if (demoSubmissionMatch && request.method === 'GET') {
    const submission = demoSubmissions.find(
      (item) => item._id === demoSubmissionMatch[1],
    );
    response.statusCode = submission ? 200 : 404;
    response.end(
      JSON.stringify(submission ?? { message: 'Submission not found.' }),
    );
    return;
  }
  if (request.url === '/api/v1/submissions' && request.method === 'POST') {
    response.statusCode = 202;
    response.end(JSON.stringify({ id: 'submission-e2e', status: 'pending' }));
    return;
  }
  if (
    request.url === '/api/v1/submissions/submission-e2e' &&
    request.method === 'GET'
  ) {
    response.end(
      JSON.stringify({
        _id: 'submission-e2e',
        status: 'accepted',
        languageKey: 'cpp',
        languageVersion: '17',
        submittedAt: new Date().toISOString(),
        executionTimeMs: 5,
        memoryUsageKiB: 1024,
        testcaseResults: [
          { testcaseNumber: 1, status: 'accepted', executionTimeMs: 5 },
        ],
      }),
    );
    return;
  }
  if (
    /^\/api\/v1\/admin\/problems\/[^/]+\/publish$/.test(request.url ?? '') &&
    request.method === 'POST'
  ) {
    const id = request.url.split('/')[5];
    const problem = problems.find((item) => item._id === id);
    if (problem) problem.status = 'published';
    response.end(JSON.stringify({ status: 'published', publishedVersion: 1 }));
    return;
  }
  if (
    /^\/api\/v1\/admin\/problems\/[^/]+\/status$/.test(request.url ?? '') &&
    request.method === 'PATCH'
  ) {
    const id = request.url.split('/')[5];
    let body = '';
    request.on('data', (chunk) => {
      body += chunk;
    });
    request.on('end', () => {
      const problem = problems.find((item) => item._id === id);
      if (problem) problem.status = JSON.parse(body).status;
      response.end(
        JSON.stringify(problem ?? { message: 'Problem not found.' }),
      );
    });
    return;
  }
  if (
    request.url === '/api/v1/problems' ||
    request.url?.startsWith('/api/v1/problems?')
  ) {
    response.end(
      JSON.stringify({
        items: problems.filter((item) => item.status === 'published'),
        page: 1,
        pageSize: 20,
        total: problems.filter((item) => item.status === 'published').length,
      }),
    );
    return;
  }
  if (/^\/api\/v1\/problems\/A\d+\/stats$/.test(request.url ?? '')) {
    response.end(
      JSON.stringify({
        totalSubmissions: 24,
        acceptedSubmissions: 15,
        solvedUsers: 9,
        acceptanceRate: 62.5,
      }),
    );
    return;
  }
  const publicProblem = /^\/api\/v1\/problems\/(A\d+)$/.exec(request.url ?? '');
  if (publicProblem && request.method === 'GET') {
    const problem = problems.find(
      (item) =>
        item.problemCode === publicProblem[1] && item.status === 'published',
    );
    response.statusCode = problem ? 200 : 404;
    response.end(JSON.stringify(problem ?? { message: 'Problem not found.' }));
    return;
  }
  if (request.url === '/api/v1/problems/MATH-1') {
    response.end(
      JSON.stringify({
        problemCode: 'MATH-1',
        title: '公式測試',
        description:
          '$x^2$\n\n<img src=x onerror=alert(1)>\n\n[危險連結](javascript:alert(1))\n\n![舊圖片](http://127.0.0.1:3001/api/v1/assets/legacy)',
        inputDescription: '輸入 x',
        outputDescription: '輸出 x²',
        constraints: '1 ≤ x ≤ 10',
        samples: [{ input: '7 8\n', output: '15\n' }],
        tags: [],
        difficulty: 'easy',
        timeLimitMs: 1000,
        memoryLimitKiB: 65536,
        allowedLanguages: ['cpp'],
      }),
    );
    return;
  }
  if (request.url === '/api/v1/problems/MATH-1/stats') {
    response.end(
      JSON.stringify({
        totalSubmissions: 0,
        acceptedSubmissions: 0,
        solvedUsers: 0,
        acceptanceRate: null,
      }),
    );
    return;
  }
  response.statusCode = 404;
  response.end(JSON.stringify({ statusCode: 404, message: 'Not found.' }));
});

server.listen(Number(process.env.MOCK_API_PORT ?? 3101), '127.0.0.1');
