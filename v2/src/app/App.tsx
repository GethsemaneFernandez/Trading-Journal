import { MobileApp } from '../mobile/MobileApp';
import { ErrorBoundary } from '../mobile/ui/components/ErrorBoundary';

export function App() {
  return (
    <ErrorBoundary>
      <MobileApp />
    </ErrorBoundary>
  );
}
