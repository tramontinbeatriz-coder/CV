/** WhatsApp Business da nós — para onde vai o "fale com a gente" do site. */
export const NOS_WHATSAPP = "51 99265-5251";
export const WHATSAPP_GREETING = "oi! vim pelo site da nós e queria conversar com vocês.";

/** Número que o site usa: o do painel (/admin/conteudo) ou, se vazio, o WhatsApp Business da nós. */
export function contactWhatsapp(c: { contact_whatsapp?: string }) {
  const value = c.contact_whatsapp?.trim();
  return value && !value.includes("[placeholder") ? value : NOS_WHATSAPP;
}

/** Link wa.me que abre uma conversa direto no WhatsApp, com uma mensagem já escrita. */
export function whatsappUrl(phone: string, text = WHATSAPP_GREETING) {
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
