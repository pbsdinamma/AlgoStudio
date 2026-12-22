import { AppShell } from '@/features/workspace/AppShell';
import { DashboardCatalog } from '@/features/workspace/DashboardCatalog';

export default function HomePage() {
  return (
    <AppShell title="Catalog">
      <DashboardCatalog />
    </AppShell>
  );
}
