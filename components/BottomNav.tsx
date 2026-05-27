'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/',          label: 'Quests'    },
  { href: '/character', label: 'Character' },
  { href: '/manage',    label: 'Manage'    },
];

export default function BottomNav() {
  const pathname = usePathname();
  return (
    <nav className="fixed bottom-0 inset-x-0 bg-gray-900 border-t border-gray-800 flex z-40">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`flex-1 py-4 text-center text-xs font-semibold tracking-widest uppercase transition-colors
              ${active
                ? 'text-amber-400 border-t-2 border-amber-400 -mt-px'
                : 'text-gray-500 hover:text-gray-300'
              }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
