import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { canReadFeedback } from "@/lib/feedback-access";
import { feedbackCategories, isFeedbackCategory, type FeedbackCategory } from "@/lib/feedback";
import { getFeedback } from "@/lib/feedback-store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "用户反馈 · RFPAI",
  robots: { index: false, follow: false },
};

const dateFormat = new Intl.DateTimeFormat("zh-CN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Shanghai",
});

function inboxHref(category: FeedbackCategory | null, page = 1) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (page > 1) params.set("page", String(page));
  return "/admin/feedback" + (params.size ? "?" + params : "");
}

export default async function FeedbackInbox({
  searchParams,
}: { searchParams: { category?: string; page?: string } }) {
  if (!await canReadFeedback(headers().get("authorization"))) notFound();

  const category = isFeedbackCategory(searchParams.category) ? searchParams.category : null;
  const requestedPage = Number(searchParams.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage >= 1 && requestedPage <= 1_000_000 ? requestedPage : 1;
  const result = await getFeedback(category, page).catch(() => null);
  const links = [{ value: null, zh: "全部" }, ...feedbackCategories];
  const linkStyle = "rounded-full border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:border-slate-400 hover:bg-white";

  return (
    <main lang="zh-Hans" data-clarity-mask="true" className="mx-auto min-h-screen max-w-3xl px-4 pb-12 pt-10 sm:px-6">
      <a href="/" className="text-sm font-medium text-blue-800 hover:underline">返回 RFPAI</a>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-950">用户反馈</h1>
      <p className="mt-2 text-sm text-slate-600">按最新提交排序。时间为北京时间。</p>
      <nav aria-label="按反馈类型筛选" className="mt-6 flex flex-wrap gap-2 text-sm">
        {links.map(link => (
          <Link key={link.value ?? "all"} href={inboxHref(link.value)}
            aria-current={link.value === category ? "page" : undefined}
            className={link.value === category ? "rounded-full border border-slate-900 bg-slate-900 px-3 py-1.5 font-medium text-white" : linkStyle}>
            {link.zh}
          </Link>
        ))}
      </nav>
      {result === null ? (
        <p role="alert" className="mt-6 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-900">暂时无法读取留言，请刷新重试。</p>
      ) : result.entries.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">这里还没有留言。</p>
      ) : (
        <ol className="mt-6 space-y-3">
          {result.entries.map(entry => (
            <li key={entry.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="rounded-full bg-blue-50 px-2.5 py-1 font-medium text-blue-950">
                  {feedbackCategories.find(option => option.value === entry.category)?.zh}
                </span>
                <time dateTime={entry.createdAt} className="text-slate-600">{dateFormat.format(new Date(entry.createdAt))}</time>
              </div>
              <p lang={entry.language === "zh" ? "zh-Hans" : "en"} className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-950">{entry.message}</p>
              <p className="mt-3 break-all text-xs text-slate-600"><span className="font-medium">来源页面</span> {entry.page}</p>
            </li>
          ))}
        </ol>
      )}
      {(page > 1 || result?.hasMore) && (
        <nav aria-label="留言分页" className="mt-5 flex items-center gap-3 text-sm">
          {page > 1 && <Link href={inboxHref(category, page - 1)} className={linkStyle}>上一页</Link>}
          <span className="text-slate-600">第 {page} 页</span>
          {result?.hasMore && <Link href={inboxHref(category, page + 1)} className={linkStyle}>下一页</Link>}
        </nav>
      )}
    </main>
  );
}
