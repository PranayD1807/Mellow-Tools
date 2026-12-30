import { useEffect } from "react";
import {
  createBrowserRouter,
  createRoutesFromElements,
  Route,
  RouterProvider,
} from "react-router-dom";

import { HelmetProvider } from "react-helmet-async";
import { Analytics } from "@vercel/analytics/react";
import { useSelector } from "react-redux";
import AppLayout from "./layout/AppLayout";
import Auth from "./pages/auth/Auth";
import Dashboard from "./pages/Dashboard";
import { RootState } from "./store/store";
import NotFound from "./pages/NotFound";
import TextTemplates from "./pages/text-template/TextTemplates";
import Notes from "./pages/note/Notes";
import Diary from "./pages/diary/Diary";
import CreateTextTemplate from "./pages/text-template/CreateTextTemplate";
import UpdateTextTemplate from "./pages/text-template/UpdateTextTemplate";
import UseTextTemplate from "./pages/text-template/UseTextTemplate";
import "./App.css";
import "./Scrollbar.css";
import JobTracker from "./pages/job-tracker/JobTracker";
import LandingPage from "./pages/landing/LandingPage";
import Bookmarks from "./pages/bookmarks/Bookmarks";
import Tags from "./pages/tags/Tags";
import UpdatePassword from "@/pages/auth/UpdatePassword";
import TwoFactorAuth from "./pages/auth/TwoFactorAuth";

import LoginBanner from "./components/LoginBanner";
import AdminPanel from "./pages/admin/AdminPanel";
import analyticsApi from "./api/modules/analytics.api";

interface PrivateRouteProps {
  // Expect a JSX element as a component
  component: JSX.Element;
  hideBanner?: boolean;
}

// Protected Route
const ProtectedRoute = ({ component, hideBanner = false }: PrivateRouteProps) => {
  // Check if the user is logged in
  const isLoggedIn = useSelector((state: RootState) => state.user.isLoggedIn);

  // Instead of redirecting, we render the component but show a login banner if not logged in
  return (
    <>
      {(!isLoggedIn && !hideBanner) && <LoginBanner />}
      {component}
    </>
  );
};

const DiarySessionGate = () => {
  const isLoggedIn = useSelector((state: RootState) => state.user.isLoggedIn);
  return isLoggedIn ? <Diary /> : null;
};

// router and routes
const router = createBrowserRouter(
  createRoutesFromElements(
    <Route path="/" element={<AppLayout />} errorElement={<NotFound />}>
      <Route
        path="dashboard"
        element={<ProtectedRoute component={<Dashboard />} />}
      />
      <Route index element={<LandingPage />} />
      <Route path="auth" element={<Auth />} />
      <Route
        path="update-password"
        element={<ProtectedRoute component={<UpdatePassword />} />}
      />
      <Route
        path="2fa"
        element={<ProtectedRoute component={<TwoFactorAuth />} />}
      />
      <Route path="text-templates">
        <Route
          index
          element={<ProtectedRoute component={<TextTemplates />} />}
        />

        <Route
          path="create"
          element={<ProtectedRoute component={<CreateTextTemplate />} />}
        />
        <Route
          path="update/:id"
          element={<ProtectedRoute component={<UpdateTextTemplate />} />}
        />
        <Route
          path=":id"
          element={<ProtectedRoute component={<UseTextTemplate />} />}
        />
      </Route>
      <Route path="notes" element={<ProtectedRoute component={<Notes />} />} />
      <Route path="diary" element={<ProtectedRoute component={<DiarySessionGate />} />} />
      <Route path="tags" element={<ProtectedRoute component={<Tags />} />} />
      <Route
        path="bookmarks"
        element={<ProtectedRoute component={<Bookmarks />} />}
      />
      <Route
        path="job-tracker"
        element={<ProtectedRoute component={<JobTracker />} />}
      />
      <Route
        path="admin"
        element={<ProtectedRoute component={<AdminPanel />} hideBanner={true} />}
      />
    </Route>
  )
);

const App = () => {
  useEffect(() => {
    return analyticsApi.startSessionTracking();
  }, []);

  return (
    <HelmetProvider>
      <RouterProvider router={router} />
      <Analytics />
    </HelmetProvider>
  );
};

export default App;
