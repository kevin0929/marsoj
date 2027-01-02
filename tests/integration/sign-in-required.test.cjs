const { expect, test } = require('@jest/globals');
const {
  AccessTokenGuard,
} = require('../../apps/api/dist/auth/access-token.guard');
const contests = require('../../apps/api/dist/contests/contests.controller');
const problems = require('../../apps/api/dist/problems/problems.controller');
const submissions = require('../../apps/api/dist/submissions/submissions.controller');

test.each([
  problems.ProblemsController,
  problems.AssetsController,
  submissions.ProblemStatisticsController,
  contests.ContestsController,
])('%p is closed to visitors', (controller) => {
  expect(Reflect.getMetadata('__guards__', controller)).toContain(
    AccessTokenGuard,
  );
});
