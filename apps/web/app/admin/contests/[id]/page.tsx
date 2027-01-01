import { ContestEditor } from '../../../../components/admin/contest-editor';

export default async function EditContestPage({
  params,
}: PageProps<'/admin/contests/[id]'>) {
  const { id } = await params;
  return <ContestEditor key={id} contestCode={id} />;
}
