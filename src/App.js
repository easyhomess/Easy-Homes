import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext'
import './index.css'
import MainLayout from './layouts/MainLayout';
import PlainLayout from './layouts/PlainLayout';
import { trackPageView } from './utils/analytics';
import { captureGoogleAdsAttributionFromLocation } from './utils/googleAdsAttribution';
import KalpavrukshaExperimentPage from './pages/KalpavrukshaExperiment';
import KalpavrukshaDirectDownload from './pages/KalpavrukshaDirectDownload';

const SearchResults = lazy(() => import('./pages/SearchProperties'));
const Favourites = lazy(() => import('./pages/Favourites'));
const Login = lazy(() => import('./pages/Login'));
const Signup = lazy(() => import('./pages/Signup'));
const Otp = lazy(() => import('./pages/Otp'));
const ForgotPassword = lazy(() => import('./pages/ForgetPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const PropertyDetails = lazy(() => import('./pages/Propertydetails'));
const Compare = lazy(() => import('./pages/Compare'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const KalpavrukshaV2Page = lazy(() => import('./pages/KalpavrukshaV2'));
const ThankYouPage = lazy(() => import('./pages/ThankYouPage'));
const AdminPanel = lazy(() => import('./pages/AdminPanel'));
const About = lazy(() => import('./pages/About'));
const Contact = lazy(() => import('./pages/Contact'));

function RouteFallback() {
  return <div className="min-h-screen bg-white" aria-hidden="true" />;
}

function withSuspense(element) {
  return <Suspense fallback={<RouteFallback />}>{element}</Suspense>;
}

function KalpavrukshaTypoRedirect() {
  const location = useLocation();
  const pathSuffix = location.pathname.replace(/^\/kalpavruskha/i, '') || '/';

  return (
    <Navigate
      to={`/kalpavruksha${pathSuffix}${location.search || ''}${location.hash || ''}`}
      replace
    />
  );
}

// Interim: the homepage opens the Kalpavruksha page, keeping ad/UTM parameters (gclid, utm_*) and any #section.
function HomeToKalpavrukshaRedirect() {
  const location = useLocation();

  return (
    <Navigate
      to={`/kalpavruksha/${location.search || ''}${location.hash || ''}`}
      replace
    />
  );
}

function App() {
  function ScrollToTop() {
    const { pathname, search } = useLocation();

    useEffect(() => {
      const normalizedPath = pathname.replace(/\/+$/, '').toLowerCase() || '/';
      // '/' only redirects to /kalpavruksha/, which records its own page view
      if (normalizedPath === '/' || normalizedPath === '/kalpavruksha' || normalizedPath === '/kalpavruksha2') {
        return;
      }

      trackPageView({
        page_path: pathname,
        page_location: typeof window !== 'undefined' ? window.location.href : undefined,
        page_title: typeof document !== 'undefined' ? document.title : undefined,
      });
    }, [pathname, search]);

    useEffect(() => {
      captureGoogleAdsAttributionFromLocation();
    }, [pathname, search]);

    useEffect(() => {
      window.scrollTo(0, 0);
    }, [pathname]);

    return null;
  }
  return (
    <AuthProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Routes>
          {/* Routes WITH Navbar */}
          <Route element={<MainLayout />}>
            {/* Search page: Buy a Plot */}
            <Route path="/searchProperties" element={withSuspense(<SearchResults />)} />
            {/* You can stub out the other pages for now */}
            <Route path="/about" element={withSuspense(<About />)} />
            <Route path="/contact" element={withSuspense(<Contact />)} />
            <Route path="/enquire" element={<div>Enquire Page</div>} />
            <Route path="/favourites" element={withSuspense(<Favourites />)} />
            <Route path="/login" element={withSuspense(<Login />)} />
            <Route path="/signup" element={withSuspense(<Signup />)} />
            <Route path="/otp" element={withSuspense(<Otp />)} />
            <Route path="/forgot-password" element={withSuspense(<ForgotPassword />)} />
            <Route path="/reset-password" element={withSuspense(<ResetPassword />)} />
          </Route>
          {/* Routes WITHOUT Navbar */}
          <Route element={<PlainLayout />}>
            <Route path="/PropertyDetails" element={withSuspense(<PropertyDetails />)} />
            <Route path="/property/:mlsNumber" element={withSuspense(<PropertyDetails />)} />
            <Route path="/property/:mlsNumber/:slug" element={withSuspense(<PropertyDetails />)} />
            {/* You can add property detail page here too */}
          </Route>
          <Route path="/favourites" element={withSuspense(<Favourites />)} />
          <Route path="/compare" element={withSuspense(<Compare />)} />
          <Route path="/profile" element={withSuspense(<ProfilePage />)} />
          {/* Homepage → Kalpavruksha (interim, until the new site launches) */}
          <Route path="/" element={<HomeToKalpavrukshaRedirect />} />
          {/* Kalpavruksha page */}
          <Route path="/brochure" element={<KalpavrukshaDirectDownload assetKey="brochure" />} />
          <Route path="/masterplan" element={<KalpavrukshaDirectDownload assetKey="masterplan" />} />
          <Route path="/kalpavruksha/brochure" element={<KalpavrukshaDirectDownload assetKey="brochure" />} />
          <Route path="/kalpavruksha/masterplan" element={<KalpavrukshaDirectDownload assetKey="masterplan" />} />
          <Route path="/kalpavruksha" element={<KalpavrukshaExperimentPage />} />
          <Route path="/kalpavruksha2" element={withSuspense(<KalpavrukshaV2Page />)} />
          <Route path="/kalpavruskha/*" element={<KalpavrukshaTypoRedirect />} />
          <Route path="/projects" element={<Navigate to="/kalpavruksha/" replace />} />
          {/* Thankyou page */}
          <Route path="/thank-you" element={withSuspense(<ThankYouPage />)} />
          <Route path="/admin" element={withSuspense(<AdminPanel />)} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>

  );
}

export default App;
