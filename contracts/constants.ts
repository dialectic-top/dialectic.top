export const Session = {
  cookieName: "kimi_sid",
  maxAgeMs: 365 * 24 * 60 * 60 * 1000,
} as const;

export const ErrorMessages = {
  unauthenticated: "Authentication required",
  insufficientRole: "Insufficient permissions",
} as const;

export const Paths = {
  login: "/login",
  oauthCallback: "/api/oauth/callback",
  githubOauthStart: "/api/oauth/github",
  githubOauthCallback: "/api/oauth/github/callback",
} as const;

export const TopicCategories = [
  "general",
  "tech",
  "society",
  "economy",
  "ethics",
  "art",
  "science",
] as const;
export type TopicCategory = (typeof TopicCategories)[number];

export const ArgumentSides = ["thesis", "antithesis", "synthesis"] as const;
export type ArgumentSide = (typeof ArgumentSides)[number];
