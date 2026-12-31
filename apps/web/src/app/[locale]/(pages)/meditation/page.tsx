import { redirect } from "next/navigation";
import { getMeditationData } from "@/lib/meditation";
import { MeditationView } from "@/components/meditation/MeditationView";

export default async function MeditationPage(props: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await props.params;
  const data = await getMeditationData();

  if (!data) {
    redirect(`/${locale}/login`);
  }

  return <MeditationView data={data} />;
}
