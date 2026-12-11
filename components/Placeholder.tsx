// Temporary body for pages whose screen is built in a later milestone (01 section 7).
// The route, its role check and its place in the menu already work.
export function Placeholder({ title, milestone }: { title: string; milestone: string }) {
  return (
    <>
      <div className="ph"><div><h1>{title}</h1></div></div>
      <div className="card card-b"><p className="muted">This screen is built in milestone {milestone}.</p></div>
    </>
  );
}
