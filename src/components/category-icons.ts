import {
  Accessibility,
  FileStack,
  FormInput,
  Gauge,
  Image,
  Layers,
  ScanText,
  ShieldCheck,
  Tags,
  Type,
  type LucideIcon,
} from 'lucide-react';
import type { CategoryId } from '@/lib/analysis/types';

export const CATEGORY_ICONS: Record<CategoryId, LucideIcon> = {
  structure: Layers,
  content: ScanText,
  security: ShieldCheck,
  fonts: Type,
  images: Image,
  accessibility: Accessibility,
  metadata: Tags,
  pages: FileStack,
  forms: FormInput,
  optimization: Gauge,
};
