import SemaApp from "@/components/SemaApp";

export default function Home() {
  return (
    <SemaApp
      phone={process.env.NEXT_PUBLIC_SEMA_PHONE}
      whatsapp={process.env.NEXT_PUBLIC_SEMA_WHATSAPP}
      assistantId={process.env.VAPI_ASSISTANT_ID}
    />
  );
}
