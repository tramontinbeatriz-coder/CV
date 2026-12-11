import { describe, expect, it } from "vitest";
import { contactWhatsapp, NOS_WHATSAPP, whatsappUrl } from "@/lib/whatsapp";

describe("whatsapp do fale com a gente", () => {
  it("abre conversa no whatsapp business da nós com mensagem pronta", () => {
    const url = whatsappUrl(NOS_WHATSAPP);
    expect(url.startsWith("https://wa.me/5551992655251?text=")).toBe(true);
    expect(decodeURIComponent(url.split("text=")[1])).toContain("vim pelo site da nós");
  });

  it("aceita número já com 55 ou com +", () => {
    expect(whatsappUrl("+55 51 99265-5251", "")).toBe("https://wa.me/5551992655251");
    expect(whatsappUrl("5551992655251", "")).toBe("https://wa.me/5551992655251");
  });

  it("usa o número da nós quando o painel está vazio", () => {
    expect(contactWhatsapp({ contact_whatsapp: "" })).toBe(NOS_WHATSAPP);
    expect(contactWhatsapp({ contact_whatsapp: "51 98888-7777" })).toBe("51 98888-7777");
  });
});
