import { NextResponse } from "next/server";
import { ANDROID_PACKAGE_NAME } from "@/lib/seo";

export const dynamic = "force-static";

const DEFAULT_SHA256_FINGERPRINTS = [
  "AE:5B:A2:3B:50:F8:CD:1A:CE:C5:BC:7D:28:95:8F:2D:4D:98:C0:7D:91:AD:AF:81:76:08:BD:41:22:5D:E9:EA",
  "BD:5C:93:42:7E:5A:E1:C2:F1:3D:32:20:06:AD:B7:71:46:F4:ED:1E:3D:94:99:C4:86:06:84:7B:65:D1:03:0A",
  "F4:A3:CB:0A:40:65:90:61:8C:B2:0E:E5:0D:41:31:1A:3F:CD:47:45:D3:00:9D:0D:CC:A4:0F:D6:08:16:95:01",
];

export function GET() {
  const rawFingerprints = process.env.ANDROID_APP_SHA256_FINGERPRINTS || "";
  const envFingerprints = rawFingerprints
    .split(",")
    .map((fp) => fp.trim())
    .filter(Boolean);

  const fingerprints = envFingerprints.length > 0 ? envFingerprints : DEFAULT_SHA256_FINGERPRINTS;

  return NextResponse.json(
    [
      {
        relation: [
          "delegate_permission/common.handle_all_urls",
          "delegate_permission/common.get_login_creds",
        ],
        target: {
          namespace: "android_app",
          package_name: ANDROID_PACKAGE_NAME,
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ],
    {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=3600",
      },
    }
  );
}
