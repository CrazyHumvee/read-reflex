import { useEffect } from 'react';
import { useApp } from './app-context';
import { navigate, useRoute } from './router';
import { HomeScreen } from './screens/HomeScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { PreviewScreen } from './screens/PreviewScreen';
import { SessionScreen } from './screens/SessionScreen';
import { SummaryScreen } from './screens/SummaryScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { HelpScreen } from './screens/HelpScreen';
import { DrillsScreen } from './screens/DrillsScreen';

export function App() {
  const route = useRoute();
  const { profile } = useApp();
  const needsOnboarding = !profile && route.name !== 'onboarding' && route.name !== 'help' && route.name !== 'settings';

  useEffect(() => {
    if (needsOnboarding) navigate({ name: 'onboarding' }, true);
  }, [needsOnboarding]);

  if (needsOnboarding) return null;

  switch (route.name) {
    case 'onboarding':
      return <OnboardingScreen />;
    case 'preview':
      return <PreviewScreen routine={route.routine} />;
    case 'session':
      return <SessionScreen key={route.id} sessionId={route.id} />;
    case 'summary':
      return <SummaryScreen key={route.id} sessionId={route.id} />;
    case 'progress':
      return <ProgressScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'help':
      return <HelpScreen />;
    case 'drills':
      return <DrillsScreen />;
    default:
      return <HomeScreen />;
  }
}
