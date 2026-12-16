import { marketDefaults } from "@/shared/env";
import AccountPage from "./account-page";

export default function HomePage() {
  return <AccountPage market={{ country: marketDefaults.country, currency: marketDefaults.currency, timeZone: marketDefaults.timeZone }} />;
}
