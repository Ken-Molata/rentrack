"use client";
// Selfie and ID photos are taken with the device camera only (team decisions 2026-12-11): no file picker. Sent as a JPEG.
import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/Modal";

export type CameraKind = "selfie" | "id-front" | "id-back";
const KIND: Record<CameraKind, { title: string; sub: string; facing: "user" | "environment"; file: string }> = {
  selfie: { title: "Take a selfie", sub: "Face the camera in good light. Remove hats and sunglasses.", facing: "user", file: "selfie" },
  "id-front": { title: "Take a photo of the front of your ID", sub: "Place the ID on a flat surface. Fit all four corners inside the frame. Avoid glare.", facing: "environment", file: "id_front" },
  "id-back": { title: "Take a photo of the back of your ID", sub: "Use the same card. Fit all four corners inside the frame. Avoid glare.", facing: "environment", file: "id_back" },
};

export function CameraCapture({ kind, onClose, onPhoto }: { kind: CameraKind; onClose: () => void; onPhoto: (f: File) => void }) {
  const k = KIND[kind];
  const mirror = k.facing === "user";
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [shot, setShot] = useState<{ url: string; blob: Blob } | null>(null);
  const [err, setErr] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let off = false;
    if (!navigator.mediaDevices?.getUserMedia) { setErr("This browser can't open the camera. Use a phone or a computer with a camera and an up-to-date browser."); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: k.facing }, width: { ideal: 1280 } }, audio: false })
      .then((s) => {
        if (off) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s;
        if (video.current) { video.current.srcObject = s; void video.current.play().then(() => setReady(true)).catch(() => setReady(true)); }
      })
      .catch(() => setErr("The camera could not be opened. Allow camera access for this site in your browser settings, then try again."));
    return () => { off = true; stream.current?.getTracks().forEach((t) => t.stop()); };
  }, []);

  function take() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    const g = c.getContext("2d")!;
    if (mirror) { g.translate(c.width, 0); g.scale(-1, 1); } // a selfie is saved the way the person saw it
    g.drawImage(v, 0, 0);
    c.toBlob((b) => { if (b) setShot({ url: URL.createObjectURL(b), blob: b }); }, "image/jpeg", 0.9);
  }
  function use() {
    if (!shot) return;
    onPhoto(new File([shot.blob], `${k.file}_${Date.now()}.jpg`, { type: "image/jpeg" }));
    onClose();
  }

  const box: React.CSSProperties = { width: "100%", aspectRatio: "4 / 3", borderRadius: 12, background: "#0F172A", objectFit: "cover" };
  return (
    <Modal id="camera-h" title={k.title} icon="camera" tone="blue" maxWidth={560} onClose={onClose} closeButton
      sub={k.sub}
      footer={shot
        ? <><button className="btn btn-secondary" type="button" onClick={() => setShot(null)}>Retake</button><button className="btn btn-primary" type="button" onClick={use}>Use photo</button></>
        : <><button className="btn btn-secondary" type="button" onClick={onClose}>Cancel</button><button className="btn btn-primary" type="button" disabled={!ready || !!err} onClick={take}>Take photo</button></>}>
      {err
        ? <div className="alert a-error" role="alert"><div>{err}</div></div>
        : <>
            <div style={{ position: "relative", display: shot ? "none" : "block" }}>
              <video ref={video} playsInline muted style={{ ...box, transform: mirror ? "scaleX(-1)" : "none", display: "block" }} aria-label="Camera preview" />
              {!mirror && <div aria-hidden="true" style={{ position: "absolute", inset: "14% 10%", border: "2px dashed rgba(255,255,255,.85)", borderRadius: 14 }} />}
            </div>
            {shot && <img src={shot.url} alt={mirror ? "Your selfie" : "Your ID photo"} style={box} />}
          </>}
    </Modal>
  );
}
