import { notFound } from "next/navigation";
import { cmsEnabled } from "@/lib/cms";
import ImageCompressor from "./ImageCompressor";
import KeystaticApp from "./keystatic";

export default function KeystaticLayout() {
  if (!cmsEnabled) notFound();
  return (
    <html lang="zh-Hant">
      <body>
        <ImageCompressor />
        <KeystaticApp />
      </body>
    </html>
  );
}
