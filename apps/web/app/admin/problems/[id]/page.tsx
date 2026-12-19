import { ProblemEditor } from '../../../../components/admin/problem-editor';

export default async function EditProblemPage({
  params,
}: PageProps<'/admin/problems/[id]'>) {
  const { id } = await params;
  return <ProblemEditor problemId={id} />;
}
