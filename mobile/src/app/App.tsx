import { MobileApp } from '../MobileApp';
import { ErrorBoundary } from '../ui/components/ErrorBoundary';

export function App() {
  return (
    <ErrorBoundary>
      <MobileApp />
    </ErrorBoundary>
  );
}
