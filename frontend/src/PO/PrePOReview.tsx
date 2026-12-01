/**
 * PrePOReview.tsx — PrePOIntake
 *
 * Four-step Pre-Purchase Order intake wizard:
 *
 *   Step 1 – PO intake
 *             Upload a draft PO PDF for AI extraction, or fill fields manually.
 *             Covers supplier, origin/destination, incoterm, shipping method,
 *             line items, and shipment cost financials. Saved to the backend
 *             via savePO() which returns a poId used in later steps.
 *
 *   Step 2 – Product validation
 *             Runs each line item through ProductValidationCard to improve
 *             descriptions and classify HS codes before tariff analysis.
 *
 *   Step 3 – Tariff & cost analysis
 *             Passes validated items (with confirmed HS codes) to
 *             StaticDecisionCard which calls calculateDuty() per item and
 *             renders a landed-cost breakdown.
 *
 *   Step 4 – Trade risk analysis
 *             Calls predictPO() (ML delay model) and analyzePOAgent()
 *             (LangGraph multi-signal agent) then shows a RiskDecisionCard
 *             with a CTA to the human-in-the-loop POReviewPage.
 *
 * Steps 2–4 are gated behind a Collapse so the page stays focused.
 * Steps 2 and 3 require AI extraction (aiExtracted flag) to proceed.
 */
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  Grid,
  Stack,
  Divider,
  MenuItem,
  Skeleton,
  Snackbar,
  Alert,
} from "@mui/material";
import { Collapse } from "@mui/material";
import { extractPO, savePO, predictPO, analyzePOAgent } from "@/api/po";
import { COUNTRIES } from "@/constants/countries";
import StaticDecisionCard from "@/PO/TariffEstimator";
import ProductValidationCard from "./ProductValidationCard";
import RiskDecisionCard from "@/PO/RiskDecisionCard";
import { SHOW_ADVANCED } from "@/featureFlags";

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Look up an ISO-3166-1 alpha-2 code from a full country name.
 * Returns an empty string if the name is not found in the COUNTRIES list.
 */
