import { CARD_SIZE } from "@/components/og/CardFrame";
import { shareImage } from "@/components/og/share-image";
import { SITE_NAME } from "@/lib/site";

export const size = CARD_SIZE;
export const contentType = "image/png";
export const alt = `Un resultado de práctica de la Parte 107 en ${SITE_NAME}`;

export default async function ShareImage({
  params,
}: {
  params: Promise<{ card: string }>;
}) {
  return shareImage((await params).card, "zh");
}
