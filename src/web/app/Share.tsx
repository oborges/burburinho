// Inviting participants: the public join link, code and QR. The projector link never appears here (links.ts).
import { useEffect, useRef, useState } from "react";
import QRCodeLib from "qrcode";
import { Button, TextField } from "@bb/components/controls.tsx";
import { Dialog } from "@bb/components/overlays.tsx";
import { JoinCard } from "@bb/components/presentation.tsx";
import { t } from "../common/i18n.ts";
import { api } from "./api.ts";
import { copyText } from "./links.ts";

type Join = { base: string; /** Reachable only on this network. */ lan: boolean };
let cached: Join | null = null;
/** Where participants should go: PUBLIC_URL, else the LAN address when the presenter is on localhost. */
export function useJoin(): Join {
  const [join, setJoin] = useState<Join>(cached ?? { base: location.origin, lan: false });
  useEffect(() => {
    if (cached) return;
    api<{ lanUrl: string | null; publicUrl: string | null }>("/api/config").then((c) => {
      const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
      cached = c.publicUrl ? { base: c.publicUrl, lan: false } : local && c.lanUrl ? { base: c.lanUrl, lan: true } : { base: location.origin, lan: false };
      setJoin(cached);
    }).catch(() => {});
  }, []);
  return join;
}
export const useJoinBase = () => useJoin().base;

export function ShareDialog({ p, onClose }: { p: { title: string; slug: string; code: string }; onClose: () => void }) {
  const { base, lan } = useJoin();
  const link = `${base}/${p.slug}`;
  const [copied, setCopied] = useState(false);
  const field = useRef<HTMLDivElement>(null);
  const copy = async () => { if (await copyText(link)) setCopied(true); else field.current?.querySelector("input")?.select(); };
  const download = async () => {
    const href = await QRCodeLib.toDataURL(link, { margin: 4, width: 1024, color: { dark: "#15171F", light: "#FFFFFF" } });
    Object.assign(document.createElement("a"), { href, download: `${p.title || "burburinho"}-qr.png` }).click();
  };
  return (
    <div className="bb-root ws-overlay">
      <Dialog open onClose={onClose} title={t("share.title")} description={t("share.body")} actions={<Button onClick={onClose}>{t("act.done")}</Button>}>
        <p className="ws-share-deck">{p.title}</p>
        <JoinCard variant="inline" host={base.replace(/^https?:\/\//, "")} code={p.code} url={link} labels={{ join: t("share.joinAt"), qr: t("share.qr") }} />
        <div className="ws-share-link" ref={field}>
          <TextField label={t("share.link")} value={link} readOnly onFocus={(e) => e.target.select()} hint={lan ? t("share.lan") : undefined} />
          <Button variant="primary" icon={copied ? "check" : "copy"} onClick={copy}>{copied ? t("share.copied") : t("share.copy")}</Button>
        </div>
        <div><Button variant="ghost" size="s" icon="download" onClick={download}>{t("share.download")}</Button></div>
        <p className="ws-share-note">{t("share.projector")}</p>
      </Dialog>
    </div>
  );
}
