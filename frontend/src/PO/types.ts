/**
 * types.ts — shared TypeScript types for the PO review workflow.
 *
 * RiskDecision is the canonical audit record written to localStorage after a
 * human approver acts on an AI recommendation. It is consumed by POReviewPage
 * to render the post-submission audit trail.
 */

export interface RiskDecision {
  /** Database ID of the purchase order this decision relates to. */
  poId: string;

  /** Predicted shipment delay in days from the ML risk model. */
  predictedDelay: number;

  /** Categorical risk level assigned by the model: LOW | MEDIUM | HIGH. */
  riskLevel: "LOW" | "MEDIUM" | "HIGH";

  /** The action recommended by the AI agent (e.g. "switch_supplier"). */
  aiRecommendation: string;

  /**
   * The action the human approver ultimately chose to execute.
   * Equals aiRecommendation when approved as-is; differs when modified.
   */
  finalDecision?: string;

  /**
   * Current state in the human-in-the-loop approval workflow:
   *   PENDING_REVIEW – awaiting human action
   *   APPROVED        – human accepted the AI recommendation
   *   REJECTED        – human rejected the recommendation
   *   OVERRIDDEN      – human approved with a modified action
   *   ESCALATED       – sent to a higher authority for review
   */
  approvalStatus:
    | "PENDING_REVIEW"
    | "APPROVED"
    | "REJECTED"
    | "OVERRIDDEN"
    | "ESCALATED";

  /** Name or identifier of the person who reviewed the decision. */
  approver?: string;

  /** Free-text notes entered by the approver to justify their decision. */
  notes?: string;

  /** ISO 8601 timestamp of when the decision was recorded. */
  createdAt: string;
}
