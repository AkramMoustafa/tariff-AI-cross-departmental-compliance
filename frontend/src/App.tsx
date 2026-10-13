import { Box } from "@mui/material";
import { Routes, Route, Navigate } from "react-router-dom";
import Page from "./Supplier/page1"
import LandingPage from "./landingpage/landingpage";
import Dashboard from "./landingpage/output"
import SignIn from "./dashboard/SignIn";
import SignUp from "./dashboard/SignUp";
import SignIn1 from "./dashboard/SignIn1";
import SignUp1 from "./dashboard/SignUp1";
import NotFoundPage from "./landingpage/NotFoundPage";
import ExecutiveApp from "./compliance_team/C_suite/ExecutiveViewerApp"
import ProtectedRoute from "./components/ProtectedRoute";
import { RootRedirect } from "./compliance_team/routes";
import ComplianceApp from "./compliance_team/ComplianceApp";
import DepartmentOwnerApp from "./compliance_team/Department_Owner/DepartmentOwnerApp"
import ControlOwnerApp from "./compliance_team/Control_Owner/ControlOwnerApp";
import AuditorApp from "./compliance_team/Auditor/AuditorApp";
import TariffCalculatorPage from "./tariffs_engine/tariffs";
import DashboardAppLayout from "./tariffs_engine/AppLayout"
import Payment from "./Payments/CheckoutSection"
import PaymentSuccess from "./Payments/payment_success"
import { ClientSessionProvider } from "@/api/ClientSessionProvider";
import BillingPage from "./Payments/billing";
import PricingPage from "./Payments/PricingPage";
import TariffImpactMaterials from "./tariffs_engine/TariffHistory"
import HsLookup from "./tariffs_engine/HsLookup"
import TariffExposureSnapshot from "./tariffs_engine/TariffExposureSnapshot"
import PrePOReview from "./PO/PrePOReview"
import FinalAnalysisCard from "./PO/FinalAnalysisCard"
import TornadoChart from "./PO/TornadoChart"
import SupplyChainBlogPage from "./blogging/supply_chain_disruption"
import MarginRiskDashboard from "./Supplier/MarginRiskDashboard"
import SupplierRiskProfile from "./Supplier/SupplierRisk"
import SupplierRiskDirectory from "./Supplier/SupplierRiskDirectory"
import SupplierComparison from "./Supplier/SupplierComparison"
import SourcingMixOptimizer from "./Supplier/SourcingMixOptimizer"
import SupplierIntake from "./Supplier/InputSupplier"
import SupplierMarginImpact from "./Supplier/SupplierMarginImpact"
import SupplierRiskInsights from "./Supplier/AdvancedSupplier"
import SupplierPortfolioAnalysis from "./Supplier/SupplierPortfolioAnalysis"

