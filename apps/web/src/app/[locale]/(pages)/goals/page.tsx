import { redirect } from "next/navigation";
import { getGoalsPage } from "@/lib/goals_server";
import { GoalsView } from "@/components/goals/GoalsView";

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function GoalsPage(props: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ year?: string | string[]; user?: string | string[] }>;
}) {
  const [{ locale }, search] = await Promise.all([props.params, props.searchParams]);
  const year = first(search.year);
  const data = await getGoalsPage({
    year: year && /^\d{4}$/.test(year) ? Number(year) : undefined,
    ownerId: first(search.user),
  });

  if (!data) {
    redirect(`/${locale}/login`);
  }

  return <GoalsView data={data} />;
}
