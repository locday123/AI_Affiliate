import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import { d1Api } from "../../services/d1Api.js";

const EL_MODELS = [
  { value: "eleven_v3", label: "eleven_v3 (Biểu cảm cao · 70+ ngôn ngữ · 1 credit/ký tự)" },
  { value: "eleven_multilingual_v2", label: "eleven_multilingual_v2 (Ổn định tiếng Việt · 1 credit/ký tự)" },
  { value: "eleven_flash_v2_5", label: "eleven_flash_v2_5 (Nhanh, rẻ 50% · 0.5 credit/ký tự)" },
  { value: "eleven_v4", label: "eleven_v4 (Mới nhất · 90+ ngôn ngữ)" },
];

const EMPTY_FORM = {
  id: null,
  label: "",
  voice_id: "",
  model_id: "eleven_multilingual_v2",
  api_key: "",
  priority: 10,
};

export default function ElevenLabsAccountsPanel({ active, onNotify }) {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [showKey, setShowKey] = useState(false);
  const [editing, setEditing] = useState(false);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await d1Api.listElevenLabsAccounts();
      setAccounts(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setError(err?.message || "Không tải được danh sách tài khoản ElevenLabs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (active) loadAccounts();
  }, [active, loadAccounts]);

  const handleReset = () => {
    setForm(EMPTY_FORM);
    setEditing(false);
    setShowKey(false);
    setError("");
  };

  const handleSubmit = async () => {
    if (!form.label.trim() || !form.voice_id.trim()) {
      setError("Vui lòng nhập Tên gợi nhớ và Voice ID.");
      return;
    }
    if (!form.id && !form.api_key.trim()) {
      setError("Vui lòng nhập ElevenLabs API Key khi thêm tài khoản mới.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        label: form.label.trim(),
        voice_id: form.voice_id.trim(),
        model_id: form.model_id,
        priority: Number(form.priority || 10),
      };
      if (form.api_key.trim()) {
        payload.api_key = form.api_key.trim();
      }

      if (form.id) {
        await d1Api.updateElevenLabsAccount(form.id, payload);
        onNotify?.(`Đã cập nhật tài khoản ElevenLabs #${form.id}`);
      } else {
        await d1Api.createElevenLabsAccount(payload);
        onNotify?.("Đã thêm tài khoản ElevenLabs (mã hóa AES-GCM) vào D1!");
      }
      handleReset();
      await loadAccounts();
    } catch (err) {
      setError(err?.message || "Lưu tài khoản ElevenLabs thất bại.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (acc) => {
    try {
      const next = Number(acc.is_active) === 1 ? 0 : 1;
      await d1Api.updateElevenLabsAccount(acc.id, { is_active: next });
      await loadAccounts();
    } catch (err) {
      setError(err?.message || "Cập nhật trạng thái thất bại.");
    }
  };

  const handleDelete = async (acc) => {
    try {
      await d1Api.deleteElevenLabsAccount(acc.id);
      onNotify?.(`Đã xóa tài khoản ElevenLabs "${acc.label}"`);
      if (form.id === acc.id) handleReset();
      await loadAccounts();
    } catch (err) {
      setError(err?.message || "Xóa tài khoản thất bại.");
    }
  };

  return (
    <Stack spacing={2}>
      <Typography variant="caption" color="text.secondary">
        Lưu nhiều tài khoản ElevenLabs (mã hóa AES-GCM). Khi tạo giọng nói, Worker tự ưu tiên theo số thứ tự
        Priority nhỏ nhất và tự chuyển sang tài khoản kế tiếp nếu hết quota/lỗi key.
      </Typography>

      {error && (
        <Alert severity="error" variant="outlined">
          {error}
        </Alert>
      )}

      {/* Danh sách tài khoản hiện có */}
      {loading ? (
        <Stack alignItems="center" py={2}>
          <CircularProgress size={22} />
        </Stack>
      ) : accounts.length === 0 ? (
        <Box
          sx={{
            p: 2,
            border: 1,
            borderStyle: "dashed",
            borderColor: "divider",
            borderRadius: 2,
            textAlign: "center",
          }}
        >
          <Typography variant="caption" color="text.secondary">
            Chưa có tài khoản ElevenLabs nào trong D1. Thêm bên dưới để dùng giọng của bạn.
          </Typography>
        </Box>
      ) : (
        <Stack spacing={1}>
          {accounts.map((acc) => (
            <Box
              key={acc.id}
              sx={{
                p: 1.5,
                border: 1,
                borderColor: "divider",
                borderRadius: 2,
                opacity: Number(acc.is_active) === 1 ? 1 : 0.6,
              }}
            >
              <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                <Box minWidth={0} flex={1}>
                  <Stack direction="row" alignItems="center" spacing={0.75} flexWrap="wrap">
                    <Typography variant="body2" fontWeight={700} noWrap>
                      {acc.label}
                    </Typography>
                    <Chip size="small" label={`P${acc.priority}`} sx={{ height: 20, fontSize: "0.68rem" }} />
                    <Chip
                      size="small"
                      variant="outlined"
                      label={acc.key_hint || "****"}
                      sx={{ height: 20, fontSize: "0.68rem" }}
                    />
                  </Stack>
                  <Typography variant="caption" color="text.secondary" display="block" noWrap>
                    Voice: {acc.voice_id} · {acc.model_id}
                  </Typography>
                </Box>

                <Stack direction="row" alignItems="center" spacing={0.25}>
                  <Switch
                    size="small"
                    checked={Number(acc.is_active) === 1}
                    onChange={() => handleToggleActive(acc)}
                  />
                  <IconButton
                    size="small"
                    onClick={() => {
                      setEditing(true);
                      setForm({
                        id: acc.id,
                        label: acc.label,
                        voice_id: acc.voice_id,
                        model_id: acc.model_id || "eleven_multilingual_v2",
                        api_key: "",
                        priority: acc.priority ?? 10,
                      });
                    }}
                  >
                    <EditOutlinedIcon sx={{ fontSize: 17 }} />
                  </IconButton>
                  <IconButton size="small" color="error" onClick={() => handleDelete(acc)}>
                    <DeleteOutlineIcon sx={{ fontSize: 17 }} />
                  </IconButton>
                </Stack>
              </Stack>
            </Box>
          ))}
        </Stack>
      )}

      {/* Form thêm / sửa tài khoản */}
      <Box
        sx={{
          p: 1.75,
          border: 1,
          borderColor: "divider",
          borderRadius: 2,
          bgcolor: "background.default",
        }}
      >
        <Typography variant="caption" fontWeight={700} display="block" mb={1.25}>
          {editing ? `SỬA TÀI KHOẢN #${form.id}` : "THÊM TÀI KHOẢN ELEVENLABS MỚI"}
        </Typography>

        <Stack spacing={1.5}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
            <TextField
              label="Tên gợi nhớ"
              size="small"
              fullWidth
              value={form.label}
              onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
              placeholder="VD: Giọng chính Lộc"
            />
            <TextField
              label="Priority"
              size="small"
              type="number"
              value={form.priority}
              onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
              sx={{ width: { xs: "100%", sm: 100 } }}
            />
          </Stack>

          <TextField
            label="Voice ID"
            size="small"
            fullWidth
            value={form.voice_id}
            onChange={(e) => setForm((f) => ({ ...f, voice_id: e.target.value }))}
            placeholder="Dán Voice ID giọng đã clone trên ElevenLabs"
          />

          <TextField
            select
            label="Model giọng đọc"
            size="small"
            fullWidth
            value={form.model_id}
            onChange={(e) => setForm((f) => ({ ...f, model_id: e.target.value }))}
          >
            {EL_MODELS.map((m) => (
              <MenuItem key={m.value} value={m.value}>
                {m.label}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            label="ElevenLabs API Key"
            size="small"
            fullWidth
            type={showKey ? "text" : "password"}
            value={form.api_key}
            onChange={(e) => setForm((f) => ({ ...f, api_key: e.target.value }))}
            placeholder={
              editing
                ? "Để trống nếu giữ nguyên API key cũ..."
                : "Dán xi-api-key của tài khoản ElevenLabs"
            }
            autoComplete="new-password"
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => setShowKey((v) => !v)} edge="end">
                    {showKey ? (
                      <VisibilityOffOutlinedIcon fontSize="small" />
                    ) : (
                      <VisibilityOutlinedIcon fontSize="small" />
                    )}
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />

          <Stack direction="row" spacing={1} justifyContent="flex-end">
            {editing && (
              <Button size="small" color="inherit" onClick={handleReset} disabled={saving}>
                Hủy sửa
              </Button>
            )}
            <Button
              size="small"
              variant="contained"
              startIcon={saving ? <CircularProgress size={14} color="inherit" /> : <AddIcon fontSize="small" />}
              onClick={handleSubmit}
              disabled={saving}
            >
              {editing ? "Cập nhật TK" : "Thêm tài khoản"}
            </Button>
          </Stack>
        </Stack>
      </Box>
    </Stack>
  );
}
