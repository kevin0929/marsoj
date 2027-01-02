import { ProblemBrowser } from '../../components/problems/problem-browser';

export default async function ProblemsPage({
  searchParams,
}: PageProps<'/problems'>) {
  return <ProblemBrowser params={await searchParams} />;
}
