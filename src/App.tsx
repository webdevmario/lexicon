import { MotionConfig } from "framer-motion";
import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Shell from "@/components/Shell";
import DiscoverPage from "@/pages/DiscoverPage";
import SavedPage from "@/pages/SavedPage";
import PracticePage from "@/pages/PracticePage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <Routes>
            <Route element={<Shell />}>
              <Route index element={<DiscoverPage />} />
              {/* /search is handled by the search modal overlay in Shell */}
              <Route path="search" element={<DiscoverPage />} />
              <Route path="saved" element={<SavedPage />} />
              <Route path="practice" element={<PracticePage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </MotionConfig>
    </QueryClientProvider>
  );
}
