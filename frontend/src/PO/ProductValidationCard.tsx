/**
 * ProductValidationCard.tsx
 *
 * Interactive product classification review step in the Pre-PO workflow.
 * For each line item the user can:
 *   1. Improve the raw product description via AI (improveDescription1)
 *   2. Classify an HS code from the improved description (autoClassify1)
 *   3. Override the suggested HS code manually or by selecting an alternative
 *   4. Confirm the final classification to collapse the row
 *
 * Confirmed items are passed up to the parent via `onUpdate` so the tariff
 * estimator (StaticDecisionCard) can consume the validated HS codes.
 *
 * Props:
 *   lineItems – raw PO line items from the extraction or manual entry step
 *   onUpdate  – callback invoked with the enriched line items whenever any
 *               HS code is confirmed or changed
 */
import React, { useState, useEffect } from "react";
import {
  Box,
  Paper,
  Typography,
  Grid,
  TextField,
  Button,
  Chip,
  Divider,
  Stack,
  CircularProgress,
} from "@mui/material";
import { autoClassify1, improveDescription1 } from "@/api/tariffClient";

// ── Types ─────────────────────────────────────────────────────────────────────

type LineItem = {
  description: string;
  /** AI-normalised description forwarded from a previous extraction step. */
  normalizedDescription?: string;
  quantity: string;
  unitPrice: string;
  hsCode?: string;
};

type Props = {
  lineItems: LineItem[];
  /** Called with enriched items whenever a confirmed HS code changes. */
  onUpdate: (items: LineItem[]) => void;
};

/**
 * Internal state for each line item while it is being edited.
 * Extends the raw LineItem with UI state and classification results.
 */
type EditableLineItem = {
  originalDescription: string;
  improvedDescription: string;
  quantity: string;
  unitPrice: string;
  /** Whether the row has been confirmed and collapsed. */
  isCollapsed: boolean;
  suggestedHSCode: string;
  /** Textual description returned alongside the suggested HS code. */
  suggestedHSDescription: string;
  /** Final HS code — either the AI suggestion or a manual override. */
  confirmedHSCode: string;
  descriptionConfidence: "LOW" | "MEDIUM" | "HIGH";
  hsConfidence: "LOW" | "MEDIUM" | "HIGH";
  /** Alternative HS codes offered by the classifier for manual selection. */
  alternatives?: { code: string; description: string }[];
};

// ── Style tokens ──────────────────────────────────────────────────────────────

/** Shared base for all action buttons in the card. */
const baseButton = {
  textTransform: "none",
  borderRadius: "12px",
  fontWeight: 600,
  px: 2.25,
  py: 1.1,
  fontSize: 13,
  minHeight: 44,
  boxShadow: "none",
};

/** Primary action — blue gradient, used for "Classify HS Code". */
const primaryButton = {
  ...baseButton,
  background: "linear-gradient(135deg, #1d4ed8, #2563eb)",
  color: "#fff",
  "&:hover": {
    background: "linear-gradient(135deg, #1e40af, #1d4ed8)",
    boxShadow: "0 8px 18px rgba(37, 99, 235, 0.22)",
  },
};

/** Secondary action — outlined, used for "Improve Description". */
const secondaryButton = {
  ...baseButton,
  border: "1px solid #cbd5e1",
  color: "#0f172a",
  backgroundColor: "#ffffff",
  "&:hover": {
    borderColor: "#94a3b8",
    backgroundColor: "#f8fafc",
  },
};

/** Success action — green, used for the final "Confirm Classification" button. */
const successButton = {
  ...baseButton,
  background: "#16a34a",
  color: "#fff",
  "&:hover": {
    background: "#15803d",
    boxShadow: "0 8px 18px rgba(22, 163, 74, 0.22)",
  },
};

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Derive a description confidence level from raw character length.
 * Short descriptions produce unreliable HS classifications, so we warn early.
 */
const getDescriptionConfidence = (desc: string): "LOW" | "MEDIUM" | "HIGH" => {
  if (!desc || desc.trim().length < 8)  return "LOW";
  if (desc.trim().length < 20)          return "MEDIUM";
  return "HIGH";
};

/** Map confidence level to its MUI Chip colour variant. */
const getConfidenceColor = (level: "LOW" | "MEDIUM" | "HIGH") => {
  if (level === "LOW")    return "error";
  if (level === "MEDIUM") return "warning";
  return "success";
};

// ── Component ─────────────────────────────────────────────────────────────────

