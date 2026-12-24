/**
 * The app's icon set: inline SVG, 24×24 grid, 1.75 stroke, `currentColor`. No icon library (bundle, one style).
 * Decorative by default (aria-hidden); a button that shows only an icon must carry its own aria-label.
 */
import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

function base(paths: React.ReactNode) {
  return function Icon({ size = 18, className = '', ...rest }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
        className={`shrink-0 ${className}`}
        {...rest}
      >
        {paths}
      </svg>
    )
  }
}

export const IconHome = base(
  <>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5 9.5V20h5v-6h4v6h5V9.5" />
  </>,
)
export const IconRegister = base(
  <>
    <rect x="3" y="11" width="18" height="10" rx="2" />
    <path d="M7 11V5h10v6" />
    <path d="M9 8h6M7 15h2M11 15h2M15 15h2M7 18h10" />
  </>,
)
export const IconEye = base(
  <>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
  </>,
)
export const IconBox = base(
  <>
    <path d="M21 8 12 3 3 8v8l9 5 9-5V8Z" />
    <path d="m3 8 9 5 9-5M12 13v8" />
  </>,
)
export const IconChart = base(
  <>
    <path d="M3 3v18h18" />
    <path d="M7 15v2M11 11v6M15 7v10M19 12v5" />
  </>,
)
export const IconUserSwitch = base(
  <>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M3 20c0-3.3 2.7-6 6-6 1.3 0 2.5.4 3.5 1.1" />
    <path d="m17 13 3 3-3 3M20 16h-6" />
  </>,
)
export const IconKey = base(
  <>
    <circle cx="8" cy="15" r="4" />
    <path d="m11 12 8-8M16 7l3 3M13.5 9.5l2 2" />
  </>,
)
export const IconLogout = base(
  <>
    <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
    <path d="M10 17l-5-5 5-5M5 12h11" />
  </>,
)
export const IconChevronDown = base(<path d="m6 9 6 6 6-6" />)
export const IconChevronLeft = base(<path d="m15 6-6 6 6 6" />)
export const IconChevronRight = base(<path d="m9 6 6 6-6 6" />)
export const IconCalendar = base(
  <>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </>,
)
export const IconSearch = base(
  <>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </>,
)
export const IconClose = base(<path d="M6 6l12 12M18 6 6 18" />)
export const IconCheck = base(<path d="m5 12 5 5 9-10" />)
export const IconAlert = base(
  <>
    <path d="M12 3 2 20h20L12 3Z" />
    <path d="M12 10v4M12 17v.01" />
  </>,
)
export const IconInfo = base(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8v.01" />
  </>,
)
export const IconPlus = base(<path d="M12 5v14M5 12h14" />)
export const IconMinus = base(<path d="M5 12h14" />)
export const IconPrinter = base(
  <>
    <path d="M7 9V3h10v6" />
    <rect x="3" y="9" width="18" height="8" rx="2" />
    <path d="M7 14h10v7H7z" />
  </>,
)
export const IconDownload = base(
  <>
    <path d="M12 4v11M7 10l5 5 5-5" />
    <path d="M4 20h16" />
  </>,
)
export const IconMenu = base(<path d="M4 6h16M4 12h16M4 18h16" />)
export const IconBuilding = base(
  <>
    <path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" />
    <path d="M16 9h2a2 2 0 0 1 2 2v10M3 21h18" />
    <path d="M8 7h4M8 11h4M8 15h4" />
  </>,
)
export const IconClock = base(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </>,
)
export const IconMoves = base(
  <>
    <path d="M4 7h13l-3-3M20 17H7l3 3" />
  </>,
)
export const IconClipboard = base(
  <>
    <rect x="5" y="4" width="14" height="17" rx="2" />
    <path d="M9 4V3h6v1M9 11l2 2 4-4M9 17h6" />
  </>,
)
export const IconCopy = base(
  <>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M15 5.5V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h.5" />
  </>,
)
export const IconTruck = base(
  <>
    <path d="M3 6h11v10H3zM14 9h4l3 3v4h-7" />
    <circle cx="7" cy="18" r="2" />
    <circle cx="17" cy="18" r="2" />
  </>,
)
export const IconPlusMinus = base(<path d="M12 3v8M8 7h8M8 17h8M5 21 19 3" />)
export const IconReceipt = base(
  <>
    <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
    <path d="M9 8h6M9 12h6M9 16h3" />
  </>,
)
export const IconWallet = base(
  <>
    <rect x="3" y="6" width="18" height="14" rx="2" />
    <path d="M3 10h18M16 15h2" />
    <path d="M6 6V5a2 2 0 0 1 2-2h9" />
  </>,
)
export const IconUser = base(
  <>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" />
  </>,
)
export const IconGlasses = base(
  <>
    <circle cx="6.5" cy="14" r="3.5" />
    <circle cx="17.5" cy="14" r="3.5" />
    <path d="M10 14c.7-.7 3.3-.7 4 0M3 14 4.5 6.5 7 6M21 14l-1.5-7.5L17 6" />
  </>,
)
export const IconLayers = base(
  <>
    <path d="m12 3 9 5-9 5-9-5 9-5Z" />
    <path d="m3 13 9 5 9-5" />
  </>,
)
export const IconTrendDown = base(
  <>
    <path d="m3 7 7 7 4-4 7 7" />
    <path d="M21 11v6h-6" />
  </>,
)
export const IconCoins = base(
  <>
    <ellipse cx="9" cy="7" rx="6" ry="3" />
    <path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7" />
    <path d="M9 18c0 1.7 2.7 3 6 3s6-1.3 6-3v-5c0-1.7-2.7-3-6-3" />
  </>,
)
export const IconScan = base(
  <>
    <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
    <path d="M8 8v8M11 8v8M13.5 8v8M16 8v8" />
  </>,
)
export const IconTrash = base(
  <>
    <path d="M4 7h16M10 11v6M14 11v6" />
    <path d="M6 7l1 13h10l1-13M9 7V4h6v3" />
  </>,
)
export const IconSidebar = base(
  <>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M9 4v16" />
  </>,
)
export const IconInbox = base(
  <>
    <path d="M3 13h5l1.5 3h5L16 13h5" />
    <path d="M5 5h14l2 8v6H3v-6l2-8Z" />
  </>,
)
export const IconRefresh = base(
  <>
    <path d="M20 12a8 8 0 1 1-2.3-5.6L20 9" />
    <path d="M20 4v5h-5" />
  </>,
)
export const IconLens = base(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M7.5 8.5a6 6 0 0 1 4.5-2.5" />
  </>,
)
export const IconUsers = base(
  <>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5" />
    <path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2.1.8 3.5 2.9 3.5 5.3" />
  </>,
)
export const IconWrench = base(
  <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9l-3.8 3.8Z" />,
)
export const IconPhone = base(
  <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" />,
)
export const IconTag = base(
  <>
    <path d="M3 12V4h8l10 10-8 8L3 12Z" />
    <circle cx="7.5" cy="8.5" r="1.5" />
  </>,
)
export const IconCart = base(
  <>
    <path d="M3 4h2l2.5 11h11L21 7H6.2" />
    <circle cx="9" cy="19" r="1.5" />
    <circle cx="17" cy="19" r="1.5" />
  </>,
)
export const IconBook = base(
  <>
    <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z" />
    <path d="M4 19a2 2 0 0 1 2-2h13M9 7h6" />
  </>,
)
export const IconBank = base(
  <>
    <path d="M3 10 12 4l9 6H3Z" />
    <path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" />
  </>,
)
export const IconPercent = base(
  <>
    <path d="M19 5 5 19" />
    <circle cx="7" cy="7" r="2.5" />
    <circle cx="17" cy="17" r="2.5" />
  </>,
)
export const IconSettings = base(
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1" />
  </>,
)
export const IconEdit = base(
  <>
    <path d="M4 20h4L19 9l-4-4L4 16v4Z" />
    <path d="m13.5 6.5 4 4" />
  </>,
)
export const IconExternal = base(
  <>
    <path d="M14 4h6v6M20 4l-9 9" />
    <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </>,
)
export const IconSend = base(<path d="M21 3 3 10.5l7 3 3 7L21 3ZM10 13.5 21 3" />)
export const IconSun = base(
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </>,
)
export const IconMoon = base(<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />)
export const IconImage = base(
  <>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="8.5" cy="9" r="1.5" />
    <path d="m21 15-5-5L5 20" />
  </>,
)
export const IconMonitor = base(
  <>
    <rect x="2" y="3" width="20" height="14" rx="2" />
    <path d="M8 21h8M12 17v4" />
  </>,
)
export const IconMaximize = base(
  <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />,
)
export const IconMinimize = base(
  <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />,
)
