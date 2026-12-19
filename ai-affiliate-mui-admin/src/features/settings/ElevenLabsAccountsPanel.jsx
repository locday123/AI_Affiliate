import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  InputAdornment,
  LinearProgress,
  MenuItem,
  Tooltip,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import RefreshIcon from "@mui/icons-material/Refresh";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import { aiApi } from "../../services/aiApi.js";
import { d1Api } from "../../services/d1Api.js";

const EL_MODELS = [
  { value: "eleven_v3", label: "eleven_v3 (Biểu cảm cao · 70+ ngôn ngữ · 1 credit/ký tự)" },
  { value: "eleven_multilingual_v2", label: "eleven_multilingual_v2 (Ổn định tiếng Việt · 1 credit/ký tự)" },
  { value: "eleven_flash_v2_5", label: "eleven_flash_v2_5 (Nhanh, rẻ 50% · 0.5 credit/ký tự)" },
  { value: "eleven_v4", label: "eleven_v4 (Mới nhất · 90+ ngôn ngữ)" },
];

const EVERAI_MODELS = [
  { value: "everai-v2.0", label: "everai-v2.0 (Tự nhiên nhất · thẻ cảm xúc)" },
  { value: "everai-v1.6", label: "everai-v1.6 (Mặc định · chất lượng cao)" },
  { value: "everai-v1.5", label: "everai-v1.5 (Ổn định tiếng Việt)" },
  { value: "everai-v1.5-turbo", label: "everai-v1.5-turbo (Nhanh · rẻ 50%)" },
  { value: "everai-v1", label: "everai-v1 (Nền tảng)" },
];

