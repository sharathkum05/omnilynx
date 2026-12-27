/**
 * Adapted from the Sidebar by Manu Arora: https://21st.dev/@manuarora700/components/sidebar
 *
 * Changes from the original:
 * - Items are buttons, because they switch views instead of opening pages (no Next.js links).
 * - It also opens on keyboard focus, and the menu and close icons are real buttons.
 * - Dark mode classes are removed, because the rest of the app is light only.
 */
import { AnimatePresence, motion } from "framer-motion";
import { Bars3Icon, XMarkIcon } from "@heroicons/react/24/outline";
import { createContext, useContext, useState, type ComponentProps, type ReactNode } from "react";
import { cn } from "../../lib/utils";

interface SidebarContextProps {
  open: boolean;
  setOpen: (open: boolean) => void;
}

const SidebarContext = createContext<SidebarContextProps | undefined>(undefined);

export function useSidebar() {
  const context = useContext(SidebarContext);
  if (!context) throw new Error("useSidebar must be used within a Sidebar");
  return context;
}

export function Sidebar({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <SidebarContext.Provider value={{ open, setOpen }}>{children}</SidebarContext.Provider>;
}

export function SidebarBody({ children }: { children: ReactNode }) {
  return (
    <>
      <DesktopSidebar>{children}</DesktopSidebar>
      <MobileSidebar>{children}</MobileSidebar>
    </>
  );
}

function DesktopSidebar({ children }: { children: ReactNode }) {
  const { open, setOpen } = useSidebar();
  // The outer box keeps its narrow width, so the open sidebar slides over
  // the page instead of pushing the tickets sideways.
  return (
    <div className="relative z-10 hidden w-[60px] shrink-0 md:block">
      <motion.nav
        aria-label="Main"
        className="absolute inset-y-0 left-0 flex flex-col overflow-hidden border-r border-neutral-200 bg-neutral-100 px-3 py-4"
        initial={false}
        animate={{ width: open ? 220 : 60 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        {children}
      </motion.nav>
    </div>
  );
}

function MobileSidebar({ children }: { children: ReactNode }) {
  const { open, setOpen } = useSidebar();
  return (
    <div className="flex justify-end bg-neutral-100 px-2 py-1 md:hidden">
      <button className="quiet" aria-label="Open menu" onClick={() => setOpen(true)}>
        <Bars3Icon className="block h-5 w-5" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.nav
            aria-label="Main"
            initial={{ x: "-100%", opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "-100%", opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className="fixed inset-0 z-[100] flex flex-col bg-white p-6"
          >
            <button
              className="quiet absolute top-5 right-4"
              aria-label="Close menu"
              onClick={() => setOpen(false)}
            >
              <XMarkIcon className="block h-5 w-5" />
            </button>
            {children}
          </motion.nav>
        )}
      </AnimatePresence>
    </div>
  );
}

interface SidebarItemProps extends ComponentProps<"button"> {
  icon: ReactNode;
  label: string;
}

export function SidebarItem({ icon, label, className, onClick, ...props }: SidebarItemProps) {
  const { open, setOpen } = useSidebar();
  return (
    <button
      className={cn("sidebar-item", className)}
      aria-label={label}
      onClick={(event) => {
        onClick?.(event);
        setOpen(false);
      }}
      {...props}
    >
      {icon}
      <SidebarText open={open}>{label}</SidebarText>
    </button>
  );
}

export function SidebarTitle({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  const { open } = useSidebar();
  return (
    <div className="mb-6 flex h-8 items-center gap-3 px-2 font-semibold">
      {icon}
      <SidebarText open={open}>{children}</SidebarText>
    </div>
  );
}

function SidebarText({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <motion.span
      className="whitespace-pre"
      initial={false}
      animate={{ opacity: open ? 1 : 0 }}
      transition={{ duration: 0.15 }}
    >
      {children}
    </motion.span>
  );
}
