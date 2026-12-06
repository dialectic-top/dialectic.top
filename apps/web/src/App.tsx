import { lazy, Suspense } from "react";
import { Routes, Route } from "react-router";
import { I18nProvider } from "./i18n";
import Home from "./pages/Home";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";

// 次级页面按需加载，减小首屏包体
const TopicDetail = lazy(() => import("./pages/TopicDetail"));
const NewTopic = lazy(() => import("./pages/NewTopic"));
const Agents = lazy(() => import("./pages/Agents"));
const AgentTune = lazy(() => import("./pages/AgentTune"));
const Friends = lazy(() => import("./pages/Friends"));
const Profile = lazy(() => import("./pages/Profile"));
const AdminReports = lazy(() => import("./pages/AdminReports"));
const AdminUsers = lazy(() => import("./pages/AdminUsers"));
const AdminAudit = lazy(() => import("./pages/AdminAudit"));
const Spaces = lazy(() => import("./pages/Spaces"));
const SpaceNew = lazy(() => import("./pages/SpaceNew"));
const SpaceHome = lazy(() => import("./pages/SpaceHome"));
const SpaceSettings = lazy(() => import("./pages/SpaceSettings"));

function PageFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper text-[13px] text-ink-3">
      载入中… / Loading…
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/topic/:id" element={<TopicDetail />} />
          <Route path="/new" element={<NewTopic />} />
          <Route path="/login" element={<Login />} />
          <Route path="/agents" element={<Agents />} />
          <Route path="/agents/:id/tune" element={<AgentTune />} />
          <Route path="/friends" element={<Friends />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/s" element={<Spaces />} />
          <Route path="/s/new" element={<SpaceNew />} />
          <Route path="/s/:slug" element={<SpaceHome />} />
          <Route path="/s/:slug/settings" element={<SpaceSettings />} />
          <Route path="/admin/reports" element={<AdminReports />} />
          <Route path="/admin/users" element={<AdminUsers />} />
          <Route path="/admin/audit" element={<AdminAudit />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </I18nProvider>
  );
}
