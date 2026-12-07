import QuestionsForm from "./QuestionsForm";

export default async function QuestionsPage({ params }) {
  const { shop } = await params;

  return (
    <main className="min-h-screen bg-indigo-50 px-4 py-10">
      <div className="mx-auto max-w-2xl">
        <a href={`/${encodeURIComponent(shop)}/admin`} className="font-semibold text-indigo-800">
          ← Shop Admin
        </a>
        <section className="mt-4 rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-3xl font-bold text-gray-950">Ask DayTello</h1>
          <p className="mt-2 text-gray-700">Get help with your shop or send a question to DayTello Support.</p>
          <QuestionsForm shop={shop} />
        </section>
      </div>
    </main>
  );
}
