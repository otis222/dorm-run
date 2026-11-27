import type { IconName } from '@/components/ui/Icon';
import { t } from '@/i18n/zh-TW';

/** 5 個 tab（PRD §6）：iOS 用 SF Symbols、Android 用 Material 圖示（docs/04 §4）；web 預覽用 MDI */
export const TABS = [
  {
    name: 'index',
    href: '/',
    label: t.tabs.home,
    sf: { default: 'house', selected: 'house.fill' },
    md: 'home',
    web: 'home-variant',
  },
  {
    name: 'log',
    href: '/log',
    label: t.tabs.log,
    sf: { default: 'calendar', selected: 'calendar' },
    md: 'calendar_month',
    web: 'calendar-heart',
  },
  {
    name: 'radar',
    href: '/radar',
    label: t.tabs.radar,
    sf: { default: 'dot.radiowaves.left.and.right', selected: 'dot.radiowaves.left.and.right' },
    md: 'radar',
    web: 'radar',
  },
  {
    name: 'social',
    href: '/social',
    label: t.tabs.social,
    sf: { default: 'person.2', selected: 'person.2.fill' },
    md: 'group',
    web: 'account-group',
  },
  {
    name: 'me',
    href: '/me',
    label: t.tabs.me,
    sf: { default: 'person.crop.circle', selected: 'person.crop.circle.fill' },
    md: 'account_circle',
    web: 'account-circle',
  },
] as const satisfies readonly {
  name: string;
  href: string;
  label: string;
  sf: { default: string; selected: string };
  md: string;
  web: IconName;
}[];
