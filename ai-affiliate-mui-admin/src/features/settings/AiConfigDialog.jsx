import React, { useEffect, useState } from "react";
import {
  Alert,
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
  InputAdornment,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import TuneOutlinedIcon from "@mui/icons-material/TuneOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import { d1Api } from "../../services/d1Api.js";
import ElevenLabsAccountsPanel from "./ElevenLabsAccountsPanel.jsx";
import LlmAccountsPanel from "./LlmAccountsPanel.jsx";

const BASE_URL_PRESETS = [
  { label: "Requesty US", url: "https://router.us.requesty.ai/v1" },
  { label: "Requesty Global", url: "https://router.requesty.ai/v1" },
  { label: "Requesty EU", url: "https://router.eu.requesty.ai/v1" },
  { label: "Requesty AP", url: "https://router.ap.requesty.ai/v1" },
  { label: "OpenRouter", url: "https://openrouter.ai/api/v1" },
];

const LLM_MODEL_PRESETS = [
  { label: "gemma-4-31b-it (Free)", value: "google/gemma-4-31b-it" },
  { label: "gemini-3.1-flash-lite", value: "google/gemini-3.1-flash-lite" },
  { label: "gemini-4-hydrogen", value: "google/gemini-4-hydrogen" },
];

const IMAGE_MODELS = [
  { value: "@cf/black-forest-labs/flux-1-schnell", label: "FLUX.1 Schnell (172.8 Neurons · Nhanh, rẻ)" },
  { value: "@cf/black-forest-labs/flux-2-klein-4b", label: "FLUX.2 Klein 4B (~500 Neurons · Ảnh tham chiếu)" },
  { value: "@cf/black-forest-labs/flux-2-klein-9b", label: "FLUX.2 Klein 9B (~1364 Neurons · Cân bằng)" },
  { value: "@cf/black-forest-labs/flux-2-dev", label: "FLUX.2 Dev (~2500 Neurons · Chất lượng cao)" },
];

const DEFAULT_FORM = {
  provider: "requesty",
  base_url: "https://router.us.requesty.ai/v1",
  default_model: "google/gemma-4-31b-it",
  image_enhance_model: "google/gemma-4-31b-it",
  image_model: "@cf/black-forest-labs/flux-1-schnell",
  has_requesty_key: false,
  requesty_key_hint: null,
  has_openrouter_key: false,
  openrouter_key_hint: null,
  updated_at: null,
};

export default function AiConfigDialog({ open, onClose, onNotify }) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  const [form, setForm] = useState(DEFAULT_FORM);
  const [requestyKeyInput, setRequestyKeyInput] = useState("");
  const [openrouterKeyInput, setOpenrouterKeyInput] = useState("");
  const [showRequestyKey, setShowRequestyKey] = useState(false);
  const [showOpenrouterKey, setShowOpenrouterKey] = useState(false);
  const [tab, setTab] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError("");
    setRequestyKeyInput("");
    setOpenrouterKeyInput("");
    d1Api
      .getAiConfig()
      .then((res) => {
        if (!active) return;
        const d = res?.data || {};
        setForm({
          provider: d.provider || DEFAULT_FORM.provider,
          base_url: d.base_url || DEFAULT_FORM.base_url,
          default_model: d.default_model || DEFAULT_FORM.default_model,
          image_enhance_model: d.image_enhance_model || DEFAULT_FORM.image_enhance_model,
          image_model: d.image_model || DEFAULT_FORM.image_model,
          has_requesty_key: Boolean(d.has_requesty_key),
          requesty_key_hint: d.requesty_key_hint || null,
          has_openrouter_key: Boolean(d.has_openrouter_key),
          openrouter_key_hint: d.openrouter_key_hint || null,
          updated_at: d.updated_at || null,
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Không tải được cấu hình AI từ D1.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  const handleSave = async () => {
    setSaving(true);
    setError("");
    try {
      const payload = {
        provider: form.provider,
        base_url: form.base_url,
        default_model: form.default_model,
        image_enhance_model: form.image_enhance_model,
        image_model: form.image_model,
      };
      if (requestyKeyInput.trim()) {
        payload.requesty_api_key = requestyKeyInput.trim();
      }
      if (openrouterKeyInput.trim()) {
        payload.openrouter_api_key = openrouterKeyInput.trim();
      }

      const res = await d1Api.updateAiConfig(payload);
      if (res?.data) {
        setForm((prev) => ({ ...prev, ...res.data }));
      }
      setRequestyKeyInput("");
      setOpenrouterKeyInput("");
      onNotify?.("Đã lưu cấu hình AI & API Key (mã hóa AES-GCM) vào D1!");
      onClose?.();
    } catch (err) {
      setError(err?.message || "Lưu cấu hình AI thất bại.");
    } finally {
      setSaving(false);
    }
  };

  const handleClearKey = async (which) => {
    setSaving(true);
    setError("");
    try {
      const payload =
        which === "requesty" ? { clear_requesty_key: true } : { clear_openrouter_key: true };
      const res = await d1Api.updateAiConfig(payload);
      if (res?.data) {
        setForm((prev) => ({ ...prev, ...res.data }));
      }
      onNotify?.(`Đã xóa ${which === "requesty" ? "Requesty" : "OpenRouter"} API Key khỏi D1.`);
    } catch (err) {
      setError(err?.message || "Xóa API key thất bại.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth="sm"
      fullScreen={isMobile}
      PaperProps={{
        sx: {
          borderRadius: isMobile ? 0 : 3,
          bgcolor: "background.paper",
        },
      }}
    >
      <DialogTitle sx={{ pb: 1.5 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <TuneOutlinedIcon fontSize="small" color="primary" />
            <Box>
              <Typography variant="subtitle1" fontWeight={700} lineHeight={1.2}>
                Cấu hình Model AI (D1)
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Dùng chung cho tất cả route — API key được mã hóa AES-GCM
              </Typography>
            </Box>
          </Stack>
          <IconButton size="small" onClick={onClose} disabled={saving}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      </DialogTitle>

      <Divider />

      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v)}
        variant="fullWidth"
        sx={{ minHeight: 42, borderBottom: 1, borderColor: "divider" }}
      >
        <Tab label="Model chung" sx={{ minHeight: 42, fontSize: "0.78rem", fontWeight: 600 }} />
        <Tab label="LLM (Đa TK)" sx={{ minHeight: 42, fontSize: "0.78rem", fontWeight: 600 }} />
        <Tab label="ElevenLabs (Đa TK)" sx={{ minHeight: 42, fontSize: "0.78rem", fontWeight: 600 }} />
      </Tabs>

      <DialogContent sx={{ pt: 2.5 }}>
        {tab === 1 ? (
          <LlmAccountsPanel active={open && tab === 1} onNotify={onNotify} />
        ) : tab === 2 ? (
          <ElevenLabsAccountsPanel active={open && tab === 2} onNotify={onNotify} />
        ) : (
        {loading ? (
          <Stack alignItems="center" justifyContent="center" py={5} spacing={1.5}>
            <CircularProgress size={28} />
            <Typography variant="caption" color="text.secondary">
              Đang đọc cấu hình từ D1...
            </Typography>
          </Stack>
        ) : (
          <Stack spacing={2.25}>
            {error && (
              <Alert severity="error" variant="outlined">
                {error}
              </Alert>
            )}

            <TextField
              select
              label="Nhà cung cấp chính (Provider)"
              value={form.provider}
              onChange={(e) => {
                const next = e.target.value;
                setForm((f) => ({
                  ...f,
                  provider: next,
                  base_url:
                    next === "openrouter"
                      ? "https://openrouter.ai/api/v1"
                      : next === "requesty"
                      ? "https://router.us.requesty.ai/v1"
                      : f.base_url,
                }));
              }}
              fullWidth
              size="small"
            >
              <MenuItem value="requesty">Requesty (Endpoint US)</MenuItem>
              <MenuItem value="openrouter">OpenRouter</MenuItem>
            </TextField>

            <Box>
              <TextField
                label="Base URL (Endpoint)"
                value={form.base_url}
                onChange={(e) => setForm((f) => ({ ...f, base_url: e.target.value }))}
                fullWidth
                size="small"
                placeholder="https://router.us.requesty.ai/v1"
                helperText="Tự động khớp theo provider hoặc chọn nhanh bên dưới"
              />
              <Stack direction="row" flexWrap="wrap" gap={0.75} mt={1}>
                {BASE_URL_PRESETS.map((p) => (
                  <Chip
                    key={p.url}
                    label={p.label}
                    size="small"
                    variant={form.base_url === p.url ? "filled" : "outlined"}
                    color={form.base_url === p.url ? "primary" : "default"}
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        base_url: p.url,
                        provider: p.url.includes("openrouter.ai")
                          ? "openrouter"
                          : p.url.includes("requesty.ai")
                          ? "requesty"
                          : f.provider,
                      }))
                    }
                  />
                ))}
              </Stack>
            </Box>

            <Divider />

            <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ letterSpacing: 0.4 }}>
              API KEYS (LƯU MÃ HÓA AES-GCM TRONG D1)
            </Typography>

            <Box>
              <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.75}>
                <Typography variant="caption" color="text.secondary">
                  Requesty API Key
                </Typography>
                <Stack direction="row" spacing={0.5} alignItems="center">
                  <Chip
                    size="small"
                    label={
                      form.has_requesty_key
                        ? `Đã lưu: ${form.requesty_key_hint || "****"}`
                        : "Chưa lưu"
                    }
                    color={form.has_requesty_key ? "success" : "default"}
                    variant="outlined"
                    sx={{ height: 22, fontSize: "0.7rem" }}
                  />
                  {form.has_requesty_key && (
                    <IconButton size="small" onClick={() => handleClearKey("requesty")} disabled={saving}>
                      <DeleteOutlineIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  )}
                </Stack>
              </Stack>
              <TextField
                fullWidth
                size="small"
                type={showRequestyKey ? "text" : "password"}
                value={requestyKeyInput}
                onChange={(e) => setRequestyKeyInput(e.target.value)}
                placeholder={
                  form.has_requesty_key
                    ? "Để trống nếu giữ nguyên key cũ..."
                    : "Dán rqsty-sk-... để lưu vào D1"
                }
                autoComplete="new-password"
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        onClick={() => setShowRequestyKey((v) => !v)}
                        edge="end"
                      >
                        {showRequestyKey ? (
                          <VisibilityOffOutlinedIcon fontSize="small" />
                        ) : (
                          <VisibilityOutlinedIcon fontSize="small" />
                        )}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
            </Box>

            <Box>
              <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.75}>
                <Typography variant="caption" color="text.secondary">
                  OpenRouter API Key
                </Typography>
                <Stack direction="row" spacing={0.5} alignItems="center">
                  <Chip
                    size="small"
                    label={
                      form.has_openrouter_key
                        ? `Đã lưu: ${form.openrouter_key_hint || "****"}`
                        : "Chưa lưu"
                    }
                    color={form.has_openrouter_key ? "success" : "default"}
                    variant="outlined"
                    sx={{ height: 22, fontSize: "0.7rem" }}
                  />
                  {form.has_openrouter_key && (
                    <IconButton size="small" onClick={() => handleClearKey("openrouter")} disabled={saving}>
                      <DeleteOutlineIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  )}
                </Stack>
              </Stack>
              <TextField
                fullWidth
                size="small"
                type={showOpenrouterKey ? "text" : "password"}
                value={openrouterKeyInput}
                onChange={(e) => setOpenrouterKeyInput(e.target.value)}
                placeholder={
                  form.has_openrouter_key
                    ? "Để trống nếu giữ nguyên key cũ..."
                    : "Dán sk-or-v1-... để lưu vào D1"
                }
                autoComplete="new-password"
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        onClick={() => setShowOpenrouterKey((v) => !v)}
                        edge="end"
                      >
                        {showOpenrouterKey ? (
                          <VisibilityOffOutlinedIcon fontSize="small" />
                        ) : (
                          <VisibilityOutlinedIcon fontSize="small" />
                        )}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
            </Box>

            <Divider />

            <Box>
              <TextField
                label="Model viết kịch bản (default_model)"
                value={form.default_model}
                onChange={(e) => setForm((f) => ({ ...f, default_model: e.target.value }))}
                fullWidth
                size="small"
                placeholder="google/gemma-4-31b-it"
                helperText="Gõ bất kỳ model ID nào hoặc chọn nhanh bên dưới"
              />
              <Stack direction="row" flexWrap="wrap" gap={0.75} mt={1}>
                {LLM_MODEL_PRESETS.map((m) => (
                  <Chip
                    key={`def-${m.value}`}
                    label={m.label}
                    size="small"
                    variant={form.default_model === m.value ? "filled" : "outlined"}
                    color={form.default_model === m.value ? "primary" : "default"}
                    onClick={() => setForm((f) => ({ ...f, default_model: m.value }))}
                  />
                ))}
              </Stack>
            </Box>

            <Box>
              <TextField
                label="Model tối ưu prompt ảnh (image_enhance_model)"
                value={form.image_enhance_model}
                onChange={(e) => setForm((f) => ({ ...f, image_enhance_model: e.target.value }))}
                fullWidth
                size="small"
                placeholder="google/gemma-4-31b-it"
                helperText="Chuyển ghi chú tiếng Việt sang prompt tiếng Anh trước khi gọi FLUX"
              />
              <Stack direction="row" flexWrap="wrap" gap={0.75} mt={1}>
                {LLM_MODEL_PRESETS.map((m) => (
                  <Chip
                    key={`img-${m.value}`}
                    label={m.label}
                    size="small"
                    variant={form.image_enhance_model === m.value ? "filled" : "outlined"}
                    color={form.image_enhance_model === m.value ? "primary" : "default"}
                    onClick={() => setForm((f) => ({ ...f, image_enhance_model: m.value }))}
                  />
                ))}
              </Stack>
            </Box>

            <TextField
              select
              label="Model tạo ảnh Cloudflare (image_model)"
              value={form.image_model}
              onChange={(e) => setForm((f) => ({ ...f, image_model: e.target.value }))}
              fullWidth
              size="small"
            >
              {IMAGE_MODELS.map((m) => (
                <MenuItem key={m.value} value={m.value}>
                  {m.label}
                </MenuItem>
              ))}
            </TextField>

            {form.updated_at && (
              <Typography variant="caption" color="text.secondary">
                Cập nhật gần nhất: {form.updated_at} (UTC)
              </Typography>
            )}
          </Stack>
        )}
        )}
      </DialogContent>

      <Divider />

      <DialogActions sx={{ px: 2.5, py: 1.75 }}>
        <Button onClick={onClose} disabled={saving} color="inherit">
          Đóng
        </Button>
        {tab === 0 && (
          <Button
            variant="contained"
            startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <SaveOutlinedIcon fontSize="small" />}
            onClick={handleSave}
            disabled={loading || saving}
          >
            {saving ? "Đang lưu..." : "Lưu vào D1"}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
