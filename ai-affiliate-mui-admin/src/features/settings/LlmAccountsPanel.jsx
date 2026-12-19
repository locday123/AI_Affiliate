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

const DEFAULT_URLS = {
  requesty: "https://router.us.requesty.ai/v1",
  openrouter: "https://openrouter.ai/api/v1",
  freemodel: "https://freemodel.in/v1",
};

const EMPTY_FORM = {
  id: null,
  label: "",
  provider: "requesty",
  base_url: "https://router.us.requesty.ai/v1",
  default_model: "",
  api_key: "",
  priority: 10,
};

export default function LlmAccountsPanel({ active, onNotify }) {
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
      const res = await d1Api.listLlmAccounts();
      setAccounts(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setError(err?.message || "Không tải được danh sách tài khoản LLM.");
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
    if (!form.label.trim()) {
      setError("Vui lòng nhập Tên gợi nhớ tài khoản.");
      return;
    }
    if (!form.id && !form.api_key.trim()) {
      setError("Vui lòng nhập API Key khi thêm tài khoản mới.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        label: form.label.trim(),
        provider: form.provider,
        base_url: form.base_url.trim() || DEFAULT_URLS[form.provider],
        default_model: form.default_model.trim(),
        priority: Number(form.priority || 10),
      };
      if (form.api_key.trim()) {
        payload.api_key = form.api_key.trim();
      }

      if (form.id) {
        await d1Api.updateLlmAccount(form.id, payload);
        onNotify?.(`Đã cập nhật tài khoản LLM #${form.id}`);
      } else {
        await d1Api.createLlmAccount(payload);
        onNotify?.("Đã thêm tài khoản LLM (mã hóa AES-GCM) vào D1!");
      }
      handleReset();
      await loadAccounts();
    } catch (err) {
      setError(err?.message || "Lưu tài khoản LLM thất bại.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (acc) => {
    try {
      const next = Number(acc.is_active) === 1 ? 0 : 1;
      await d1Api.updateLlmAccount(acc.id, { is_active: next });
      await loadAccounts();
    } catch (err) {
      setError(err?.message || "Cập nhật trạng thái thất bại.");
    }
  };

  const handleDelete = async (acc) => {
    try {
      await d1Api.deleteLlmAccount(acc.id);
      onNotify?.(`Đã xóa tài khoản LLM "${acc.label}"`);
      if (form.id === acc.id) handleReset();
      await loadAccounts();
    } catch (err) {
      setError(err?.message || "Xóa tài khoản thất bại.");
    }
  };

  return (
    <Stack spacing={2}>
      <Typography variant="caption" color="text.secondary">
        Thêm nhiều key Requesty hoặc OpenRouter (mã hóa AES-GCM). Khi tạo kịch bản, Worker ưu tiên số
        Priority nhỏ nhất và <strong>tự động chuyển sang tài khoản tiếp theo</strong> nếu hết token / 402 / 403 / 429.
      </Typography>

      {error && (
        <Alert severity="error" variant="outlined">
          {error}
        </Alert>
      )}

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
            Chưa có tài khoản LLM nào. Bấm thêm bên dưới để cấu hình Requesty hoặc OpenRouter.
          </Typography>
        </Box>
      ) : (
        <Stack spacing={1} sx={{ maxHeight: 280, overflowY: "auto", pr: 0.75 }}>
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
                    <Chip
                      size="small"
                      color={acc.provider === "openrouter" ? "secondary" : "primary"}
                      label={acc.provider}
                      sx={{ height: 20, fontSize: "0.68rem" }}
                    />
                    <Chip size="small" label={`P${acc.priority}`} sx={{ height: 20, fontSize: "0.68rem" }} />
                    <Chip
                      size="small"
                      variant="outlined"
                      label={acc.key_hint || "****"}
                      sx={{ height: 20, fontSize: "0.68rem" }}
                    />
                  </Stack>
                  <Typography variant="caption" color="text.secondary" display="block" noWrap>
                    {acc.default_model ? `Model riêng: ${acc.default_model}` : "Mặc định: google/gemini-4-hydrogen"}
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
                        provider: acc.provider || "requesty",
                        base_url: acc.base_url || DEFAULT_URLS[acc.provider || "requesty"],
                        default_model: acc.default_model || "",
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
          {editing ? `SỬA TÀI KHOẢN LLM #${form.id}` : "THÊM TÀI KHOẢN LLM MỚI"}
        </Typography>

        <Stack spacing={1.5}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
            <TextField
              label="Tên gợi nhớ"
              size="small"
              fullWidth
              value={form.label}
              onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
              placeholder="VD: Requesty Free #1"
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
            select
            label="Provider"
            size="small"
            fullWidth
            value={form.provider}
            onChange={(e) => {
              const p = e.target.value;
              setForm((f) => ({
                ...f,
                provider: p,
                base_url: DEFAULT_URLS[p] || f.base_url,
                default_model:
                  p === "freemodel" && !f.default_model.trim()
                    ? "deepseek-v4.1-flash-1017"
                    : f.default_model,
              }));
            }}
          >
            <MenuItem value="requesty">Requesty (Endpoint US)</MenuItem>
            <MenuItem value="openrouter">OpenRouter</MenuItem>
            <MenuItem value="freemodel">FreeModel (freemodel.in · 1M Free/tháng)</MenuItem>
          </TextField>

          <TextField
            label="Base URL"
            size="small"
            fullWidth
            value={form.base_url}
            onChange={(e) => setForm((f) => ({ ...f, base_url: e.target.value }))}
          />

          <TextField
            label="Model sử dụng"
            size="small"
            fullWidth
            value={form.default_model}
            onChange={(e) => setForm((f) => ({ ...f, default_model: e.target.value }))}
            placeholder="VD: google/gemma-4-31b-it hoặc openai/gpt-4o-mini"
          />

          <TextField
            label="API Key"
            size="small"
            fullWidth
            type={showKey ? "text" : "password"}
            value={form.api_key}
            onChange={(e) => setForm((f) => ({ ...f, api_key: e.target.value }))}
            placeholder={
              editing
                ? "Để trống nếu giữ nguyên API key cũ..."
                : form.provider === "openrouter"
                ? "Dán sk-or-v1-..."
                : "Dán rqsty-sk-..."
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