function getCountryCode(name: string) {
  const match = COUNTRIES.find(
    (c) => c.name.toLowerCase() === name.toLowerCase()
  );
  return match ? match.code : "";
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function PrePOIntake() {
  const navigate = useNavigate();

  // ── Shared button style tokens ──────────────────────────────────────────────

  const baseButton = {
    textTransform: "none",
    borderRadius: "12px",
    fontWeight: 600,
    px: 2,
    py: 1,
    fontSize: 13,
  };

  const primaryButton = {
    ...baseButton,
    background: "linear-gradient(135deg, #1d4ed8, #2563eb)",
    color: "#fff",
  };

  const secondaryButton = {
    ...baseButton,
    border: "1px solid #e2e8f0",
    color: "#0f172a",
    backgroundColor: "#f8fafc",
    "&:hover": { backgroundColor: "#f1f5f9" },
  };

  /** Larger step CTA buttons used at the bottom of each wizard step. */
  const stepButtonSx = {
    ...primaryButton,
    mt: 2,
    px: 3,
    py: 1.2,
    fontSize: 14,
  };

  // ── State ───────────────────────────────────────────────────────────────────

  // PO logistics fields
  const [weight, setWeight]                   = useState("");
  const [routeType, setRouteType]             = useState("");
  const [productCategory, setProductCategory] = useState("");
  const [poId, setPoId]                       = useState<number | null>(null);
  const [total, setTotal]                     = useState("");
  const [showDetails, setShowDetails]         = useState(true);
  const [prediction, setPrediction]           = useState<any>(null);
  const [supplier, setSupplier]               = useState("");
  const [origin, setOrigin]                   = useState("");
  const [destination, setDestination]         = useState("");
  const [currency, setCurrency]               = useState("USD");
  const [incoterm, setIncoterm]               = useState("");

  // Extraction state
  const [aiExtracted, setAiExtracted]         = useState(false);
  const [uploadedFile, setUploadedFile]       = useState<File | null>(null);

  // Location fields (split from the combined "City, Country" inputs)
  const [originCity, setOriginCity]           = useState("");
  const [destinationCity, setDestinationCity] = useState("");

  // Shipment details
  const [shippingMethod, setShippingMethod]   = useState("");
  const [subtotal, setSubtotal]               = useState("");
  const [tax, setTax]                         = useState("");

  // Line items: raw from the form / extraction, validated with HS codes
  const [lineItems, setLineItems] = useState([
    { description: "", quantity: "", unitPrice: "" },
  ]);
  const [validatedItems, setValidatedItems] = useState([]);

  // Step visibility flags
  const [showStep3, setShowStep3]         = useState(false);
  const [showValidation, setShowValidation] = useState(false);
  const [showStep4, setShowStep4]         = useState(false);

  // Loading flags per step
  const [loading, setLoading]               = useState(false); // AI extraction
  const [freight, setFreight]               = useState("");
  const [isValidating, setIsValidating]     = useState(false);
  const [isTariffLoading, setIsTariffLoading] = useState(false);
  const [isRiskLoading, setIsRiskLoading]   = useState(false);
  const [isSaving, setIsSaving]             = useState(false);

  // Agent analysis result (from LangGraph)
  const [agentAnalysis, setAgentAnalysis] = useState<any>(null);

  // Toast notification
  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "error";
  }>({ open: false, message: "", severity: "success" });

  /**
   * Steps 2 and 3 require at least one successful AI extraction pass
   * to ensure the line items have been reviewed and HS codes are available.
   */
  const canProceedToTariff = aiExtracted;

  // ── Shared MUI style tokens ─────────────────────────────────────────────────

  const inputSx = {
    "& .MuiOutlinedInput-root": {
      borderRadius: "12px",
      backgroundColor: "#f8fafc",
      fontSize: 14,
      "& fieldset": { borderColor: "#e5e7eb" },
      "&:hover fieldset": { borderColor: "#cbd5e1" },
      "&.Mui-focused fieldset": { borderColor: "#1e3a8a", borderWidth: 1.5 },
    },
  };

  const sectionCard = {
    p: 4,
    borderRadius: "16px",
    border: "1px solid #e5e7eb",
    backgroundColor: "#ffffff",
    boxShadow: "0 6px 20px rgba(0,0,0,0.04)",
  };

  // ── Line item helpers ───────────────────────────────────────────────────────

  const addLineItem = () => {
    setLineItems([...lineItems, { description: "", quantity: "", unitPrice: "" }]);
  };

  const updateLineItem = (index: number, field: string, value: string) => {
    const updated = [...lineItems];
    updated[index] = { ...updated[index], [field]: value };
    setLineItems(updated);
  };

  // ── Handlers ────────────────────────────────────────────────────────────────

  /**
   * Stores the chosen file and resets the extraction flag so the user must
   * re-extract after replacing the file.
   */
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFile(file);
    setAiExtracted(false);
  };

  /**
   * Send the uploaded PDF to the extraction API and populate all form fields
   * from the structured JSON response. Sets aiExtracted to true on success,
   * which unlocks Steps 2 and 3.
   */
  const handleAIExtract = async () => {
    if (!uploadedFile) return;
    setLoading(true);
    try {
      const response = await extractPO(uploadedFile);
      const data = response.data || response.extraction || response;
      const po = data.po;
      const financials = data.financials;

      if (po.origin_city)         setOriginCity(po.origin_city);
      if (po.destination_city)    setDestinationCity(po.destination_city);
      if (po.shipping_method)     setShippingMethod(po.shipping_method);
      if (po.origin_country)      setOrigin(po.origin_country);
      if (po.destination_country) setDestination(po.destination_country);
      if (financials.subtotal)    setSubtotal(String(financials.subtotal));
      if (financials.tax)         setTax(String(financials.tax));
      if (financials.total)       setTotal(String(financials.total));
      if (financials.shipping)    setFreight(String(financials.shipping));

      if (po.items && Array.isArray(po.items)) {
        setLineItems(
          po.items.map((item: any) => ({
            description: item.description || "",
            quantity:    item.quantity   ? String(item.quantity)   : "",
            unitPrice:   item.unit_price ? String(item.unit_price) : "",
          }))
        );
      }

      setAiExtracted(true);
    } catch (err) {
      console.error("PO extraction failed", err);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Persist the current PO state to the backend.
   * Returns the saved PO record (including the assigned poId).
   * Throws on failure so callers can surface the error.
   */
  const handleSavePO = async () => {
    try {
      const payload = {
        supplier,
        origin_city:          originCity,
        origin_country:       origin,
        destination_city:     destinationCity,
        destination_country:  destination,
        shipping_method:      shippingMethod,
        items: lineItems.map((item) => ({
          description: item.description,
          quantity:    Number(item.quantity),
          unit_price:  Number(item.unitPrice),
        })),
        subtotal:         Number(subtotal),
        tax:              Number(tax),
        shipping:         Number(freight),
        total:            Number(total),
        weight:           Number(weight),
        route_type:       routeType,
        product_category: productCategory,
      };

      const res = await savePO(payload);
      setPoId(res.po_id);
      return res;
    } catch (err) {
      console.error("Save failed", err);
      throw err;
    }
  };

  /** Toggle the product validation panel (Step 2). */
  const handleVerifyProducts = () => {
    if (showValidation) {
      setShowValidation(false);
      return;
    }
    setIsValidating(true);
    setShowValidation(true);
    setTimeout(() => setIsValidating(false), 600);
  };

  /** Toggle the tariff analysis panel (Step 3). */
  const handleRunTariff = () => {
    if (showStep3) {
      setShowStep3(false);
      return;
    }
    setIsTariffLoading(true);
    setShowStep3(true);
    setTimeout(() => setIsTariffLoading(false), 800);
  };

  /**
   * Save the PO and show a toast confirming success or failure.
   * The poId returned from save is required before running risk analysis.
   */
  const handleExplicitSave = async () => {
    setIsSaving(true);
    try {
      await handleSavePO();
      setSnackbar({ open: true, message: "PO Saved Successfully", severity: "success" });
    } catch (err) {
      setSnackbar({ open: true, message: "Failed to save purchase order", severity: "error" });
    } finally {
      setIsSaving(false);
    }
  };

  /**
   * Run Step 4 risk analysis:
   *   1. ML delay prediction (predictPO)
   *   2. LangGraph multi-signal agent (analyzePOAgent) — failure is non-fatal;
   *      the card still renders with just the ML prediction.
   */
  const handleRunAnalysis = async () => {
    if (!poId) {
      setSnackbar({
        open: true,
        message: "Please save the purchase order first",
        severity: "error",
      });
      return;
    }

    setIsRiskLoading(true);
    try {
      const result = await predictPO(poId);
      setPrediction(result.prediction);

      // Agent analysis enriches the recommendation with reasoning and urgency.
      // A failure here should not block the ML prediction from being shown.
      try {
        const agentResult = await analyzePOAgent(poId);
        setAgentAnalysis(agentResult);
      } catch (agentErr) {
        console.error("Agent analysis failed", agentErr);
      }

      setShowStep4(true);
    } catch (err) {
      console.error("Prediction failed", err);
    } finally {
      setIsRiskLoading(false);
    }
  };

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <Box sx={{ maxWidth: 1200, mx: "auto", mt: 6, mb: 8, px: 3 }}>

      {/* ── Step 1: PO intake form ── */}
      <Box
        sx={{
          background: "#ffffff",
          borderRadius: "20px",
          p: 5,
          border: "1px solid #e5e7eb",
          boxShadow: "0 12px 40px rgba(0,0,0,0.05)",
        }}
      >
        {/* Page header */}
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            mb: 4,
          }}
        >
          <Box>
            <Typography
              sx={{
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: "1px",
                textTransform: "uppercase",
                color: "#64748b",
                mb: 1,
              }}
            >
              Trade Intake
            </Typography>
            <Typography sx={{ fontSize: 22, fontWeight: 700, mb: 1 }}>
              Create Pre-Purchase Review
            </Typography>
            <Typography sx={{ fontSize: 14, color: "#475569" }}>
              Upload a draft PO and extract structured trade data before review.
            </Typography>
          </Box>

          {/* Collapse toggle for the intake form */}
          <Button
            variant="text"
            onClick={() => setShowDetails(!showDetails)}
            sx={{
              textTransform: "none",
              fontSize: 13,
              fontWeight: 500,
              color: "#64748b",
              mt: 1,
              "&:hover": { backgroundColor: "transparent", color: "#1e3a8a" },
            }}
          >
            {showDetails ? "Hide ▲" : "🔍 Details ▼"}
          </Button>
        </Box>

        <Collapse in={showDetails}>
          {/* PDF upload zone — border turns blue once a file is selected */}
          <Paper
            elevation={0}
            sx={{
              ...sectionCard,
              border: uploadedFile ? "1px solid #2563eb" : "1px dashed #cbd5e1",
              backgroundColor: uploadedFile ? "#eff6ff" : "#f8fafc",
              textAlign: "center",
              mb: 5,
              transition: "all 0.3s ease",
            }}
          >
            {!uploadedFile ? (
              <>
                <Typography fontWeight={600} mb={1}>
                  Upload Draft PO (Optional)
                </Typography>
                <Typography fontSize={13} color="#64748b" mb={2}>
                  PDF only. AI extraction will auto-fill fields.
                </Typography>
                <Button component="label" sx={secondaryButton}>
                  Upload File
                  <input hidden type="file" onChange={handleFileChange} />
                </Button>
              </>
            ) : (
              <>
                <Typography fontWeight={600} mb={1}>
                  File Ready for Extraction
                </Typography>
                <Typography fontSize={14} fontWeight={500} color="#1e3a8a">
                  {uploadedFile.name}
                </Typography>
                <Typography fontSize={12} color="#64748b" mb={2}>
                  {(uploadedFile.size / 1024).toFixed(1)} KB
                </Typography>
                <Stack direction="row" spacing={2} justifyContent="center">
                  <Button component="label" sx={secondaryButton}>
                    Replace File
                    <input hidden type="file" onChange={handleFileChange} />
                  </Button>
                  <Button
                    onClick={() => setUploadedFile(null)}
                    sx={{ ...secondaryButton, color: "#dc2626", borderColor: "#fecaca" }}
                  >
                    Remove
                  </Button>
                </Stack>
              </>
            )}
          </Paper>

          {/* AI extraction trigger — disabled until a file is selected */}
          <Box
            sx={{
              mb: 5,
              p: 4,
              borderRadius: "16px",
              border: "1px solid #e5e7eb",
              backgroundColor: "#f9fafb",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 3,
            }}
          >
            <Box>
              <Typography fontWeight={600} mb={0.5}>
                AI Document Extraction
              </Typography>
              <Typography fontSize={13} color="#64748b">
                Automatically extract supplier, trade, and line-item data from the uploaded PO.
              </Typography>
            </Box>
            <Button
              onClick={handleAIExtract}
              disabled={!uploadedFile || loading}
              sx={{
                ...primaryButton,
                px: 4,
                py: 1.2,
                fontSize: 14,
                opacity: !uploadedFile ? 0.6 : 1,
              }}
            >
              {loading ? "Extracting..." : "Extract with AI"}
            </Button>
          </Box>

          {/* Pre-PO supplier and logistics fields */}
          <Paper elevation={0} sx={{ ...sectionCard, mb: 5 }}>
            <Typography sx={{ fontSize: 16, fontWeight: 600, mb: 3 }}>
              Pre-PO Details
            </Typography>
            <Grid container spacing={3}>
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth label="Supplier" size="small"
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  sx={inputSx}
                />
              </Grid>

              {/* Origin: "City, CountryCode" — split on comma into two state fields */}
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth label="Origin (City, Country)" size="small"
                  value={`${originCity}${origin ? ", " + origin : ""}`}
                  onChange={(e) => {
                    const parts = e.target.value.split(",");
                    setOriginCity(parts[0]?.trim() || "");
                    setOrigin(parts[1]?.trim().toUpperCase() || "");
                  }}
                  placeholder="e.g. Shenzhen, CN"
                  sx={inputSx}
                />
              </Grid>

              {/* Destination: normalise the country portion to an ISO code */}
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth label="Destination (City, Country)" size="small"
                  value={`${destinationCity}${destination ? ", " + destination : ""}`}
                  onChange={(e) => {
                    const parts = e.target.value.split(",");
                    setDestinationCity(parts[0]?.trim() || "");
                    setDestination(getCountryCode(parts[1]?.trim() || ""));
                  }}
                  placeholder="e.g. Rotterdam, NL"
                  sx={inputSx}
                />
              </Grid>

              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth label="Incoterm" size="small"
                  value={incoterm}
                  onChange={(e) => setIncoterm(e.target.value)}
                  sx={inputSx}
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth label="Shipping Method" size="small"
                  value={shippingMethod}
                  onChange={(e) => setShippingMethod(e.target.value)}
                  sx={inputSx}
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth label="Currency" size="small"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  sx={inputSx}
                />
              </Grid>
            </Grid>
          </Paper>

          {/* Line items — description, quantity, unit price per product */}
          <Paper elevation={0} sx={{ ...sectionCard, mb: 5 }}>
            <Typography sx={{ fontSize: 16, fontWeight: 600, mb: 3 }}>
              Line Items
            </Typography>

            {lineItems.map((item, index) => (
              <Box
                key={index}
                sx={{
                  p: 3,
                  borderRadius: "14px",
                  border: "1px solid #e5e7eb",
                  backgroundColor: "#f9fafb",
                  mb: 3,
                }}
              >
                <Grid container spacing={2}>
                  <Grid item xs={12} md={5}>
                    <TextField
                      fullWidth size="small" label="Description"
                      value={item.description} sx={inputSx}
                      onChange={(e) => updateLineItem(index, "description", e.target.value)}
                    />
                  </Grid>
                  <Grid item xs={12} md={2}>
                    <TextField
                      fullWidth size="small" label="Quantity" type="number"
                      value={item.quantity} sx={inputSx}
                      onChange={(e) => updateLineItem(index, "quantity", e.target.value)}
                    />
                  </Grid>
                  <Grid item xs={12} md={3}>
                    <TextField
                      fullWidth size="small" label="Unit Price" type="number"
                      value={item.unitPrice} sx={inputSx}
                      onChange={(e) => updateLineItem(index, "unitPrice", e.target.value)}
                    />
                  </Grid>
                </Grid>
              </Box>
            ))}

            <Button onClick={addLineItem} sx={secondaryButton}>
              + Add Line Item
            </Button>
          </Paper>

          {/* Shipment cost financials and ML-model inputs */}
          <Paper elevation={0} sx={{ ...sectionCard, mb: 5 }}>
            <Typography sx={{ fontSize: 16, fontWeight: 600, mb: 3 }}>
              Shipment Costs
            </Typography>
            <Grid container spacing={3}>
              <Grid item xs={12} md={3}>
                <TextField fullWidth label="Subtotal" size="small"
                  value={subtotal} onChange={(e) => setSubtotal(e.target.value)} sx={inputSx} />
              </Grid>
              <Grid item xs={12} md={3}>
                <TextField fullWidth label="Tax" size="small"
                  value={tax} onChange={(e) => setTax(e.target.value)} sx={inputSx} />
              </Grid>
              <Grid item xs={12} md={3}>
                <TextField fullWidth label="Shipping" size="small"
                  value={freight} onChange={(e) => setFreight(e.target.value)} sx={inputSx} />
              </Grid>
              <Grid item xs={12} md={3}>
                <TextField fullWidth label="Total" size="small"
                  value={total} onChange={(e) => setTotal(e.target.value)} sx={inputSx} />
              </Grid>
            </Grid>

            {/* Additional inputs consumed by the ML delay prediction model */}
            <Grid container spacing={3} sx={{ mt: 1 }}>
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth label="Total Weight (kg)" size="small" type="number" required
                  value={weight} onChange={(e) => setWeight(e.target.value)} sx={inputSx}
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  select fullWidth label="Route Type" size="small"
                  value={routeType} onChange={(e) => setRouteType(e.target.value)} sx={inputSx}
                >
                  <MenuItem value="Suez">Suez</MenuItem>
                  <MenuItem value="Panama">Panama</MenuItem>
                  <MenuItem value="Transpacific">Transpacific</MenuItem>
                  <MenuItem value="Transatlantic">Transatlantic</MenuItem>
                </TextField>
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  select fullWidth label="Product Category" size="small"
                  value={productCategory}
                  onChange={(e) => setProductCategory(e.target.value)}
                  sx={inputSx}
                >
                  <MenuItem value="Electronics">Electronics</MenuItem>
                  <MenuItem value="Pharmaceuticals">Pharmaceuticals</MenuItem>
                  <MenuItem value="Machinery">Machinery</MenuItem>
                  <MenuItem value="Food">Food</MenuItem>
                </TextField>
              </Grid>
            </Grid>
          </Paper>

          {/* Explicit save — must be done before Step 4 risk analysis */}
          <Box sx={{ mt: 3, display: "flex", alignItems: "center", gap: 2 }}>
            <Button
              onClick={handleExplicitSave}
              disabled={isSaving}
              sx={{ ...primaryButton, px: 4, py: 1.2, fontSize: 14 }}
            >
              {isSaving ? "Saving..." : "Save Purchase Order"}
            </Button>
            {poId && (
              <Typography sx={{ fontSize: 13, color: "#15803d", fontWeight: 500 }}>
                ✓ PO #{poId} saved
              </Typography>
            )}
          </Box>
        </Collapse>
      </Box>

      {/* ── Step 2: Product validation ── */}
      <Box sx={{ mt: 4 }}>
        <Divider sx={{ mb: 2 }} />
        <Typography sx={{ fontSize: 12, color: "#64748b", fontWeight: 600 }}>STEP 2</Typography>
        <Typography sx={{ fontSize: 20, fontWeight: 700 }}>Verify your products</Typography>
        <Typography sx={{ fontSize: 13, color: "#64748b", mt: 0.5 }}>
          Verify your products before running tariff analysis.
        </Typography>
        <Button
          disabled={!canProceedToTariff || isValidating}
          onClick={handleVerifyProducts}
          sx={{ ...stepButtonSx, opacity: !canProceedToTariff ? 0.6 : 1 }}
        >
          {isValidating ? "Verifying..." : "Verify Products →"}
        </Button>
      </Box>

      <Collapse in={showValidation}>
        <Box sx={{ mt: 2 }}>
          {isValidating ? (
            <Skeleton variant="rounded" height={120} sx={{ borderRadius: "16px" }} />
          ) : (
            <ProductValidationCard lineItems={lineItems} onUpdate={setValidatedItems} />
          )}
        </Box>
      </Collapse>

      {/* ── Step 3: Tariff & cost analysis ── */}
      <Box sx={{ mt: 4 }}>
        <Divider sx={{ mb: 2 }} />
        <Typography sx={{ fontSize: 12, color: "#64748b", fontWeight: 600 }}>STEP 3</Typography>
        <Typography sx={{ fontSize: 20, fontWeight: 700 }}>Tariff & Cost Analysis</Typography>
        <Typography sx={{ fontSize: 13, color: "#64748b", mt: 0.5 }}>
          Calculate tariffs for your product.
        </Typography>
        <Button
          disabled={!canProceedToTariff || isTariffLoading}
          onClick={handleRunTariff}
          sx={{ ...stepButtonSx, opacity: !canProceedToTariff ? 0.6 : 1 }}
        >
          {isTariffLoading ? "Analyzing Tariffs..." : "Run Tariff Analysis →"}
        </Button>
      </Box>

      <Collapse in={isTariffLoading || showStep3}>
        <Box sx={{ mt: 2 }}>
          {isTariffLoading ? (
            <Skeleton variant="rounded" height={200} sx={{ borderRadius: "16px" }} />
          ) : (
            // Pass validated items (with confirmed HS codes) to the tariff estimator.
            <StaticDecisionCard items={validatedItems} origin={origin} />
          )}
        </Box>
      </Collapse>

      {/* ── Step 4: Trade risk analysis ── */}
      {SHOW_ADVANCED && (
      <Box sx={{ mt: 4 }}>
        <Divider sx={{ mb: 2 }} />
        <Typography sx={{ fontSize: 12, color: "#64748b", fontWeight: 600 }}>STEP 4</Typography>
        <Typography sx={{ fontSize: 20, fontWeight: 700 }}>Trade Risk Analysis</Typography>
        <Typography sx={{ fontSize: 13, color: "#64748b", mt: 0.5 }}>
          Analyze geopolitical, weather, and supplier risk before approval.
        </Typography>
        <Button
          disabled={isRiskLoading}
          onClick={handleRunAnalysis}
          sx={stepButtonSx}
        >
          {isRiskLoading ? "Running Risk Analysis..." : "Run Risk Analysis →"}
        </Button>
      </Box>
      )}

      {SHOW_ADVANCED && (
      <Collapse in={isRiskLoading || showStep4}>
        <Box sx={{ mt: 2 }}>
          {isRiskLoading ? (
            <Skeleton variant="rounded" height={160} sx={{ borderRadius: "16px" }} />
          ) : (
            prediction && (
              <>
                {/* Risk summary card — threshold: >20d = HIGH, >10d = MEDIUM, else LOW */}
                <RiskDecisionCard
                  riskLevel={
                    prediction.delay > 20
                      ? "HIGH"
                      : prediction.delay > 10
                      ? "MEDIUM"
                      : "LOW"
                  }
                  delay={prediction.delay}
                  exposure={Number(total) || 0}
                  action={prediction.action}
                  onReviewClick={() =>
                    navigate("/po/review", {
                      state: {
                        poId,
                        supplier,
                        origin: originCity ? `${originCity}, ${origin}` : origin,
                        destination: destinationCity
                          ? `${destinationCity}, ${destination}`
                          : destination,
                        exposure: Number(total) || 0,
                        delay: prediction.delay,
                        riskLevel:
                          prediction.delay > 20
                            ? "HIGH"
                            : prediction.delay > 10
                            ? "MEDIUM"
                            : "LOW",
                        aiRecommendation: prediction.action,
                        agentReasoning: agentAnalysis?.decision?.reasoning,
                        agentUrgency:   agentAnalysis?.decision?.urgency,
                      },
                    })
                  }
                />

                {/* LangGraph agent recommendation panel — only rendered when agent call succeeded */}
                {agentAnalysis && (
                  <Paper
                    elevation={0}
                    sx={{
                      mt: 3,
                      p: 3,
                      borderRadius: "16px",
                      border: "1px solid #e5e7eb",
                      backgroundColor: "#ffffff",
                      boxShadow: "0 6px 20px rgba(0,0,0,0.04)",
                    }}
                  >
                    <Typography sx={{ fontSize: 16, fontWeight: 700, mb: 0.5 }}>
                      Agent Recommendation
                    </Typography>
                    <Typography sx={{ fontSize: 12, color: "#64748b", mb: 2 }}>
                      LangGraph agentic analysis — sanctions · geopolitical · weather · macro · ML
                    </Typography>
                    <Divider sx={{ mb: 2 }} />

                    {/* Urgency badge + recommended action */}
                    <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 1.5 }}>
                      <Box
                        sx={{
                          px: 1.5,
                          py: 0.5,
                          borderRadius: "8px",
                          fontSize: 11,
                          fontWeight: 700,
                          letterSpacing: "0.5px",
                          textTransform: "uppercase",
                          backgroundColor:
                            agentAnalysis.decision?.urgency === "CRITICAL" ? "#fef2f2" :
                            agentAnalysis.decision?.urgency === "HIGH"     ? "#fff7ed" :
                            agentAnalysis.decision?.urgency === "MEDIUM"   ? "#fefce8" : "#f0fdf4",
                          color:
                            agentAnalysis.decision?.urgency === "CRITICAL" ? "#dc2626" :
                            agentAnalysis.decision?.urgency === "HIGH"     ? "#ea580c" :
                            agentAnalysis.decision?.urgency === "MEDIUM"   ? "#ca8a04" : "#15803d",
                          border: "1px solid",
                          borderColor:
                            agentAnalysis.decision?.urgency === "CRITICAL" ? "#fecaca" :
                            agentAnalysis.decision?.urgency === "HIGH"     ? "#fed7aa" :
                            agentAnalysis.decision?.urgency === "MEDIUM"   ? "#fef08a" : "#bbf7d0",
                        }}
                      >
                        {agentAnalysis.decision?.urgency ?? "—"}
                      </Box>
                      <Typography
                        sx={{
                          fontSize: 13,
                          fontWeight: 700,
                          color: "#0f172a",
                          textTransform: "capitalize",
                        }}
                      >
                        {(agentAnalysis.decision?.recommendation ?? "").replace(/_/g, " ")}
                      </Typography>
                    </Stack>

                    {/* Agent's free-text reasoning narrative */}
                    <Box
                      sx={{
                        p: 2,
                        backgroundColor: "#eff6ff",
                        borderRadius: "12px",
                        border: "1px solid #bfdbfe",
                        mb: 3,
                      }}
                    >
                      <Typography sx={{ fontSize: 12, fontWeight: 600, color: "#1e40af", mb: 0.5 }}>
                        Reasoning
                      </Typography>
                      <Typography sx={{ fontSize: 13, color: "#1e3a8a", lineHeight: 1.6 }}>
                        {agentAnalysis.decision?.reasoning ?? "—"}
                      </Typography>
                    </Box>

                    {/* Per-signal risk scores from the agent's risk engine (0–1 → percentage) */}
                    <Typography
                      sx={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: "#64748b",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                        mb: 1.5,
                      }}
                    >
                      Risk Scores
                    </Typography>
                    <Grid container spacing={2} sx={{ mb: 3 }}>
                      {[
                        { label: "Geopolitical", value: agentAnalysis.risks?.geo_risk,     color: "#dc2626" },
                        { label: "Weather",      value: agentAnalysis.risks?.weather_risk,  color: "#d97706" },
                        { label: "Macro",        value: agentAnalysis.risks?.macro_risk,    color: "#7c3aed" },
                      ].map(({ label, value, color }) => (
                        <Grid item xs={4} key={label}>
                          <Box
                            sx={{
                              p: 2,
                              backgroundColor: "#f8fafc",
                              borderRadius: "12px",
                              border: "1px solid #e5e7eb",
                              textAlign: "center",
                            }}
                          >
                            <Typography sx={{ fontSize: 11, color: "#64748b", mb: 0.5 }}>
                              {label}
                            </Typography>
                            <Typography sx={{ fontSize: 20, fontWeight: 700, color }}>
                              {value != null ? `${(value * 100).toFixed(0)}%` : "—"}
                            </Typography>
                          </Box>
                        </Grid>
                      ))}
                    </Grid>

                    {/* Alternative mitigation actions suggested by the agent */}
                    {agentAnalysis.decision?.alternatives?.length > 0 && (
                      <>
                        <Typography
                          sx={{
                            fontSize: 12,
                            fontWeight: 600,
                            color: "#64748b",
                            textTransform: "uppercase",
                            letterSpacing: "0.5px",
                            mb: 1.5,
                          }}
                        >
                          Alternative Actions
                        </Typography>
                        <Stack spacing={1}>
                          {agentAnalysis.decision.alternatives.map(
                            (alt: string, i: number) => (
                              <Box
                                key={i}
                                sx={{
                                  p: 1.5,
                                  backgroundColor: "#f8fafc",
                                  borderRadius: "10px",
                                  border: "1px solid #e5e7eb",
                                }}
                              >
                                <Typography sx={{ fontSize: 13, color: "#475569" }}>
                                  {alt}
                                </Typography>
                              </Box>
                            )
                          )}
                        </Stack>
                      </>
                    )}
                  </Paper>
                )}
              </>
            )
          )}
        </Box>
      </Collapse>
      )}

      {/* Toast notification for save success / failure */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
          severity={snackbar.severity}
          variant="filled"
          sx={{ borderRadius: "12px", fontSize: 13 }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
