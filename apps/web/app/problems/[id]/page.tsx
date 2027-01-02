import { ProblemDetail } from '../../../components/problems/problem-detail';

export default async function ProblemDetailPage({
  params,
}: PageProps<'/problems/[id]'>) {
  const { id } = await params;
  return <ProblemDetail key={id} id={id} />;
}
