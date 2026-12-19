import React, { useCallback, useEffect, useState } from "react";
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import RefreshIcon from "@mui/icons-material/Refresh";
import { ADMIN_VERSION, AI_API_BASE_URL, API_BASE_URL } from "../../services/config.js";

function StatusDot({ status }) {
  const color =
    status === "ok" ? "#22c55e" : status === "error" ? "#ef4444" : "#94a3b8";
  return (
    <Box
      component="span"
      sx={{
        display: "inline-block",
        width: 8,
        height: 8,
        borderRadius: "50%",
        bgcolor: color,
        flexShrink: 0,
      }}
    />
  );
}

export default function VersionsButton() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [d1Health, setD1Health] = useState({ status: "loading", version: "..." });
  const [aiHealth, setAiHealth] = useState({ status: "loading", version: "..." });

  const fetchVersions = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    const qs = forceRefresh ? "?refresh=1" : "";

    const [d1Res, aiRes] = await Promise.allSettled([
      fetch(`${API_BASE_URL}/api/health`).then((r) => r.json()),
      fetch(`${AI_API_BASE_URL}/api/health${qs}`).then((r) => r.json()),
    ]);

    if (d1Res.status === "fulfilled" && d1Res.value?.success) {
      setD1Health({
        status: "ok",
        version: d1Res.value.data?.version || "unknown",
        database: d1Res.value.data?.database || "ai_affiliate",
      });
    } else {
      setD1Health({ status: "error", version: "err", database: null });
    }

    if (aiRes.status === "fulfilled" && aiRes.value?.success) {
      const d = aiRes.value.data || {};
      setAiHealth({
        status: "ok",
        version: d.version || "unknown",
        provider: d.ai_config?.provider || d.ai_provider || "unknown",
        source: d.ai_config_source || "default",
        model: d.ai_config?.default_model || null,
        hasRequestyKey: Boolean(d.has_requesty_key),
        hasOpenrouterKey: Boolean(d.has_openrouter_key),
      });
    } else {
      setAiHealth({ status: "error", version: "err" });
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    fetchVersions(false);
  }, [fetchVersions]);

  const rows = [
    {
      name: "ai-affiliate-mui-admin",
      role: "Giao diện Admin (Frontend)",
      version: ADMIN_VERSION,
      status: "ok",
      detail: "Bản build hiện tại đang chạy trên trình duyệt",
    },
    {
      name: "d1-manager-api",
      role: "API Database D1 & Auto-Migrate",
      version: d1Health.version,
      status: d1Health.status,
      detail:
        d1Health.status === "ok"
          ? `DB: ${d1Health.database || "ai_affiliate"}`
          : "Không kết nối được /api/health",
    },
    {
      name: "ai-affiliate-ai-worker",
      role: "AI Worker (Script / Image / Voice)",
      version: aiHealth.version,
      status: aiHealth.status,
      detail:
        aiHealth.status === "ok"
          ? `Provider: ${aiHealth.provider} · Config: ${aiHealth.source}${
              aiHealth.model ? ` · ${aiHealth.model}` : ""
            }`
          : "Không kết nối được /api/health",
    },
  ];

  const allOk = d1Health.status === "ok" && aiHealth.status === "ok";

  return (
    <>
      {/* Desktop compact version pill */}
      <Tooltip title="Xem phiên bản 3 thành phần hệ thống">
        <Chip
          size="small"
          variant="outlined"
          icon={<StatusDot status={loading ? "loading" : allOk ? "ok" : "error"} />}
          label={`UI ${ADMIN_VERSION} · API ${d1Health.version} · AI ${aiHealth.version}`}
          onClick={() => {
            setOpen(true);
            fetchVersions(true);
          }}
          sx={{
            display: { xs: "none", lg: "inline-flex" },
            height: 30,
            pl: 0.75,
            fontSize: "0.72rem",
            fontWeight: 600,
            borderColor: "divider",
            cursor: "pointer",
            "& .MuiChip-icon": { ml: 0.25, mr: -0.25 },
          }}
        />
      </Tooltip>

      {/* Tablet / Mobile icon button */}
      <Tooltip title={`Phiên bản: UI ${ADMIN_VERSION} · API ${d1Health.version} · AI ${aiHealth.version}`}>
        <IconButton
          size="small"
          onClick={() => {
            setOpen(true);
            fetchVersions(true);
          }}
          sx={{
            display: { xs: "inline-flex", lg: "none" },
            border: 1,
            borderColor: "divider",
            borderRadius: 2,
            p: 0.75,
          }}
        >
          <InfoOutlinedIcon fontSize="small" />
        </IconButton>
      </Tooltip>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        fullWidth
        maxWidth="xs"
        fullScreen={isMobile}
        PaperProps={{
          sx: {
            borderRadius: isMobile ? 0 : 3,
            bgcolor: "background.paper",
          },
        }}
      >
        <DialogTitle sx={{ pb: 1.25 }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between">
            <Box>
              <Typography variant="subtitle1" fontWeight={700}>
                Phiên bản hệ thống
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Kiểm tra trực tiếp từ /api/health
              </Typography>
            </Box>
            <IconButton size="small" onClick={() => setOpen(false)}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
        </DialogTitle>

        <Divider />

        <DialogContent sx={{ pt: 2 }}>
          <Stack spacing={1.5}>
            {rows.map((r) => (
              <Box
                key={r.name}
                sx={{
                  p: 1.5,
                  border: 1,
                  borderColor: "divider",
                  borderRadius: 2,
                }}
              >
                <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                  <Stack direction="row" alignItems="center" spacing={1} minWidth={0}>
                    <StatusDot status={r.status} />
                    <Typography variant="body2" fontWeight={700} noWrap>
                      {r.name}
                    </Typography>
                  </Stack>
                  <Chip
                    size="small"
                    label={r.version}
                    color={r.status === "ok" ? "primary" : r.status === "error" ? "error" : "default"}
                    sx={{ height: 22, fontWeight: 700, fontSize: "0.72rem" }}
                  />
                </Stack>
                <Typography variant="caption" color="text.secondary" display="block" mt={0.5}>
                  {r.role}
                </Typography>
                <Typography variant="caption" color="text.secondary" display="block" sx={{ opacity: 0.85 }}>
                  {r.detail}
                </Typography>
              </Box>
            ))}

            {aiHealth.status === "ok" && (
              <Stack direction="row" spacing={1} flexWrap="wrap" pt={0.5}>
                <Chip
                  size="small"
                  variant="outlined"
                  color={aiHealth.hasRequestyKey ? "success" : "default"}
                  label={`Requesty Key: ${aiHealth.hasRequestyKey ? "Có" : "Chưa có"}`}
                />
                <Chip
                  size="small"
                  variant="outlined"
                  color={aiHealth.hasOpenrouterKey ? "success" : "default"}
                  label={`OpenRouter Key: ${aiHealth.hasOpenrouterKey ? "Có" : "Chưa có"}`}
                />
              </Stack>
            )}
          </Stack>
        </DialogContent>

        <Divider />

        <DialogActions sx={{ px: 2.5, py: 1.5 }}>
          <Button
            size="small"
            startIcon={loading ? <CircularProgress size={14} /> : <RefreshIcon fontSize="small" />}
            onClick={() => fetchVersions(true)}
            disabled={loading}
          >
            Kiểm tra lại
          </Button>
          <Button size="small" variant="contained" onClick={() => setOpen(false)}>
            Đóng
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