import SupplierProfile from "./Supplier/supplier"
import Suppliers from "./Supplier/suppliers"
import SupplierRiskDashboard from "./Supplier/Trial"
import SupplierIntelligence from "./Supplier/s"
import ConfirmActionPage from "./PO/ConfirmActionPage"
import S1 from "./Supplier/insights"
import PurchaseOrderRiskPage from "./PO/new"
import SupplierAlerts from "./Supplier/notification"
import SupplyChainMap from "./Supplier/SupplyChainMap"
import ContactPage from "./dashboard/contact"
import SuccessPage from "./dashboard/SuccessPage"
import AnalyzeFlow from "./readiness/AnalyzeFlow"
import { SHOW_ADVANCED } from "./featureFlags";
export default function App() {
  return (
    <Box>

      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/signin1" element={<SignIn />} />
        <Route path="/signup1" element={<SignUp />} />
        <Route path="/signin" element={<SignIn1 />} />
        <Route path="/signup" element={<SignUp1 />} />
        <Route path="/redirect" element={<RootRedirect />} />

        {/* NEW Compliance App */}
        {SHOW_ADVANCED && (
          <Route
            path="/compliance/*"
            element={
              <ProtectedRoute>
                <ComplianceApp />
              </ProtectedRoute>
            }
          />
        )}
        <Route
          path="/success/*"
          element={

              <SuccessPage />

          }
        />

        <Route
          path="/pilot/*"
          element={

              <ContactPage />

          }
        />
        {SHOW_ADVANCED && (
          <Route
            path="/executive/*"
            element={
              <ProtectedRoute>
                <ExecutiveApp />
              </ProtectedRoute>
            }
          />
        )}
        {SHOW_ADVANCED && (
          <Route
            path="/Auditor/*"
            element={
              <ProtectedRoute>
                <AuditorApp />
              </ProtectedRoute>
            }
          />
        )}

        {SHOW_ADVANCED && (
          <Route
            path="/newpo"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <PurchaseOrderRiskPage />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}


        {SHOW_ADVANCED && (
          <Route
            path="/confirm"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <ConfirmActionPage />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}

        {SHOW_ADVANCED && (
          <Route
            path="/FinalOutputUI"
            element={<Dashboard />}
          />
        )}
        {SHOW_ADVANCED && (
          <Route
            path="/department_owner/*"
            element={
              <ProtectedRoute>
                <DepartmentOwnerApp />
              </ProtectedRoute>
            }
          />
        )}
        <Route
          path="/supply_chain_disruption/*"
          element={
              <SupplyChainBlogPage />
          }
        />
        {SHOW_ADVANCED && (
          <Route
            path="/control_owner/*"
            element={
              <ProtectedRoute>
                <ControlOwnerApp />
              </ProtectedRoute>
            }
          />
        )}


        {SHOW_ADVANCED && (
          <Route
            path="/page"
            element={<Page />}
          />
        )}

        {SHOW_ADVANCED && (
          <Route
            path="/maps"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <SupplyChainMap />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}

        <Route
          path="/tariffs"
          element={
            <ClientSessionProvider>
              <DashboardAppLayout>
                <TariffCalculatorPage />
              </DashboardAppLayout>
            </ClientSessionProvider>
          }
        />

        {SHOW_ADVANCED && (
          <Route
            path="/po"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <PrePOReview />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}

        {SHOW_ADVANCED && (
          <Route
            path="/suppliers/:supplierId"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <SupplierProfile />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}

        {SHOW_ADVANCED && (
          <Route
            path="/alerts"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <SupplierAlerts />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}

        {SHOW_ADVANCED && (
          <Route
            path="/s"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <SupplierIntelligence supplierId={35} />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}


        {SHOW_ADVANCED && (
          <Route
            path="/s1"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <S1 />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}

        {SHOW_ADVANCED && (
          <Route
            path="/SupplierIntake"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <SupplierIntake />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}
        {SHOW_ADVANCED && (
          <Route
            path="/suppliers"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <Suppliers />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}
        {SHOW_ADVANCED && (
          <Route
            path="/SupplierRiskInsights"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <SupplierRiskInsights />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}
        {SHOW_ADVANCED && (
          <Route
            path="/SupplierPortfolioAnalysis"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <SupplierPortfolioAnalysis />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}



        {SHOW_ADVANCED && (
          <Route
            path="/SupplierComparison"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <SupplierComparison />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}
        {SHOW_ADVANCED && (
          <Route
            path="/SourcingMixOptimizer"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <SourcingMixOptimizer />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}
        {SHOW_ADVANCED && (
          <Route
            path="/SupplierMarginImpact"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <SupplierMarginImpact />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}

        {SHOW_ADVANCED && (
          <Route
            path="/SupplierRiskDirectory"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <SupplierRiskDirectory />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}

        {SHOW_ADVANCED && (
          <Route path="/SupplierRiskProfile/:supplierId/" element={<SupplierRiskProfile />} />
        )}
        {SHOW_ADVANCED && (
          <Route
            path="/MarginRiskDashboard"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <MarginRiskDashboard />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}

        {SHOW_ADVANCED && (
          <Route
            path="/SupplierRiskDashboard"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <SupplierRiskDashboard />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}

        {SHOW_ADVANCED && (
          <Route
            path="/tariffs_history"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <TariffImpactMaterials />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}
        {SHOW_ADVANCED && (
          <Route
            path="/duties"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <TariffExposureSnapshot />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}


        <Route
          path="/payment"
          element={
            <ClientSessionProvider>
              <Payment />
            </ClientSessionProvider>
          }
        />


        <Route
          path="/payment/success"
          element={
            <ClientSessionProvider>
              <PaymentSuccess />
            </ClientSessionProvider>
          }
        />



        {SHOW_ADVANCED && (
          <Route
            path="/billing"
            element={
              <ClientSessionProvider>
                <BillingPage />
              </ClientSessionProvider>
            }
          />
        )}
        <Route
          path="/pricing"
          element={
            <ClientSessionProvider>
              <PricingPage />
            </ClientSessionProvider>
          }
        />

      {/* <Route path="/tariff" element={<TariffCalculator />} /> */}

        {/* Upload-first analysis flow — parallel to /po. */}
        {SHOW_ADVANCED && (
          <Route
            path="/analyze"
            element={
              <ClientSessionProvider>
                <DashboardAppLayout>
                  <AnalyzeFlow />
                </DashboardAppLayout>
              </ClientSessionProvider>
            }
          />
        )}

        <Route
          path="*"
          element={SHOW_ADVANCED ? <NotFoundPage /> : <Navigate to="/tariffs" replace />}
        />
      </Routes>
    </Box>
  );
}
