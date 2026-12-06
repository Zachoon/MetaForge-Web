import { SiteHeader } from "../components/site-chrome";

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="profile-frame forge-atmosphere">
      <SiteHeader current="profile" />
      {children}
    </div>
  );
}
