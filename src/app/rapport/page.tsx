import { pageMetadata } from '@/config/metadata';
import { ReportRoute } from './_components/ReportRoute';

export const metadata = pageMetadata({
  title: 'Rapport de diagnostic',
  description: 'Rapport de diagnostic PDF généré localement dans votre navigateur.',
  path: '/rapport',
  noIndex: true,
});

export default function ReportPage() {
  return <ReportRoute />;
}
