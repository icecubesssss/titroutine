import { redirect } from "next/navigation";
import { getHealthData } from "@/lib/health_server";
import { HealthView } from "@/components/health/HealthView";

export default async function HealthPage(props: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await props.params;
  const data = await getHealthData();

  if (!data) {
    redirect(`/${locale}/login`);
  }

  return <HealthView data={data} />;
}
