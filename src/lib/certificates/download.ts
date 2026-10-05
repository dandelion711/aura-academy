import { certificateVerificationUrl } from "./presentation";

/** Capture only the document at a consistent desktop size, including on phones. */
export async function createCertificatePdf(
  node: HTMLElement,
  code: string,
  token: string,
  signal?: AbortSignal,
) {
  const [{ toPng }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  await document.fonts.ready;
  signal?.throwIfAborted();
  const clone = node.cloneNode(true) as HTMLElement;
  clone.classList.add("certificate-export");
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:0;width:794px;pointer-events:none;";
  host.setAttribute("aria-hidden", "true");
  host.appendChild(clone);
  document.body.appendChild(host);
  const removeHost = () => host.remove();
  signal?.addEventListener("abort", removeHost, { once: true });
  try {
    await Promise.all(Array.from(clone.querySelectorAll("img")).map((image) => image.decode()));
    signal?.throwIfAborted();
    const width = clone.offsetWidth;
    const height = clone.scrollHeight;
    // Embed the artwork as a PDF layer: DOM rasterization can omit positioned images.
    const artwork = clone.querySelector<HTMLImageElement>(".certificate-art");
    if (!artwork) throw new Error("Certificate artwork is missing");
    const response = await fetch(artwork.src);
    if (!response.ok) throw new Error("Certificate artwork could not be loaded");
    const background = new Uint8Array(await response.arrayBuffer());
    artwork.remove();
    clone.style.background = "transparent";
    signal?.throwIfAborted();
    const image = await toPng(clone, { pixelRatio: 3 });
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
    const scale = Math.min(210 / width, 297 / height);
    const x = (210 - width * scale) / 2;
    const y = (297 - height * scale) / 2;
    pdf.addImage(background, "PNG", x, y, width * scale, height * scale);
    pdf.addImage(image, "PNG", x, y, width * scale, height * scale);
    // Keep the verification area clickable as well as scannable in the PDF.
    const qr = clone.querySelector("[data-verification-link]");
    if (qr) {
      const rect = qr.getBoundingClientRect();
      const documentRect = clone.getBoundingClientRect();
      pdf.link(
        x + (rect.left - documentRect.left) * scale,
        y + (rect.top - documentRect.top) * scale,
        rect.width * scale,
        rect.height * scale,
        { url: certificateVerificationUrl(token) },
      );
    }
    pdf.setProperties({ title: `Aura Academy certificate ${code}`, author: "Aura Academy" });
    return pdf.output("blob");
  } finally {
    signal?.removeEventListener("abort", removeHost);
    host.remove();
  }
}

export function certificatePdfFilename(code: string) {
  return `${code.replace(/[^a-zA-Z0-9_-]/g, "_") || "certificate"}.pdf`;
}
