import { redirect } from "next/navigation";
import { getSosData } from "@/lib/sos_server";
import { SosView } from "@/components/sos/SosView";

export default async function SosPage(props: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await props.params;
  const data = await getSosData();

  if (!data) {
    redirect(`/${locale}/login`);
  }

  return <SosView data={data} />;
}
