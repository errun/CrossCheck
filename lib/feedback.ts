export const feedbackCategories = [
  { value: "problem", zh: "功能出错", en: "Something broke" },
  { value: "difficulty", zh: "使用困难", en: "I got stuck" },
  { value: "suggestion", zh: "功能建议", en: "Feature suggestion" },
] as const;

export type FeedbackCategory = (typeof feedbackCategories)[number]["value"];
export type FeedbackLanguage = "zh" | "en";

export const feedbackMessageLimit = 1000;

export function isFeedbackCategory(value: unknown): value is FeedbackCategory {
  return feedbackCategories.some(category => category.value === value);
}

export interface FeedbackDraft {
  id: string;
  category: FeedbackCategory;
  message: string;
  page: string;
  language: FeedbackLanguage;
}

export interface FeedbackEntry extends FeedbackDraft {
  createdAt: string;
}
