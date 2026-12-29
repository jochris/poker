import "./globals.css";
export const metadata = { title: "Astralune Poker", description: "Multiplayer Texas Holdem, chip virtual" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="id"><body>{children}</body></html>;
}