const EMPTY_FORM = {
  id: null,
  label: "",
  provider: "elevenlabs",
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
  const [elUsage, setElUsage] = useState(null);
  const [loadingUsage, setLoadingUsage] = useState(false);
  const [testingId, setTestingId] = useState(null);
  const [testResults, setTestResults] = useState({});

  const handleTestAccount = async (acc) => {
    if (Number(acc.is_active) !== 1) {
      setError(`Hãy bật công tắc tài khoản "${acc.label}" trước khi test.`);
      return;
    }
    setTestingId(acc.id);
    setError("");
    try {
      await aiApi.generateVoice({ account_id: acc.id, text: "Ok" });
      setTestResults((prev) => ({
        ...prev,
        [acc.id]: { status: "ok", message: "Hoạt động tốt" },
      }));
      onNotify?.(`Tài khoản "${acc.label}" hoạt động bình thường!`);
    } catch (err) {
      const msg = String(err?.message || "Lỗi không xác định");
      const lower = msg.toLowerCase();
      const isBlocked =
        lower.includes("unusual activity") ||
        lower.includes("detected_unusual_activity") ||
        lower.includes("free tier access has been disabled");
      const isPaidVoice = lower.includes("paid_plan_required") || lower.includes("library voices");
      const shortMsg = isBlocked
        ? "Bị khóa Free Tier (Unusual activity)"
        : isPaidVoice
        ? "Voice Library cần gói trả phí (402)"
        : msg.slice(0, 120);
      setTestResults((prev) => ({
        ...prev,
        [acc.id]: { status: isBlocked ? "blocked" : "error", message: shortMsg },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const loadUsage = useCallback(async () => {
    setLoadingUsage(true);
    try {
      const res = await aiApi.getElevenLabsUsage().catch(() => null);
      if (res?.data) setElUsage(res.data);
    } finally {
      setLoadingUsage(false);
    }
  }, []);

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
    loadUsage();
  }, [loadUsage]);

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
        provider: form.provider || "elevenlabs",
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

      {/* Tổng credits ElevenLabs */}
      {elUsage && (elUsage.any_ok || accounts.length > 0) && (
        <Box
          sx={{
            p: 1.5,
            border: 1,
            borderColor: "divider",
            borderRadius: 2,
            bgcolor: "background.default",
          }}
        >
          <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.75}>
            <Stack direction="row" spacing={0.75} alignItems="center">
              <Typography variant="caption" fontWeight={700}>
                Credits ElevenLabs
              </Typography>
              <Chip
                size="small"
                label={elUsage.any_ok ? "Live API" : "Chưa có quyền đọc"}
                color={elUsage.any_ok ? "info" : "default"}
                variant="outlined"
                sx={{ height: 18, fontSize: "0.65rem" }}
              />
            </Stack>
            <Tooltip title="Làm mới số dư credits">
              <span>
                <IconButton
                  size="small"
                  onClick={loadUsage}
                  disabled={loadingUsage}
                  sx={{ p: 0.25 }}
                >
                  {loadingUsage ? <CircularProgress size={13} /> : <RefreshIcon sx={{ fontSize: 15 }} />}
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
          {elUsage.any_ok ? (
            <>
              <Stack direction="row" justifyContent="space-between" alignItems="baseline" mb={0.5}>
                <Typography variant="caption" color="text.secondary">
                  Đã dùng{" "}
                  <Box component="span" sx={{ color: "text.primary", fontWeight: 700 }}>
                    {Number(elUsage.total_used || 0).toLocaleString("vi-VN")}
                  </Box>
                  /{Number(elUsage.total_limit || 0).toLocaleString("vi-VN")}
                </Typography>
                <Typography
                  variant="caption"
                  fontWeight={700}
                  color={Number(elUsage.total_remaining || 0) <= 500 ? "error.main" : "success.main"}
                >
                  Còn {Number(elUsage.total_remaining || 0).toLocaleString("vi-VN")}
                </Typography>
              </Stack>
              <LinearProgress
                variant="determinate"
                value={Math.min(
                  100,
                  Math.round(
                    (Number(elUsage.total_used || 0) / Math.max(Number(elUsage.total_limit || 1), 1)) * 100
                  )
                )}
                color={
                  Number(elUsage.total_used || 0) / Math.max(Number(elUsage.total_limit || 1), 1) >= 0.9
                    ? "error"
                    : "primary"
                }
                sx={{ height: 6, borderRadius: 3 }}
              />
            </>
          ) : (
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.7rem" }}>
              Bật quyền <strong>User → Read</strong> khi tạo API Key ElevenLabs để xem số dư trực tiếp tại đây.
            </Typography>
          )}
        </Box>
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
                      label={acc.provider === "everai" ? "EverAI" : "ElevenLabs"}
                      color={acc.provider === "everai" ? "secondary" : "primary"}
                      variant="outlined"
                      sx={{ height: 20, fontSize: "0.66rem" }}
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
                    Voice: {acc.voice_id} · {acc.model_id}
                  </Typography>
                  {(() => {
                    const u = elUsage?.accounts?.[String(acc.id)];
                    if (!u || Number(acc.is_active) !== 1) return null;
                    if (!u.ok) {
                      return (
                        <Typography variant="caption" color="warning.main" sx={{ fontSize: "0.68rem", display: "block", mt: 0.25 }}>
                          {u.error}
                        </Typography>
                      );
                    }
                    const resetStr = u.next_reset_unix
                      ? new Date(Number(u.next_reset_unix) * 1000).toLocaleDateString("vi-VN")
                      : "";
                    return (
                      <Stack direction="row" spacing={0.75} alignItems="center" mt={0.5} flexWrap="wrap">
                        <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.7rem" }}>
                          {u.tier ? `Gói ${u.tier} · ` : ""}
                          {Number(u.character_count || 0).toLocaleString("vi-VN")}/
                          {Number(u.character_limit || 0).toLocaleString("vi-VN")} · Còn{" "}
                          {Number(u.remaining || 0).toLocaleString("vi-VN")}
                          {resetStr ? ` · Reset ${resetStr}` : ""}
                        </Typography>
                        <Chip
                          size="small"
                          label={Number(u.remaining || 0) <= 0 ? "Hết credits" : "Còn"}
                          color={Number(u.remaining || 0) <= 0 ? "error" : "success"}
                          variant="outlined"
                          sx={{ height: 17, fontSize: "0.62rem" }}
                        />
                      </Stack>
                    );
                  })()}
                  {testResults[acc.id] && (
                    <Box mt={0.5}>
                      <Chip
                        size="small"
                        label={testResults[acc.id].message}
                        color={testResults[acc.id].status === "ok" ? "success" : "error"}
                        variant={testResults[acc.id].status === "blocked" ? "filled" : "outlined"}
                        sx={{ height: 18, fontSize: "0.64rem" }}
                      />
                    </Box>
                  )}
                </Box>

                <Stack direction="row" alignItems="center" spacing={0.25}>
                  <Tooltip title={Number(acc.is_active) === 1 ? "Test tạo thử 2 ký tự ('Ok')" : "Bật tài khoản để test"}>
                    <span>
                      <Button
                        size="small"
                        variant="outlined"
                        disabled={testingId !== null || Number(acc.is_active) !== 1}
                        onClick={() => handleTestAccount(acc)}
                        sx={{
                          minWidth: 0,
                          px: 1,
                          py: 0.25,
                          fontSize: "0.68rem",
                          height: 24,
                          mr: 0.25,
                        }}
                      >
                        {testingId === acc.id ? <CircularProgress size={12} /> : "Test"}
                      </Button>
                    </span>
                  </Tooltip>
                  <Switch
                    size="small"
                    checked={Number(acc.is_active) === 1}
                    onChange={() => handleToggleActive(acc)}
                  />
                  <IconButton
                    size="small"
                    onClick={() => {
                      setEditing(true);
                      const p = acc.provider === "everai" ? "everai" : "elevenlabs";
                      setForm({
                        id: acc.id,
                        label: acc.label,
                        provider: p,
                        voice_id: acc.voice_id,
                        model_id: acc.model_id || (p === "everai" ? "everai-v1.6" : "eleven_multilingual_v2"),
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
          {editing ? `SỬA TÀI KHOẢN #${form.id}` : "THÊM TÀI KHOẢN GIỌNG NÓI (ELEVENLABS / EVERAI)"}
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
            select
            label="Nhà cung cấp (Provider)"
            size="small"
            fullWidth
            value={form.provider || "elevenlabs"}
            onChange={(e) => {
              const p = e.target.value;
              setForm((f) => ({
                ...f,
                provider: p,
                model_id: p === "everai" ? "everai-v1.6" : "eleven_v3",
                voice_id:
                  p === "everai" && !f.voice_id.trim()
                    ? "vi_male_lehoang_mb"
                    : f.voice_id,
              }));
            }}
          >
            <MenuItem value="elevenlabs">ElevenLabs</MenuItem>
            <MenuItem value="everai">EverAI (Tiếng Việt · Basic 99k/tháng có API)</MenuItem>
          </TextField>

          <TextField
            label={form.provider === "everai" ? "Voice Code (EverAI)" : "Voice ID (ElevenLabs)"}
            size="small"
            fullWidth
            value={form.voice_id}
            onChange={(e) => setForm((f) => ({ ...f, voice_id: e.target.value }))}
            placeholder={
              form.provider === "everai"
                ? "VD: vi_male_lehoang_mb, vi_female_kieunhi_mn"
                : "Dán Voice ID trên ElevenLabs"
            }
          />

          <TextField
            select
            label="Model giọng đọc"
            size="small"
            fullWidth
            value={form.model_id}
            onChange={(e) => setForm((f) => ({ ...f, model_id: e.target.value }))}
          >
            {(form.provider === "everai" ? EVERAI_MODELS : EL_MODELS).map((m) => (
              <MenuItem key={m.value} value={m.value}>
                {m.label}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            label={form.provider === "everai" ? "EverAI API Key (Bearer)" : "ElevenLabs API Key"}
            size="small"
            fullWidth
            type={showKey ? "text" : "password"}
            value={form.api_key}
            onChange={(e) => setForm((f) => ({ ...f, api_key: e.target.value }))}
            placeholder={
              editing
                ? "Để trống nếu giữ nguyên API key cũ..."
                : form.provider === "everai"
                ? "Dán API key từ everai.vn/api"
                : "Dán API key (sk_...) của tài khoản ElevenLabs"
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
