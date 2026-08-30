import { Routes, Route } from "react-router";
import { I18nProvider } from "./i18n";
import Home from "./pages/Home";
import TopicDetail from "./pages/TopicDetail";
import NewTopic from "./pages/NewTopic";
import Login from "./pages/Login";
import Agents from "./pages/Agents";
import Chat from "./pages/Chat";
import Friends from "./pages/Friends";
import Profile from "./pages/Profile";
import NotFound from "./pages/NotFound";

export default function App() {
  return (
    <I18nProvider>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/topic/:id" element={<TopicDetail />} />
        <Route path="/new" element={<NewTopic />} />
        <Route path="/login" element={<Login />} />
        <Route path="/agents" element={<Agents />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/friends" element={<Friends />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </I18nProvider>
  );
}
