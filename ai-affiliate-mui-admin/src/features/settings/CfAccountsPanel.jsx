import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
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
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import { aiApi } from "../../services/aiApi.js";
import { d1Api } from "../../services/d1Api.js";

const IMAGE_MODELS = [
  { value: "@cf/black-forest-labs/flux-1-schnell", label: "FLUX.1 Schnell (172.8 Neurons · Nhanh, rẻ)" },
  { value: "@cf/black-forest-labs/flux-2-klein-4b", label: "FLUX.2 Klein 4B (~500 Neurons · Ảnh tham chiếu)" },
  { value: "@cf/black-forest-labs/flux-2-klein-9b", label: "FLUX.2 Klein 9B (~1364 Neurons · Cân bằng)" },
  { value: "@cf/black-forest-labs/flux-2-dev", label: "FLUX.2 Dev (~2500 Neurons · Chất lượng cao)" },
];

const EMPTY_FORM = {
  id: null,
  label: "",
  account_id: "",
  api_token: "",
  priority: 10,
};

export default function CfAccountsPanel({ active, onNotify }) {
  const [imageModel, setImageModel] = useState("@cf/black-forest-labs/flux-1-schnell");
  const [savingModel, setSavingModel] = useState(false);

  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [showToken, setShowToken] = useState(false);
  const [editing, setEditing] = useState(false);
  const [d1Usage, setD1Usage] = useState(null);
  const [cfUsage, setCfUsage] = useState(null);
  const [loadingUsage, setLoadingUsage] = useState(false);

  const loadQuota = useCallback(async () => {
    setLoadingUsage(true);
    try {
      const [d1Res, cfRes] = await Promise.all([
        d1Api.getAiUsageToday(false).catch(() => null),
        aiApi.getCfUsage().catch(() => null),
      ]);
      if (d1Res?.data) setD1Usage(d1Res.data);
      if (cfRes?.data) setCfUsage(cfRes.data);
    } finally {
      setLoadingUsage(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [accRes, cfgRes] = await Promise.all([
        d1Api.listCfAccounts(),
        d1Api.getAiConfig().catch(() => ({ data: null })),
      ]);
      setAccounts(Array.isArray(accRes?.data) ? accRes.data : []);
      if (cfgRes?.data?.image_model) {
        setImageModel(cfgRes.data.image_model);
      }
    } catch (err) {
      setError(err?.message || "Không tải được danh sách tài khoản Cloudflare.");
    } finally {
      setLoading(false);
    }
    loadQuota();
  }, [loadQuota]);

  useEffect(() => {
    if (active) loadAll();
  }, [active, loadAll]);

  const handleSaveModel = async () => {
    setSavingModel(true);
    setError("");
    try {
      await d1Api.updateAiConfig({ image_model: imageModel });
      onNotify?.("Đã lưu model tạo ảnh FLUX vào D1!");
    } catch (err) {
      setError(err?.message || "Lưu model tạo ảnh thất bại.");
    } finally {
      setSavingModel(false);
    }
  };

  const handleReset = () => {
    setForm(EMPTY_FORM);
    setEditing(false);
    setShowToken(false);
    setError("");
  };

  const handleSubmit = async () => {
    if (!form.label.trim() || !form.account_id.trim()) {
      setError("Vui lòng nhập Tên gợi nhớ và Cloudflare Account ID.");
      return;
    }
    if (!form.id && !form.api_token.trim()) {
      setError("Vui lòng nhập API Token khi thêm tài khoản Cloudflare mới.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        label: form.label.trim(),
        account_id: form.account_id.trim(),
        priority: Number(form.priority || 10),
      };
      if (form.api_token.trim()) {
        payload.api_token = form.api_token.trim();
      }

      if (form.id) {
        await d1Api.updateCfAccount(form.id, payload);
        onNotify?.(`Đã cập nhật tài khoản AI Image #${form.id}`);
      } else {
        await d1Api.createCfAccount(payload);
        onNotify?.("Đã thêm tài khoản Cloudflare AI Image (mã hóa AES-GCM) vào D1!");
      }
      handleReset();
      await loadAll();
    } catch (err) {
      setError(err?.message || "Lưu tài khoản Cloudflare thất bại.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (acc) => {
    try {
      const next = Number(acc.is_active) === 1 ? 0 : 1;
      await d1Api.updateCfAccount(acc.id, { is_active: next });
      await loadAll();
    } catch (err) {
      setError(err?.message || "Cập nhật trạng thái thất bại.");
    }
  };

  const handleDelete = async (acc) => {
    try {
      await d1Api.deleteCfAccount(acc.id);
      onNotify?.(`Đã xóa tài khoản Cloudflare "${acc.label}"`);
      if (form.id === acc.id) handleReset();
      await loadAll();
    } catch (err) {
      setError(err?.message || "Xóa tài khoản thất bại.");
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
        <TextField
          select
          label="Model tạo ảnh FLUX mặc định"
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
        <Button
          size="small"
          variant="outlined"
          startIcon={savingModel ? <CircularProgress size={14} /> : <SaveOutlinedIcon fontSize="small" />}
          onClick={handleSaveModel}
          disabled={savingModel}
          sx={{ whiteSpace: "nowrap", height: 40 }}
        >
          Lưu model
        </Button>
      </Stack>

      <Divider />

      <Typography variant="caption" color="text.secondary">
        Quản lý nhiều tài khoản <strong>Cloudflare Workers AI</strong> (mã hóa AES-GCM trong <code>cf_accounts</code>).
        Khi tạo ảnh, Worker ưu tiên Priority nhỏ nhất và tự đổi tài khoản kế tiếp nếu hết 10.000 Neurons/ngày.
      </Typography>

      {error && (
        <Alert severity="error" variant="outlined">
          {error}
        </Alert>
      )}

      {(() => {
        const activeAccounts = accounts.filter((a) => Number(a.is_active) === 1);
        const getAccQuota = (acc) => {
          const lbl = `d1_${acc.id}`;
          const cfAcc = cfUsage?.accounts?.[lbl];
          const d1Acc = d1Usage?.accounts?.[lbl];
          if (cfAcc?.ok) {
            return {
              source: "CF",
              used: Number(cfAcc.used_neurons || 0),
              remaining: Number(cfAcc.remaining_neurons ?? 10000),
              limit: Number(cfAcc.daily_limit || 10000),
              countLabel: `${cfAcc.requests_count || 0} req`,
              exhausted: Boolean(cfAcc.exhausted || d1Acc?.exhausted),
            };
          }
          if (d1Acc) {
            return {
              source: "D1",
              used: Number(d1Acc.used_neurons || 0),
              remaining: Number(d1Acc.remaining_neurons ?? 10000),
              limit: Number(d1Acc.daily_limit || 10000),
              countLabel: `${d1Acc.images_count || 0} ảnh`,
              exhausted: Boolean(d1Acc.exhausted),
            };
          }
          return {
            source: "D1",
            used: 0,
            remaining: 10000,
            limit: 10000,
            countLabel: "0 ảnh",
            exhausted: false,
          };
        };
        const activeQuotas = activeAccounts.map(getAccQuota);
        const totalLimit = activeAccounts.length * 10000;
        const totalUsed = Math.round(activeQuotas.reduce((s, q) => s + q.used, 0) * 10) / 10;
        const totalRemaining =
          Math.round(activeQuotas.reduce((s, q) => s + (q.exhausted ? 0 : q.remaining), 0) * 10) / 10;
        const pct = Math.min(100, Math.round((totalUsed / Math.max(totalLimit, 1)) * 100));

        return (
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
                  Quota hôm nay
                </Typography>
                <Chip
                  size="small"
                  label={cfUsage?.any_ok ? "Cloudflare API" : "D1 tự đếm"}
                  color={cfUsage?.any_ok ? "info" : "default"}
                  variant="outlined"
                  sx={{ height: 18, fontSize: "0.65rem" }}
                />
              </Stack>
              <Stack direction="row" spacing={0.5} alignItems="center">
                <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.68rem" }}>
                  Reset 07:00
                </Typography>
                <Tooltip title="Làm mới quota">
                  <span>
                    <IconButton
                      size="small"
                      onClick={loadQuota}
                      disabled={loadingUsage}
                      sx={{ p: 0.25 }}
                    >
                      {loadingUsage ? <CircularProgress size={13} /> : <RefreshIcon sx={{ fontSize: 15 }} />}
                    </IconButton>
                  </span>
                </Tooltip>
              </Stack>
            </Stack>
            <Stack direction="row" justifyContent="space-between" alignItems="baseline" mb={0.5}>
              <Typography variant="caption" color="text.secondary">
                Đã dùng{" "}
                <Box component="span" sx={{ color: "text.primary", fontWeight: 700 }}>
                  {totalUsed.toLocaleString("vi-VN")}
                </Box>
                /{totalLimit.toLocaleString("vi-VN")}
              </Typography>
              <Typography
                variant="caption"
                fontWeight={700}
                color={totalRemaining <= 500 && totalLimit > 0 ? "error.main" : "success.main"}
              >
                Còn {totalRemaining.toLocaleString("vi-VN")}
              </Typography>
            </Stack>
            <LinearProgress
              variant="determinate"
              value={pct}
              color={pct >= 90 ? "error" : pct >= 65 ? "warning" : "primary"}
              sx={{ height: 6, borderRadius: 3 }}
            />
          </Box>
        );
      })()}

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
            Chưa có tài khoản Cloudflare AI Image nào trong D1. Thêm bên dưới để bắt đầu tạo ảnh.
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
                    <Chip size="small" label={`P${acc.priority}`} sx={{ height: 20, fontSize: "0.68rem" }} />
                    <Chip
                      size="small"
                      variant="outlined"
                      label={acc.token_hint || "****"}
                      sx={{ height: 20, fontSize: "0.68rem" }}
                    />
                  </Stack>
                  <Typography variant="caption" color="text.secondary" display="block" noWrap>
                    Account ID: {acc.account_id}
                  </Typography>
                  {(() => {
                    const lbl = `d1_${acc.id}`;
                    const cfAcc = cfUsage?.accounts?.[lbl];
                    const d1Acc = d1Usage?.accounts?.[lbl];
                    const isActive = Number(acc.is_active) === 1;
                    const used = cfAcc?.ok ? Number(cfAcc.used_neurons || 0) : Number(d1Acc?.used_neurons || 0);
                    const remaining = cfAcc?.ok
                      ? Number(cfAcc.remaining_neurons ?? 10000)
                      : Number(d1Acc?.remaining_neurons ?? 10000);
                    const exhausted = Boolean(cfAcc?.exhausted || d1Acc?.exhausted);
                    const src = cfAcc?.ok ? "CF" : "D1";
                    const countLbl = cfAcc?.ok
                      ? `${cfAcc.requests_count || 0} req`
                      : `${d1Acc?.images_count || 0} ảnh`;
                    if (!isActive) return null;
                    return (
                      <Stack direction="row" spacing={0.75} alignItems="center" mt={0.5} flexWrap="wrap">
                        <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.7rem" }}>
                          [{src}] {used.toLocaleString("vi-VN")}/10.000 ({countLbl}) · Còn{" "}
                          {exhausted ? 0 : remaining.toLocaleString("vi-VN")}
                        </Typography>
                        <Chip
                          size="small"
                          label={exhausted ? "Hết quota" : "Còn"}
                          color={exhausted ? "error" : "success"}
                          variant="outlined"
                          sx={{ height: 17, fontSize: "0.62rem" }}
                        />
                      </Stack>
                    );
                  })()}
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
                        account_id: acc.account_id,
                        api_token: "",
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
          {editing ? `SỬA TÀI KHOẢN AI IMAGE #${form.id}` : "THÊM TÀI KHOẢN CLOUDFLARE WORKERS AI"}
        </Typography>

        <Stack spacing={1.5}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
            <TextField
              label="Tên gợi nhớ"
              size="small"
              fullWidth
              value={form.label}
              onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
              placeholder="VD: CF Account #1"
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
            label="Cloudflare Account ID"
            size="small"
            fullWidth
            value={form.account_id}
            onChange={(e) => setForm((f) => ({ ...f, account_id: e.target.value }))}
            placeholder="Dán Account ID (32 ký tự hex)"
          />

          <TextField
            label="Cloudflare API Token (Workers AI)"
            size="small"
            fullWidth
            type={showToken ? "text" : "password"}
            value={form.api_token}
            onChange={(e) => setForm((f) => ({ ...f, api_token: e.target.value }))}
            placeholder={
              editing
                ? "Để trống nếu giữ nguyên API token cũ..."
                : "Dán API Token có quyền Workers AI Read/Edit"
            }
            autoComplete="new-password"
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => setShowToken((v) => !v)} edge="end">
                    {showToken ? (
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