const ProductValidationCard = ({ lineItems, onUpdate }: Props) => {
  const inputSx = {
    "& .MuiOutlinedInput-root": {
      borderRadius: "12px",
      backgroundColor: "#f8fafc",
      fontSize: 14,
    },
    "& .MuiInputLabel-root": { fontSize: 14 },
    "& .MuiFormHelperText-root": { marginLeft: 0, fontSize: 12 },
  };

  const [items, setItems] = useState<EditableLineItem[]>([]);
  /** Set of item indexes currently awaiting the improveDescription API response. */
  const [improvingIndexes, setImprovingIndexes] = useState<Set<number>>(new Set());
  /** Set of item indexes currently awaiting the autoClassify API response. */
  const [classifyingIndexes, setClassifyingIndexes] = useState<Set<number>>(new Set());

  // Scroll the card into view when line items first arrive from the extraction step.
  useEffect(() => {
    if (lineItems.length > 0) {
      setTimeout(() => {
        document.getElementById("product-validation")?.scrollIntoView({ behavior: "smooth" });
      }, 200);
    }
  }, [lineItems]);

  // Sync incoming lineItems into editable state, preserving any in-progress
  // user edits for items that already exist (keyed by array index).
  useEffect(() => {
    setItems((prev) =>
      lineItems.map((item, index) => {
        const existing = prev[index];
        return {
          originalDescription: item.description || "",
          improvedDescription:
            existing?.improvedDescription || item.normalizedDescription || item.description || "",
          isCollapsed: existing?.isCollapsed || false,
          quantity: item.quantity || "",
          unitPrice: item.unitPrice || "",
          suggestedHSCode: existing?.suggestedHSCode || item.hsCode || "",
          suggestedHSDescription: existing?.suggestedHSDescription || "",
          confirmedHSCode: existing?.confirmedHSCode || item.hsCode || "",
          descriptionConfidence: getDescriptionConfidence(
            item.normalizedDescription || item.description || ""
          ),
          hsConfidence: existing?.hsConfidence || "LOW",
          alternatives: existing?.alternatives || [],
        };
      })
    );
  }, [lineItems]);

  // Propagate confirmed HS codes to the parent whenever items change,
  // but only once at least one item has a confirmed code to avoid a premature empty update.
  useEffect(() => {
    const hasHS = items.some((item) => item.confirmedHSCode);
    if (!hasHS) return;

    onUpdate(
      items.map((item) => ({
        description: item.originalDescription,
        normalizedDescription: item.improvedDescription,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        hsCode: item.confirmedHSCode,
      }))
    );
  }, [items]);

  // ── Handlers ────────────────────────────────────────────────────────────────

  /** Collapse a confirmed row so it shows a compact summary view. */
  const handleConfirm = (index: number) => {
    setItems((prev) =>
      prev.map((item, i) => (i !== index ? item : { ...item, isCollapsed: true }))
    );
  };

  /** Call the AI description improvement endpoint for a single line item. */
  const handleImproveDescription = async (index: number) => {
    const item = items[index];
    const sourceDescription = item.suggestedHSDescription || item.improvedDescription;
    if (!sourceDescription.trim()) {
      alert("No description available");
      return;
    }

    setImprovingIndexes((prev) => new Set(prev).add(index));
    try {
      const res = await improveDescription1({ description: sourceDescription });
      setItems((prev) =>
        prev.map((it, i) =>
          i !== index
            ? it
            : {
                ...it,
                improvedDescription: res.description,
                descriptionConfidence: getDescriptionConfidence(res.description),
              }
        )
      );
    } catch (err) {
      console.error("Improve description failed", err);
    } finally {
      setImprovingIndexes((prev) => {
        const next = new Set(prev);
        next.delete(index);
        return next;
      });
    }
  };

  /**
   * Call the HS classification endpoint using the improved description.
   * Preserves any manually entered confirmedHSCode — only fills it in if empty.
   */
  const handleClassifyHS = async (index: number) => {
    const item = items[index];
    if (!item.improvedDescription.trim()) {
      alert("Add description first");
      return;
    }

    setClassifyingIndexes((prev) => new Set(prev).add(index));
    try {
      const res = await autoClassify1({
        description: item.suggestedHSDescription || item.improvedDescription,
      });
      setItems((prev) =>
        prev.map((it, i) => {
          if (i !== index) return it;
          return {
            ...it,
            suggestedHSCode: res.suggested?.code || "",
            suggestedHSDescription:
              res.suggested?.description || res.hs_description || "",
            hsConfidence: (res.confidence || "LOW").toUpperCase() as
              | "LOW"
              | "MEDIUM"
              | "HIGH",
            // Only auto-populate confirmedHSCode if the user hasn't already set one.
            confirmedHSCode:
              it.confirmedHSCode && it.confirmedHSCode.length > 0
                ? it.confirmedHSCode
                : res.suggested?.code || "",
            alternatives: res.alternatives || [],
          };
        })
      );
    } catch (err) {
      console.error("Classification failed", err);
    } finally {
      setClassifyingIndexes((prev) => {
        const next = new Set(prev);
        next.delete(index);
        return next;
      });
    }
  };

  /** Generic field update handler; recalculates description confidence when the description changes. */
  const handleFieldChange = (
    index: number,
    field: keyof EditableLineItem,
    value: string
  ) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const updatedItem = { ...item, [field]: value };
        if (field === "improvedDescription") {
          updatedItem.descriptionConfidence = getDescriptionConfidence(value);
        }
        return updatedItem;
      })
    );
  };

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <Paper
      elevation={0}
      sx={{
        p: 3,
        borderRadius: "18px",
        border: "1px solid #e5e7eb",
        overflow: "hidden",
        backgroundColor: "#ffffff",
        boxShadow: "0 10px 30px rgba(15, 23, 42, 0.05)",
        mb: 4,
      }}
    >
      {/* Section header */}
      <Box sx={{ mb: 3 }}>
        <Typography sx={{ fontSize: 18, fontWeight: 700, color: "#0f172a" }}>
          Review & Confirm Product Classification
        </Typography>
        <Typography sx={{ fontSize: 13, color: "#64748b", mt: 0.5 }}>
          Improve product descriptions, run AI classification, and confirm HS codes before tariff analysis.
        </Typography>
      </Box>

      <Stack spacing={3}>
        {items.map((item, index) => {
          const isImproving   = improvingIndexes.has(index);
          const isClassifying = classifyingIndexes.has(index);
          /** True while either async operation is in flight — disables all action buttons. */
          const isItemBusy    = isImproving || isClassifying;

          return item.isCollapsed ? (
            // Collapsed (confirmed) view — compact green confirmation row
            <Box key={index}>
              <Box
                sx={{
                  p: 2,
                  borderRadius: "12px",
                  backgroundColor: "#ecfdf5",
                  border: "1px solid #bbf7d0",
                }}
              >
                <Typography sx={{ fontSize: 14, fontWeight: 600 }}>
                  ✅ HS Code Confirmed: {item.confirmedHSCode}
                </Typography>
                <Typography sx={{ fontSize: 12, color: "#065f46", mt: 0.5 }}>
                  {item.improvedDescription}
                </Typography>
                <Button
                  size="small"
                  sx={{ mt: 1 }}
                  onClick={() =>
                    setItems((prev) =>
                      prev.map((it, i) =>
                        i === index ? { ...it, isCollapsed: false } : it
                      )
                    )
                  }
                >
                  Edit
                </Button>
              </Box>
            </Box>
          ) : (
            // Expanded view — description editor, classifier, HS code fields
            <Box
              key={index}
              sx={{
                p: 3,
                borderRadius: "16px",
                border: "1px solid #e2e8f0",
                background: "linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)",
              }}
            >
              {/* Row header with action buttons */}
              <Box
                sx={{
                  display: "flex",
                  alignItems: { xs: "flex-start", md: "center" },
                  justifyContent: "space-between",
                  flexDirection: { xs: "column", md: "row" },
                  gap: 1,
                  mb: 1.5,
                }}
              >
                <Box>
                  <Typography sx={{ fontSize: 15, fontWeight: 700, color: "#0f172a" }}>
                    Product Item {index + 1}
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: "#64748b" }}>
                    Review AI-assisted classification for this line item
                  </Typography>
                </Box>

                <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ mb: 0.5 }}>
                  {/* Step 1: improve the raw description via LLM */}
                  <Button
                    variant="outlined"
                    disabled={isItemBusy}
                    onClick={() => handleImproveDescription(index)}
                    sx={secondaryButton}
                  >
                    {isImproving ? (
                      <>
                        <CircularProgress size={14} sx={{ mr: 1, color: "#64748b" }} />
                        Improving...
                      </>
                    ) : (
                      "✨ Improve Description"
                    )}
                  </Button>

                  {/* Step 2: classify an HS code from the improved description */}
                  <Button
                    variant="contained"
                    disabled={isItemBusy}
                    onClick={() => handleClassifyHS(index)}
                    sx={primaryButton}
                  >
                    {isClassifying ? (
                      <>
                        <CircularProgress size={14} sx={{ mr: 1, color: "white" }} />
                        Classifying...
                      </>
                    ) : (
                      "Classify HS Code"
                    )}
                  </Button>
                </Stack>
              </Box>

              <Grid container spacing={2.5} alignItems="stretch">
                {/* Read-only original description from the PO */}
                <Grid item xs={12} md={6}>
                  <Box
                    sx={{
                      p: 2,
                      borderRadius: "12px",
                      backgroundColor: "#f8fafc",
                      border: "1px solid #e2e8f0",
                      height: 90,
                      overflow: "hidden",
                    }}
                  >
                    <Typography
                      sx={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: "#475569",
                        mb: 0.75,
                        textTransform: "uppercase",
                        letterSpacing: "0.04em",
                      }}
                    >
                      Original Description
                    </Typography>
                    <Typography sx={{ fontSize: 16, fontWeight: 500, color: "#0f172a", lineHeight: 1.5 }}>
                      {item.originalDescription || "No description available"}
                    </Typography>
                  </Box>
                </Grid>

                {/* Editable improved description — user can refine before classifying */}
                <Grid item xs={12} md={6}>
                  <TextField
                    fullWidth multiline rows={4}
                    label="Improved Description"
                    value={item.improvedDescription}
                    onChange={(e) =>
                      handleFieldChange(index, "improvedDescription", e.target.value)
                    }
                    sx={{
                      ...inputSx,
                      "& .MuiOutlinedInput-root": {
                        ...inputSx["& .MuiOutlinedInput-root"],
                        height: 90,
                        alignItems: "flex-start",
                      },
                      "& textarea": { overflow: "auto" },
                    }}
                    helperText="Use a precise commercial description with product type, material, and intended use."
                  />
                </Grid>

                {/* AI-suggested HS code — read-only output of the classifier */}
                <Grid item xs={12} md={6}>
                  <TextField
                    fullWidth size="small"
                    label="AI Suggested HS Code"
                    value={item.suggestedHSCode}
                    InputProps={{ readOnly: true }}
                    sx={inputSx}
                    helperText="Generated from the improved product description."
                  />
                </Grid>

                {/* Editable confirmed HS code — pre-filled from the suggestion, overridable */}
                <Grid item xs={12} md={6}>
                  <TextField
                    fullWidth size="small"
                    label="Confirm or Override HS Code"
                    value={item.confirmedHSCode}
                    onChange={(e) =>
                      handleFieldChange(index, "confirmedHSCode", e.target.value)
                    }
                    sx={inputSx}
                    helperText="Edit only if your team already knows the correct classification."
                  />
                </Grid>

                {/* Alternative HS codes offered by the classifier — clickable chips */}
                {item.alternatives && item.alternatives.length > 0 && (
                  <Grid item xs={12}>
                    <Box sx={{ mt: 1 }}>
                      <Typography sx={{ fontSize: 12, color: "#64748b", mb: 0.5 }}>
                        Alternative Classifications
                      </Typography>
                      <Stack direction="row" spacing={1} flexWrap="wrap">
                        {/* Verification status chip */}
                        <Chip
                          label={item.confirmedHSCode ? "✅ Verified" : "⚠️ Needs Review"}
                          color={item.confirmedHSCode ? "success" : "warning"}
                          size="small"
                        />
                        {/* Selectable alternative codes — clicking sets confirmedHSCode */}
                        {item.alternatives.map((alt, idx) => {
                          const isSelected = item.confirmedHSCode === alt.code;
                          return (
                            <Chip
                              key={idx}
                              label={alt.code}
                              size="small"
                              variant={isSelected ? "filled" : "outlined"}
                              color={isSelected ? "primary" : "default"}
                              onClick={() =>
                                handleFieldChange(index, "confirmedHSCode", alt.code)
                              }
                              sx={{ cursor: "pointer" }}
                            />
                          );
                        })}
                      </Stack>
                    </Box>
                  </Grid>
                )}

                <Grid item xs={12}>
                  <Divider sx={{ my: 0.5 }} />
                </Grid>

                {/* Low-confidence warning — shown when description or HS code is too vague */}
                {(item.descriptionConfidence === "LOW" || item.hsConfidence === "LOW") && (
                  <Grid item xs={12}>
                    <Box
                      sx={{
                        mt: 0.5,
                        px: 1.5,
                        py: 1.25,
                        borderRadius: "12px",
                        backgroundColor: "#fef2f2",
                        border: "1px solid #fecaca",
                      }}
                    >
                      <Typography sx={{ fontSize: 12, color: "#b91c1c", fontWeight: 600 }}>
                        Warning: The description may be too vague for reliable HS classification.
                        Add more detail before continuing.
                      </Typography>
                    </Box>
                  </Grid>
                )}

                {/* Confirm button — disabled until an HS code is present */}
                <Grid item xs={12}>
                  <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 1 }}>
                    <Button
                      variant="contained"
                      sx={successButton}
                      onClick={() => handleConfirm(index)}
                      disabled={!item.confirmedHSCode || isItemBusy}
                    >
                      Confirm Classification
                    </Button>
                  </Box>
                </Grid>
              </Grid>
            </Box>
          );
        })}
      </Stack>
    </Paper>
  );
};

export default ProductValidationCard;
