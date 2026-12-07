import FeedbackButton from "@/components/FeedbackButton";
import ReservationBoard from "@/components/ReservationBoard";
import { EQUIPMENT } from "@/lib/equipment";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
      <header className="mb-8">
        <h1 className="text-2xl font-bold">備品予約</h1>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          社内の共用備品を予約できます。備品を選んで、期間と氏名を入力してください。
        </p>
      </header>
      <ReservationBoard equipment={EQUIPMENT} />
      <FeedbackButton />
    </main>
  );
}
