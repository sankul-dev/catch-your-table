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
const VenueSearchPage = lazy(() => import("@/pages/venues/VenueSearchPage"));
const VenueDetailPage = lazy(() => import("@/pages/venues/VenueDetailPage"));
const PlaceDetailPage = lazy(() => import("@/pages/places/PlaceDetailPage"));
const CheckoutPage = lazy(() => import("@/pages/bookings/CheckoutPage"));
const MyBookingsPage = lazy(() => import("@/pages/bookings/MyBookingsPage"));
const BookingDetailPage = lazy(() => import("@/pages/bookings/BookingDetailPage"));
const OwnerDashboard = lazy(() => import("@/pages/owner/OwnerDashboard"));
const NewVenuePage = lazy(() => import("@/pages/owner/NewVenuePage"));
const VenueEditorPage = lazy(() => import("@/pages/owner/VenueEditorPage"));
const GamesPage = lazy(() => import("@/pages/games/GamesPage"));
const NewGamePage = lazy(() => import("@/pages/games/NewGamePage"));
const GameDetailPage = lazy(() => import("@/pages/games/GameDetailPage"));
const CoachesPage = lazy(() => import("@/pages/coaches/CoachesPage"));
const CoachDetailPage = lazy(() => import("@/pages/coaches/CoachDetailPage"));
const CoachJoinPage = lazy(() => import("@/pages/coaches/CoachJoinPage"));
const AdminPage = lazy(() => import("@/pages/admin/AdminPage"));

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
      { path: "venues", element: s(<VenueSearchPage />) },
      { path: "venues/:slug", element: s(<VenueDetailPage />) },
      { path: "places/:city/:slug", element: s(<PlaceDetailPage />) },
      { path: "checkout/:id", element: auth(<CheckoutPage />) },
      { path: "bookings", element: auth(<MyBookingsPage />) },
      { path: "bookings/:id", element: auth(<BookingDetailPage />) },
      { path: "owner", element: auth(<OwnerDashboard />, ["OWNER", "ADMIN"]) },
      { path: "owner/venues/new", element: auth(<NewVenuePage />, ["OWNER", "ADMIN"]) },
      { path: "owner/venues/:id", element: auth(<VenueEditorPage />, ["OWNER", "ADMIN"]) },
      { path: "games", element: s(<GamesPage />) },
      { path: "games/new", element: auth(<NewGamePage />) },
      { path: "games/:id", element: s(<GameDetailPage />) },
      { path: "coaches", element: s(<CoachesPage />) },
      { path: "coaches/join", element: auth(<CoachJoinPage />) },
      { path: "coaches/:slug", element: s(<CoachDetailPage />) },
      { path: "admin", element: auth(<AdminPage />, ["ADMIN"]) },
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
