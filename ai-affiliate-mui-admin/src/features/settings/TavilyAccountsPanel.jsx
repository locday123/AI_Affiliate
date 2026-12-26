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
  Stack,
  Switch,
  TextField,
  Tooltip,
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
import TavilyConfigSection from "./TavilyConfigSection.jsx";

const SEARCH_DEPTHS = [
  { value: "basic", label: "basic (1 credit/search · khuyên dùng)" },
  { value: "advanced", label: "advanced (2 credits/search · sâu hơn)" },
];

const EMPTY_FORM = {
  id: null,
  label: "",
  search_depth: "basic",
  api_key: "",
  priority: 10,
  note: "",
};

export default function TavilyAccountsPanel({ active, onNotify }) {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [showKey, setShowKey] = useState(false);
  const [editing, setEditing] = useState(false);
  const [usage, setUsage] = useState(null);
  const [loadingUsage, setLoadingUsage] = useState(false);
  const [testingId, setTestingId] = useState(null);
  const [testResults, setTestResults] = useState({});

  const loadUsage = useCallback(async () => {
    setLoadingUsage(true);
    try {
      const res = await aiApi.getTavilyUsage().catch(() => null);
      if (res?.data) setUsage(res.data);
    } finally {
      setLoadingUsage(false);
    }
  }, []);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await d1Api.listTavilyAccounts();
      setAccounts(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setError(err?.message || "Không tải được danh sách tài khoản Tavily.");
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

  const handleTestAccount = async (acc) => {
    if (Number(acc.is_active) !== 1) {
      setError(`Hãy bật công tắc tài khoản "${acc.label}" trước khi test.`);
      return;
    }
    setTestingId(acc.id);
    setError("");
    try {
      const res = await aiApi.testTavilyAccount(acc.id);
      const u = res?.data;
      const remain = u ? Math.max(0, Number(u.plan_limit || 0) - Number(u.plan_usage || 0)) : null;
      setTestResults((prev) => ({
        ...prev,
        [acc.id]: {
          status: "ok",
          message:
            remain !== null
              ? `OK · Còn ${remain.toLocaleString("vi-VN")} credits`
              : "Hoạt động tốt",
        },
      }));
      onNotify?.(`Tài khoản Tavily "${acc.label}" hoạt động bình thường!`);
      loadUsage();
    } catch (err) {
      const msg = String(err?.message || "Lỗi không xác định");
      setTestResults((prev) => ({
        ...prev,
        [acc.id]: { status: "error", message: msg.slice(0, 120) },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleSubmit = async () => {
    if (!form.label.trim()) {
      setError("Vui lòng nhập Tên gợi nhớ cho tài khoản Tavily.");
      return;
    }
    if (!form.id && !form.api_key.trim()) {
      setError("Vui lòng nhập Tavily API Key (tvly-...) khi thêm tài khoản mới.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        label: form.label.trim(),
        search_depth: form.search_depth || "basic",
        priority: Number(form.priority || 10),
        note: form.note.trim(),
      };
      if (form.api_key.trim()) {
        payload.api_key = form.api_key.trim();
      }

      if (form.id) {
        await d1Api.updateTavilyAccount(form.id, payload);
        onNotify?.(`Đã cập nhật tài khoản Tavily #${form.id}`);
      } else {
        await d1Api.createTavilyAccount(payload);
        onNotify?.("Đã thêm tài khoản Tavily (mã hóa AES-GCM) vào D1!");
      }
      handleReset();
      await loadAccounts();
    } catch (err) {
      setError(err?.message || "Lưu tài khoản Tavily thất bại.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (acc) => {
    try {
      const next = Number(acc.is_active) === 1 ? 0 : 1;
      await d1Api.updateTavilyAccount(acc.id, { is_active: next });
      await loadAccounts();
    } catch (err) {
      setError(err?.message || "Cập nhật trạng thái thất bại.");
    }
  };

  const handleDelete = async (acc) => {
    try {
      await d1Api.deleteTavilyAccount(acc.id);
      onNotify?.(`Đã xóa tài khoản Tavily "${acc.label}"`);
      if (form.id === acc.id) handleReset();
      await loadAccounts();
    } catch (err) {
      setError(err?.message || "Xóa tài khoản thất bại.");
    }
  };

  return (
    <Stack spacing={2}>
      <Typography variant="caption" color="text.secondary">
        Lưu nhiều tài khoản Tavily (mã hóa AES-GCM trong D1). Khi tự động tìm thông tin sản phẩm, Worker ưu tiên
        tài khoản có Priority nhỏ nhất và tự chuyển sang tài khoản kế tiếp khi hết quota hoặc lỗi key.
      </Typography>

      <TavilyConfigSection active={active} onNotify={onNotify} />

      {error && (
        <Alert severity="error" variant="outlined">
          {error}
        </Alert>
      )}

      {/* Tổng credits Tavily */}
      {usage && (usage.any_ok || accounts.length > 0) && (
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
                Credits Tavily
              </Typography>
              <Chip
                size="small"
                label={usage.any_ok ? "Live API" : "Chưa có dữ liệu"}
                color={usage.any_ok ? "info" : "default"}
                variant="outlined"
                sx={{ height: 18, fontSize: "0.65rem" }}
              />
            </Stack>
            <Tooltip title="Làm mới số dư credits (miễn phí, không tốn credit)">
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
          {usage.any_ok ? (
            <>
              <Stack direction="row" justifyContent="space-between" alignItems="baseline" mb={0.5}>
                <Typography variant="caption" color="text.secondary">
                  Đã dùng{" "}
                  <Box component="span" sx={{ color: "text.primary", fontWeight: 700 }}>
                    {Number(usage.total_used || 0).toLocaleString("vi-VN")}
                  </Box>
                  /{Number(usage.total_limit || 0).toLocaleString("vi-VN")}
                </Typography>
                <Typography
                  variant="caption"
                  fontWeight={700}
                  color={Number(usage.total_remaining || 0) <= 100 ? "error.main" : "success.main"}
                >
                  Còn {Number(usage.total_remaining || 0).toLocaleString("vi-VN")}
                </Typography>
              </Stack>
              <LinearProgress
                variant="determinate"
                value={Math.min(
                  100,
                  Math.round(
                    (Number(usage.total_used || 0) / Math.max(Number(usage.total_limit || 1), 1)) * 100
                  )
                )}
                color={
                  Number(usage.total_used || 0) / Math.max(Number(usage.total_limit || 1), 1) >= 0.9
                    ? "error"
                    : "primary"
                }
                sx={{ height: 6, borderRadius: 3 }}
              />
            </>
          ) : (
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.7rem" }}>
              Cập nhật endpoint <strong>/api/ai/tavily-usage</strong> trên AI Worker để xem số dư trực tiếp tại đây.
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
            Chưa có tài khoản Tavily nào trong D1. Thêm bên dưới để bắt đầu dùng đa tài khoản.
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
                      label={acc.search_depth || "basic"}
                      color={acc.search_depth === "advanced" ? "secondary" : "primary"}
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
                  {acc.note && (
                    <Typography variant="caption" color="text.secondary" display="block" noWrap>
                      {acc.note}
                    </Typography>
                  )}
                  {(() => {
                    const u = usage?.accounts?.[String(acc.id)];
                    if (!u || Number(acc.is_active) !== 1) return null;
                    if (!u.ok) {
                      return (
                        <Typography
                          variant="caption"
                          color="warning.main"
                          sx={{ fontSize: "0.68rem", display: "block", mt: 0.25 }}
                        >
                          {u.error}
                        </Typography>
                      );
                    }
                    return (
                      <Stack direction="row" spacing={0.75} alignItems="center" mt={0.5} flexWrap="wrap">
                        <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.7rem" }}>
                          {u.current_plan ? `Gói ${u.current_plan} · ` : ""}
                          {Number(u.plan_usage || 0).toLocaleString("vi-VN")}/
                          {Number(u.plan_limit || 0).toLocaleString("vi-VN")} · Còn{" "}
                          {Number(u.remaining || 0).toLocaleString("vi-VN")}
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
                        variant="outlined"
                        sx={{ height: 18, fontSize: "0.64rem" }}
                      />
                    </Box>
                  )}
                </Box>

                <Stack direction="row" alignItems="center" spacing={0.25}>
                  <Tooltip
                    title={
                      Number(acc.is_active) === 1
                        ? "Test key qua GET /usage (không tốn credits)"
                        : "Bật tài khoản để test"
                    }
                  >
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
                      setForm({
                        id: acc.id,
                        label: acc.label || "",
                        search_depth: acc.search_depth || "basic",
                        api_key: "",
                        priority: acc.priority ?? 10,
                        note: acc.note || "",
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
          {editing ? `SỬA TÀI KHOẢN TAVILY #${form.id}` : "THÊM TÀI KHOẢN TAVILY"}
        </Typography>

        <Stack spacing={1.5}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
            <TextField
              label="Tên gợi nhớ"
              size="small"
              fullWidth
              value={form.label}
              onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
              placeholder="VD: Tavily Free #1 (1000/tháng)"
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
            label="Search depth mặc định"
            size="small"
            fullWidth
            value={form.search_depth}
            onChange={(e) => setForm((f) => ({ ...f, search_depth: e.target.value }))}
          >
            {SEARCH_DEPTHS.map((m) => (
              <MenuItem key={m.value} value={m.value}>
                {m.label}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            label="Tavily API Key"
            size="small"
            fullWidth
            type={showKey ? "text" : "password"}
            value={form.api_key}
            onChange={(e) => setForm((f) => ({ ...f, api_key: e.target.value }))}
            placeholder={
              editing
                ? "Để trống nếu giữ nguyên API key cũ..."
                : "Dán API key (tvly-...) từ app.tavily.com"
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

          <TextField
            label="Ghi chú (tùy chọn)"
            size="small"
            fullWidth
            value={form.note}
            onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
            placeholder="VD: Email đăng ký hoặc ngày reset quota"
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
