import { lazy, Suspense } from "react";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { ErrorPage } from "@/components/ErrorPage";
import { Layout } from "@/components/Layout";
import { RequireAuth } from "@/components/RequireAuth";
import { PageLoader } from "@/components/ui";
import HomePage from "@/pages/HomePage";

const LoginPage = lazy(() => import("@/pages/auth/LoginPage"));
const RegisterPage = lazy(() => import("@/pages/auth/RegisterPage"));
const ForgotPasswordPage = lazy(() => import("@/pages/auth/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("@/pages/auth/ResetPasswordPage"));
const AccountPage = lazy(() => import("@/pages/AccountPage"));
const AboutPage = lazy(() => import("@/pages/info/AboutPage"));
const ContactPage = lazy(() => import("@/pages/info/ContactPage"));
const FaqPage = lazy(() => import("@/pages/info/FaqPage"));
const ListYourVenuePage = lazy(() => import("@/pages/info/ListYourVenuePage"));
const TermsPage = lazy(() => import("@/pages/info/legal").then((m) => ({ default: m.TermsPage })));
const PrivacyPage = lazy(() => import("@/pages/info/legal").then((m) => ({ default: m.PrivacyPage })));
const RefundPolicyPage = lazy(() => import("@/pages/info/legal").then((m) => ({ default: m.RefundPolicyPage })));
const NotFoundPage = lazy(() => import("@/pages/NotFoundPage"));

const s = (el: React.ReactNode) => <Suspense fallback={<PageLoader />}>{el}</Suspense>;
const auth = (el: React.ReactNode, roles?: ("PLAYER" | "OWNER" | "ADMIN")[]) => s(<RequireAuth roles={roles}>{el}</RequireAuth>);

const router = createBrowserRouter([
  {
    path: "/",
    element: <Layout />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "login", element: s(<LoginPage />) },
      { path: "register", element: s(<RegisterPage />) },
      { path: "forgot-password", element: s(<ForgotPasswordPage />) },
      { path: "reset-password", element: s(<ResetPasswordPage />) },
      { path: "account", element: auth(<AccountPage />) },
      { path: "about", element: s(<AboutPage />) },
      { path: "contact", element: s(<ContactPage />) },
      { path: "faq", element: s(<FaqPage />) },
      { path: "list-your-venue", element: s(<ListYourVenuePage />) },
      { path: "terms", element: s(<TermsPage />) },
      { path: "privacy", element: s(<PrivacyPage />) },
      { path: "refund-policy", element: s(<RefundPolicyPage />) },
      { path: "*", element: s(<NotFoundPage />) },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
