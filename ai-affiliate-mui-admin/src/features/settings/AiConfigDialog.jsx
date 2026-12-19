import React, { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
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
import { d1Api } from "../../services/d1Api.js";
import ElevenLabsAccountsPanel from "./ElevenLabsAccountsPanel.jsx";
import LlmAccountsPanel from "./LlmAccountsPanel.jsx";

const IMAGE_MODELS = [
  { value: "@cf/black-forest-labs/flux-1-schnell", label: "FLUX.1 Schnell (172.8 Neurons · Nhanh, rẻ)" },
  { value: "@cf/black-forest-labs/flux-2-klein-4b", label: "FLUX.2 Klein 4B (~500 Neurons · Ảnh tham chiếu)" },
  { value: "@cf/black-forest-labs/flux-2-klein-9b", label: "FLUX.2 Klein 9B (~1364 Neurons · Cân bằng)" },
  { value: "@cf/black-forest-labs/flux-2-dev", label: "FLUX.2 Dev (~2500 Neurons · Chất lượng cao)" },
];

export default function AiConfigDialog({ open, onClose, onNotify }) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  const [tab, setTab] = useState(0);
  const [imageModel, setImageModel] = useState("@cf/black-forest-labs/flux-1-schnell");
  const [updatedAt, setUpdatedAt] = useState(null);
  const [loadingImage, setLoadingImage] = useState(false);
  const [savingImage, setSavingImage] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || tab !== 2) return;
    let active = true;
    setLoadingImage(true);
    setError("");
    d1Api
      .getAiConfig()
      .then((res) => {
        if (!active) return;
        const d = res?.data || {};
        setImageModel(d.image_model || "@cf/black-forest-labs/flux-1-schnell");
        setUpdatedAt(d.updated_at || null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Không tải được model ảnh từ D1.");
      })
      .finally(() => {
        if (active) setLoadingImage(false);
      });
    return () => {
      active = false;
    };
  }, [open, tab]);

  const handleSaveImageModel = async () => {
    setSavingImage(true);
    setError("");
    try {
      const res = await d1Api.updateAiConfig({ image_model: imageModel });
      if (res?.data?.updated_at) {
        setUpdatedAt(res.data.updated_at);
      }
      onNotify?.("Đã lưu model tạo ảnh FLUX vào D1!");
    } catch (err) {
      setError(err?.message || "Lưu model tạo ảnh thất bại.");
    } finally {
      setSavingImage(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={savingImage ? undefined : onClose}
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
                Cấu hình AI (Đa tài khoản D1)
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Ưu tiên theo Priority — tự chuyển tài khoản dự phòng khi hết quota
              </Typography>
            </Box>
          </Stack>
          <IconButton size="small" onClick={onClose} disabled={savingImage}>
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
        <Tab label="LLM (Đa TK)" sx={{ minHeight: 42, fontSize: "0.78rem", fontWeight: 600 }} />
        <Tab label="ElevenLabs (Đa TK)" sx={{ minHeight: 42, fontSize: "0.78rem", fontWeight: 600 }} />
        <Tab label="Ảnh (FLUX)" sx={{ minHeight: 42, fontSize: "0.78rem", fontWeight: 600 }} />
      </Tabs>

      <DialogContent sx={{ pt: 2.5 }}>
        {tab === 0 && (
          <LlmAccountsPanel active={open && tab === 0} onNotify={onNotify} />
        )}

        {tab === 1 && (
          <ElevenLabsAccountsPanel active={open && tab === 1} onNotify={onNotify} />
        )}

        {tab === 2 && (
          loadingImage ? (
            <Stack alignItems="center" justifyContent="center" py={4} spacing={1.25}>
              <CircularProgress size={24} />
              <Typography variant="caption" color="text.secondary">
                Đang tải cấu hình ảnh từ D1...
              </Typography>
            </Stack>
          ) : (
            <Stack spacing={2}>
              {error && (
                <Alert severity="error" variant="outlined">
                  {error}
                </Alert>
              )}

              <Typography variant="caption" color="text.secondary">
                Chọn model FLUX mặc định khi tạo ảnh. Danh sách tài khoản Cloudflare Workers AI (đa TK)
                được quản lý trong mục <strong>Kịch bản &amp; Video → Tab 2 → ⚙</strong>.
              </Typography>

              <TextField
                select
                label="Model tạo ảnh Cloudflare (image_model)"
                value={imageModel}
                onChange={(e) => setImageModel(e.target.value)}
                fullWidth
                size="small"
              >
                {IMAGE_MODELS.map((m) => (
                  <MenuItem key={m.value} value={m.value}>
                    {m.label}
                  </MenuItem>
                ))}
              </TextField>

              {updatedAt && (
                <Typography variant="caption" color="text.secondary">
                  Cập nhật gần nhất: {updatedAt} (UTC)
                </Typography>
              )}
            </Stack>
          )
        )}
      </DialogContent>

      <Divider />

      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        <Button onClick={onClose} disabled={savingImage} color="inherit">
          Đóng
        </Button>
        {tab === 2 && (
          <Button
            variant="contained"
            startIcon={
              savingImage ? (
                <CircularProgress size={15} color="inherit" />
              ) : (
                <SaveOutlinedIcon fontSize="small" />
              )
            }
            onClick={handleSaveImageModel}
            disabled={loadingImage || savingImage}
          >
            {savingImage ? "Đang lưu..." : "Lưu model ảnh"}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
