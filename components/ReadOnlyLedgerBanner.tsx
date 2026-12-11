import { Icon } from "./Icon";
/** Property Manager: finance values are read-only (03 1.2). Text from the Feedback-States board. */
export function ReadOnlyLedgerBanner() {
  return <div className="alert a-info" role="status"><Icon name="info" /><div><b>Read-only view</b>Your role can view ledgers but not edit them.</div></div>;
}
