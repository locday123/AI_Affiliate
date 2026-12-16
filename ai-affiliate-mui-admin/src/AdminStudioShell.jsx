import React, { useState } from "react";
import {
  Alert,
  AppBar,
  Box,
  Chip,
  Container,
  Snackbar,
  Stack,
  Tab,
  Tabs,
  Toolbar,
  Typography,
} from "@mui/material";
import VideoLibraryIcon from "@mui/icons-material/VideoLibrary";
import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh";
import ScienceIcon from "@mui/icons-material/Science";
import VideosTab from "./features/videos/VideosTab.jsx";
import PromptsTab from "./features/prompts/PromptsTab.jsx";
import AiSandboxPage from "./features/sandbox/AiSandboxPage.jsx";

export default function AdminStudioShell({
  videos = [],
  products = [],
  prompts = [],
  auto24hConfig,
  onSaveAuto24hConfig,
  onFetchProductHashtags,
  onCreateVideo,
  onDeleteVideo,
  onRunDueNow,
  onCreatePrompt,
  onUpdatePrompt,
  onDeletePrompt,
  initialTab = "videos",
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [toast, setToast] = useState({
    open: false,
    message: "",
    severity: "info",
  });

  const handleNotify = (message, severity = "info") => {
    setToast({
      open: true,
      message: String(message || ""),
      severity,
    });
  };

  const handleCloseToast = (_, reason) => {
    if (reason === "clickaway") return;
    setToast((prev) => ({ ...prev, open: false }));
  };

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default", color: "text.primary" }}>
      <AppBar position="sticky" elevation={0} color="default" sx={{ borderBottom: 1, borderColor: "divider" }}>
        <Toolbar sx={{ gap: 2, flexWrap: "wrap" }}>
          <Typography variant="h6" fontWeight={700} sx={{ mr: 1 }}>
            AI Affiliate Studio
          </Typography>

          <Tabs
            value={activeTab}
            onChange={(_, nextValue) => setActiveTab(nextValue)}
            textColor="primary"
            indicatorColor="primary"
            variant="scrollable"
            scrollButtons="auto"
          >
            <Tab
              value="videos"
              icon={<VideoLibraryIcon fontSize="small" />}
              iconPosition="start"
              label="Kịch bản & Video"
            />
            <Tab
              value="prompts"
              icon={<AutoFixHighIcon fontSize="small" />}
              iconPosition="start"
              label="Prompts AI"
            />
            <Tab
              value="sandbox"
              icon={<ScienceIcon fontSize="small" />}
              iconPosition="start"
              label={
                <Stack direction="row" spacing={0.75} alignItems="center">
                  <span>Test AI &amp; Token</span>
                  <Chip label="Sandbox" size="small" color="secondary" variant="outlined" />
                </Stack>
              }
            />
          </Tabs>
        </Toolbar>
      </AppBar>

      <Container maxWidth="xl" sx={{ py: 3 }}>
        {activeTab === "videos" && (
          <VideosTab
            items={videos}
            products={products}
            prompts={prompts}
            auto24hConfig={auto24hConfig}
            onSaveAuto24hConfig={onSaveAuto24hConfig}
            onFetchProductHashtags={onFetchProductHashtags}
            onCreate={onCreateVideo}
            onDelete={onDeleteVideo}
            onRunDueNow={onRunDueNow}
            onNotify={handleNotify}
          />
        )}

        {activeTab === "prompts" && (
          <PromptsTab
            items={prompts}
            onCreate={onCreatePrompt}
            onUpdate={onUpdatePrompt}
            onDelete={onDeletePrompt}
          />
        )}

        {activeTab === "sandbox" && (
          <AiSandboxPage
            products={products}
            prompts={prompts}
            onNotify={handleNotify}
          />
        )}
      </Container>

      <Snackbar
        open={toast.open}
        autoHideDuration={4000}
        onClose={handleCloseToast}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          onClose={handleCloseToast}
          severity={toast.severity}
          variant="filled"
          sx={{ width: "100%" }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
