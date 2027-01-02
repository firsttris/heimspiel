// Das Menü der Steam-Taste. Heimspiel baut Steams eigenes Menü um (src/Menue.tsx); hier steht dafür ein
// Nachbau von Steams Menü, der genauso aufgebaut ist, und Heimspiel baut ihn um wie auf dem Gerät.
import { useEffect, useState, type ReactNode } from "react";
import { FaComments, FaCog, FaDownload, FaHome, FaPhotoVideo, FaPowerOff, FaShoppingBag, FaThLarge } from "react-icons/fa";

import { Focusable, menuFiber } from "./decky-ui";

const home: { current: { TakeFocus(): void } | undefined } = { current: undefined };
const Item = ({ label, icon }: { label: string; icon: ReactNode }) => (
  <div>
    <Focusable navRef={label === "Startseite" ? home : undefined} role="menuitem">
      <div />
      <div>{icon}</div>
      <div>{label}</div>
    </Focusable>
  </div>
);
function List(_: { menuOpen?: boolean }) {
  return (
    <div className="demo-menu">
      <Item key="home" label="Startseite" icon={<FaHome />} />
      <Item key="library" label="Bibliothek" icon={<FaThLarge />} />
      <Item key="store" label="Shop" icon={<FaShoppingBag />} />
      <Item key="chat" label="Freunde & Chat" icon={<FaComments />} />
      <Item key="media" label="Medien" icon={<FaPhotoVideo />} />
      <Item key="downloads" label="Downloads" icon={<FaDownload />} />
      <Item key="settings" label="Einstellungen" icon={<FaCog />} />
      <Item key="power" label="Ein/Aus" icon={<FaPowerOff />} />
    </div>
  );
}
/** So ist Steams Menü aufgebaut: außen das Fenster, darin ein Halter mit der Liste. */
function Original({ menuOpen }: { menuOpen?: boolean }) {
  return (
    <div>
      <div>
        <List menuOpen={menuOpen} />
      </div>
    </div>
  );
}
menuFiber.type = Original;

export function SteamMenu({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    window.setTimeout(() => setOpen(true), 50);
    window.setTimeout(() => home.current?.TakeFocus(), 500);
  }, []);
  // Heimspiel hat beim Start seine Hülle um Steams Menü gelegt.
  const Menu = menuFiber.type;
  return (
    <div className="demo-scrim">
      <Focusable onCancelButton={onClose}>
        <Menu menuOpen={open} />
      </Focusable>
    </div>
  );
}
