import { Dashboard } from "@/components/dashboard";
import { describeProviders } from "@/lib/providers/provider-registry";

// Provider configuration is static code, so this shell can be prerendered.
// Live data is loaded client-side from the API.
export default function Home() {
  const defaultZip = process.env.DEFAULT_ZIP_CODE && /^\d{5}$/.test(process.env.DEFAULT_ZIP_CODE) ? process.env.DEFAULT_ZIP_CODE : "53211";
  return <Dashboard providers={describeProviders("Chobani Greek Yogurt", defaultZip)} defaultZip={defaultZip} />;
}
