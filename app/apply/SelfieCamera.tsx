"use client";
// Selfie taken with the device camera only (team decision 2026-12-11): no file picker. The photo is sent as a JPEG.
import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/Modal";

export function SelfieCamera({ onClose, onPhoto }: { onClose: () => void; onPhoto: (f: File) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [shot, setShot] = useState<{ url: string; blob: Blob } | null>(null);
  const [err, setErr] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let off = false;
    if (!navigator.mediaDevices?.getUserMedia) { setErr("This browser can't open the camera. Use a phone or a computer with a camera and an up-to-date browser."); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 } }, audio: false })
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
    g.translate(c.width, 0); g.scale(-1, 1); // save it the way the person saw it
    g.drawImage(v, 0, 0);
    c.toBlob((b) => { if (b) setShot({ url: URL.createObjectURL(b), blob: b }); }, "image/jpeg", 0.9);
  }
  function use() {
    if (!shot) return;
    onPhoto(new File([shot.blob], `selfie_${Date.now()}.jpg`, { type: "image/jpeg" }));
    onClose();
  }

  const box: React.CSSProperties = { width: "100%", aspectRatio: "4 / 3", borderRadius: 12, background: "#0F172A", objectFit: "cover" };
  return (
    <Modal id="selfie-h" title="Take a selfie" icon="camera" tone="blue" maxWidth={560} onClose={onClose} closeButton
      sub="Face the camera in good light. Remove hats and sunglasses."
      footer={shot
        ? <><button className="btn btn-secondary" type="button" onClick={() => setShot(null)}>Retake</button><button className="btn btn-primary" type="button" onClick={use}>Use photo</button></>
        : <><button className="btn btn-secondary" type="button" onClick={onClose}>Cancel</button><button className="btn btn-primary" type="button" disabled={!ready || !!err} onClick={take}>Take photo</button></>}>
      {err
        ? <div className="alert a-error" role="alert"><div>{err}</div></div>
        : <>
            <video ref={video} playsInline muted style={{ ...box, transform: "scaleX(-1)", display: shot ? "none" : "block" }} aria-label="Camera preview" />
            {shot && <img src={shot.url} alt="Your selfie" style={box} />}
          </>}
    </Modal>
  );
}
