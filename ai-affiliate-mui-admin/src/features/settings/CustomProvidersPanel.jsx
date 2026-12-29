import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import RefreshIcon from "@mui/icons-material/Refresh";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import { d1Api } from "../../services/d1Api.js";

const CATEGORY_LABELS = {
  llm: "LLM / Chat",
  tts: "Giọng nói (TTS)",
  image: "AI Image",
  video: "AI Video",
  search: "Tìm kiếm / Crawl",
  other: "Khác",
};

const EMPTY_PROVIDER = {
  id: null,
  display_name: "",
  slug: "",
  category: "other",
  base_url: "",
  allowed_domains: "",
  auth_type: "bearer",
  auth_header: "Authorization",
  sort_order: 100,
  is_active: 1,
  note: "",
};

const EMPTY_ACCOUNT = {
  id: null,
  label: "",
  api_key: "",
  base_url: "",
  default_model: "",
  priority: 10,
  is_active: 1,
  note: "",
};

function toSlug(val) {
  return String(val || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
}

/**
 * Panel quản lý tài khoản (Đa TK) cho 1 custom provider cụ thể.
 */
export function CustomProviderAccountsPanel({ active, provider, onNotify, onChanged }) {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_ACCOUNT });
  const [showForm, setShowForm] = useState(false);

  const loadAccounts = useCallback(async () => {
    if (!provider?.slug) return;
    setLoading(true);
    try {
      const res = await d1Api.listCustomAccounts(provider.slug);
      setAccounts(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      onNotify?.(err?.message || "Không tải được danh sách tài khoản.", "error");
    } finally {
      setLoading(false);
    }
  }, [provider?.slug, onNotify]);

  useEffect(() => {
    if (active && provider?.slug) {
      setForm({ ...EMPTY_ACCOUNT });
      setShowForm(false);
      loadAccounts();
    }
  }, [active, provider?.slug, loadAccounts]);

  const handleSave = async () => {
    if (!provider?.slug) return;
    if (!form.label.trim()) {
      onNotify?.("Vui lòng nhập tên gợi nhớ tài khoản.", "warning");
      return;
    }
    if (!form.id && !form.api_key.trim() && provider.auth_type !== "none") {
      onNotify?.("Vui lòng nhập API Key.", "warning");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        label: form.label.trim(),
        base_url: form.base_url.trim(),
        default_model: form.default_model.trim(),
        priority: Number(form.priority) || 10,
        is_active: form.is_active ? 1 : 0,
        note: form.note.trim(),
      };
      if (form.api_key.trim()) payload.api_key = form.api_key.trim();

      if (form.id) {
        await d1Api.updateCustomAccount(provider.slug, form.id, payload);
        onNotify?.(`Đã cập nhật tài khoản "${payload.label}".`, "success");
      } else {
        await d1Api.createCustomAccount(provider.slug, payload);
        onNotify?.(`Đã thêm tài khoản "${payload.label}".`, "success");
      }
      setForm({ ...EMPTY_ACCOUNT });
      setShowForm(false);
      await loadAccounts();
      onChanged?.();
    } catch (err) {
      onNotify?.(err?.message || "Không lưu được tài khoản.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (acc) => {
    try {
      await d1Api.updateCustomAccount(provider.slug, acc.id, { is_active: acc.is_active ? 0 : 1 });
      await loadAccounts();
      onChanged?.();
    } catch (err) {
      onNotify?.(err?.message || "Không đổi trạng thái được.", "error");
    }
  };

  const handleDelete = async (acc) => {
    try {
      await d1Api.deleteCustomAccount(provider.slug, acc.id);
      onNotify?.(`Đã xóa tài khoản "${acc.label}".`, "info");
      if (form.id === acc.id) setForm({ ...EMPTY_ACCOUNT });
      await loadAccounts();
      onChanged?.();
    } catch (err) {
      onNotify?.(err?.message || "Không xóa được tài khoản.", "error");
    }
  };

  const copyPlaceholder = () => {
    const token = `{{SECRET:${provider.slug}}}`;
    navigator.clipboard?.writeText(token).then(
      () => onNotify?.(`Đã copy ${token}`, "success"),
      () => onNotify?.(`Placeholder: ${token}`, "info")
    );
  };

  if (!provider) return null;

  return (
    <Stack spacing={2}>
      <Alert
        severity="info"
        action={
          <Button size="small" startIcon={<ContentCopyIcon fontSize="small" />} onClick={copyPlaceholder}>
            Copy
          </Button>
        }
      >
        Dùng <strong>{`{{SECRET:${provider.slug}}}`}</strong> trong headers/body của tool động. Domain cho phép:{" "}
        <strong>{provider.allowed_domains || "(chưa cấu hình)"}</strong>
        {provider.base_url ? ` · Base URL: ${provider.base_url}` : ""}
      </Alert>

      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography variant="subtitle2" fontWeight={700}>
          Danh sách tài khoản ({accounts.length})
        </Typography>
        <Stack direction="row" spacing={1}>
          <IconButton size="small" onClick={loadAccounts} disabled={loading}>
            <RefreshIcon fontSize="small" />
          </IconButton>
          <Button
            size="small"
            variant={showForm && !form.id ? "outlined" : "contained"}
            startIcon={<AddIcon fontSize="small" />}
            onClick={() => {
              if (showForm && !form.id) {
                setShowForm(false);
              } else {
                setForm({ ...EMPTY_ACCOUNT });
                setShowForm(true);
              }
            }}
          >
            {showForm && !form.id ? "Ẩn form" : "Thêm tài khoản"}
          </Button>
        </Stack>
      </Stack>

      {showForm && (
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography variant="subtitle2" fontWeight={700} mb={1.5}>
          {form.id ? `Sửa tài khoản #${form.id}` : `Thêm tài khoản cho ${provider.display_name}`}
        </Typography>
        <Stack spacing={1.5}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <TextField
              size="small"
              label="Tên gợi nhớ (Label)"
              fullWidth
              value={form.label}
              onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
              placeholder="VD: Key chính, TK dự phòng..."
            />
            <TextField
              size="small"
              label="Priority (nhỏ = ưu tiên)"
              type="number"
              sx={{ width: { xs: "100%", sm: 160 } }}
              value={form.priority}
              onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
            />
          </Stack>
          <TextField
            size="small"
            type="password"
            label={
              form.id
                ? "API Key mới (để trống nếu giữ nguyên)"
                : provider.auth_type === "none"
                ? "API Key (không bắt buộc)"
                : "API Key (mã hóa AES-GCM trong D1)"
            }
            fullWidth
            value={form.api_key}
            onChange={(e) => setForm((f) => ({ ...f, api_key: e.target.value }))}
          />
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <TextField
              size="small"
              label="Model mặc định (tùy chọn)"
              fullWidth
              value={form.default_model}
              onChange={(e) => setForm((f) => ({ ...f, default_model: e.target.value }))}
            />
            <TextField
              size="small"
              label="Base URL riêng (ghi đè provider)"
              fullWidth
              value={form.base_url}
              onChange={(e) => setForm((f) => ({ ...f, base_url: e.target.value }))}
              placeholder={provider.base_url || "https://api.example.com/v1"}
            />
          </Stack>
          <TextField
            size="small"
            label="Ghi chú"
            fullWidth
            value={form.note}
            onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
          />
          <Stack direction="row" spacing={1} justifyContent="flex-end">
            {form.id && (
              <Button size="small" color="inherit" onClick={() => { setForm({ ...EMPTY_ACCOUNT }); setShowForm(false); }}>
                Hủy sửa
              </Button>
            )}
            <Button
              size="small"
              variant="contained"
              startIcon={saving ? <CircularProgress size={14} color="inherit" /> : <SaveOutlinedIcon />}
              disabled={saving}
              onClick={handleSave}
            >
              {form.id ? "Cập nhật TK" : "Thêm tài khoản"}
            </Button>
          </Stack>
        </Stack>
      </Paper>
      )}

      {loading ? (
        <Box py={3} textAlign="center">
          <CircularProgress size={22} />
        </Box>
      ) : accounts.length === 0 ? (
        <Alert severity="warning">Chưa có tài khoản nào cho {provider.display_name}.</Alert>
      ) : (
        <Stack spacing={1}>
          {accounts.map((acc) => (
            <Paper
              key={acc.id}
              variant="outlined"
              sx={{
                p: 1.5,
                opacity: acc.is_active ? 1 : 0.6,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1.5,
                flexWrap: "wrap",
              }}
            >
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                  <Typography variant="body2" fontWeight={700}>
                    {acc.label}
                  </Typography>
                  <Chip size="small" label={`P${acc.priority}`} variant="outlined" />
                  <Chip size="small" label={acc.key_hint || "(no-key)"} />
                  {acc.default_model && <Chip size="small" color="primary" variant="outlined" label={acc.default_model} />}
                </Stack>
                {(acc.base_url || acc.note) && (
                  <Typography variant="caption" color="text.secondary" display="block" mt={0.25}>
                    {[acc.base_url, acc.note].filter(Boolean).join(" · ")}
                  </Typography>
                )}
              </Box>
              <Stack direction="row" alignItems="center" spacing={0.5}>
                <Switch size="small" checked={Boolean(acc.is_active)} onChange={() => handleToggle(acc)} />
                <Tooltip title="Sửa">
                  <IconButton
                    size="small"
                    onClick={() => {
                      setShowForm(true);
                      setForm({
                        id: acc.id,
                        label: acc.label,
                        api_key: "",
                        base_url: acc.base_url || "",
                        default_model: acc.default_model || "",
                        priority: acc.priority ?? 10,
                        is_active: acc.is_active ? 1 : 0,
                        note: acc.note || "",
                      });
                    }}
                  >
                    <EditOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Xóa">
                  <IconButton size="small" color="error" onClick={() => handleDelete(acc)}>
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
            </Paper>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

/**
 * Panel quản lý danh sách Custom AI Providers (+ Thêm AI mới ngay trên UI, không cần sửa code).
 */
export default function CustomProvidersPanel({ active, providers, onRefresh, onSelectProvider, onNotify }) {
  const [form, setForm] = useState({ ...EMPTY_PROVIDER });
  const [saving, setSaving] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);

  useEffect(() => {
    if (!active) return;
    onRefresh?.();
  }, [active]);

  const handleNameChange = (val) => {
    setForm((f) => ({
      ...f,
      display_name: val,
      slug: !f.id && !slugTouched ? toSlug(val) : f.slug,
    }));
  };

  const handleSave = async () => {
    if (!form.display_name.trim()) {
      onNotify?.("Vui lòng nhập tên nhà cung cấp AI.", "warning");
      return;
    }
    const cleanSlug = toSlug(form.slug || form.display_name);
    if (!cleanSlug || cleanSlug.length < 2) {
      onNotify?.("Slug phải từ 2 ký tự (chỉ dùng a-z, 0-9, _).", "warning");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        display_name: form.display_name.trim(),
        slug: cleanSlug,
        category: form.category,
        base_url: form.base_url.trim(),
        allowed_domains: form.allowed_domains.trim(),
        auth_type: form.auth_type,
        auth_header: form.auth_header.trim() || (form.auth_type === "bearer" ? "Authorization" : "X-API-Key"),
        sort_order: Number(form.sort_order) || 100,
        is_active: form.is_active ? 1 : 0,
        note: form.note.trim(),
      };
      if (form.id) {
        await d1Api.updateCustomProvider(form.id, payload);
        onNotify?.(`Đã cập nhật provider "${payload.display_name}".`, "success");
      } else {
        await d1Api.createCustomProvider(payload);
        onNotify?.(`Đã thêm "${payload.display_name}" — tab đã xuất hiện ngay trên thanh cấu hình!`, "success");
      }
      setForm({ ...EMPTY_PROVIDER });
      setSlugTouched(false);
      await onRefresh?.();
    } catch (err) {
      onNotify?.(err?.message || "Không lưu được provider.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (p) => {
    try {
      await d1Api.updateCustomProvider(p.id, { is_active: p.is_active ? 0 : 1 });
      await onRefresh?.();
    } catch (err) {
      onNotify?.(err?.message || "Không cập nhật trạng thái được.", "error");
    }
  };

  const handleDelete = async (p) => {
    try {
      await d1Api.deleteCustomProvider(p.id);
      onNotify?.(`Đã xóa provider "${p.display_name}" và toàn bộ tài khoản liên quan.`, "info");
      if (form.id === p.id) {
        setForm({ ...EMPTY_PROVIDER });
        setSlugTouched(false);
      }
      await onRefresh?.();
    } catch (err) {
      onNotify?.(err?.message || "Không xóa được provider.", "error");
    }
  };

  return (
    <Stack spacing={2}>
      <Alert severity="info">
        Thêm dịch vụ AI mới trực tiếp tại đây (VD: <strong>VieNeu TTS</strong>, <strong>Grok</strong>,{" "}
        <strong>Kling</strong>, <strong>Suno</strong>…). Sau khi lưu, dịch vụ sẽ tự hiện thành 1 tab{" "}
        <strong>(Đa TK)</strong> ở thanh trên và dùng được ngay qua <strong>{`{{SECRET:<slug>}}`}</strong> mà không cần sửa code.
      </Alert>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography variant="subtitle2" fontWeight={700} mb={1.5}>
          {form.id ? `Sửa dịch vụ AI: ${form.display_name}` : "Thêm dịch vụ AI mới"}
        </Typography>
        <Stack spacing={1.5}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <TextField
              size="small"
              label="Tên hiển thị"
              fullWidth
              value={form.display_name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="VD: VieNeu TTS"
            />
            <TextField
              size="small"
              label="Slug (không dấu, dùng cho {{SECRET:slug}})"
              fullWidth
              disabled={Boolean(form.id)}
              value={form.slug}
              onChange={(e) => {
                setSlugTouched(true);
                setForm((f) => ({ ...f, slug: toSlug(e.target.value) }));
              }}
              placeholder="VD: vieneu"
            />
          </Stack>

          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <FormControl size="small" fullWidth>
              <InputLabel>Loại dịch vụ</InputLabel>
              <Select
                label="Loại dịch vụ"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              >
                {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                  <MenuItem key={k} value={k}>
                    {lbl}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <FormControl size="small" fullWidth>
              <InputLabel>Kiểu xác thực</InputLabel>
              <Select
                label="Kiểu xác thực"
                value={form.auth_type}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((f) => ({
                    ...f,
                    auth_type: val,
                    auth_header: val === "bearer" ? "Authorization" : val === "header" ? "X-API-Key" : "",
                  }));
                }}
              >
                <MenuItem value="bearer">Bearer Token (Authorization)</MenuItem>
                <MenuItem value="header">Header riêng (X-API-Key…)</MenuItem>
                <MenuItem value="none">Không cần API Key (Free)</MenuItem>
              </Select>
            </FormControl>
            {form.auth_type === "header" && (
              <TextField
                size="small"
                label="Tên Header"
                sx={{ minWidth: 160 }}
                value={form.auth_header}
                onChange={(e) => setForm((f) => ({ ...f, auth_header: e.target.value }))}
              />
            )}
          </Stack>

          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <TextField
              size="small"
              label="Base URL"
              fullWidth
              value={form.base_url}
              onChange={(e) => setForm((f) => ({ ...f, base_url: e.target.value }))}
              placeholder="VD: https://api.vieneu.io/api/v1"
            />
            <TextField
              size="small"
              label="Domain cho phép (cách dấu phẩy, tự lấy từ Base URL)"
              fullWidth
              value={form.allowed_domains}
              onChange={(e) => setForm((f) => ({ ...f, allowed_domains: e.target.value }))}
              placeholder="api.vieneu.io"
            />
          </Stack>

          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <TextField
              size="small"
              label="Ghi chú"
              fullWidth
              value={form.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
            />
            <TextField
              size="small"
              label="Thứ tự tab"
              type="number"
              sx={{ width: { xs: "100%", sm: 130 } }}
              value={form.sort_order}
              onChange={(e) => setForm((f) => ({ ...f, sort_order: e.target.value }))}
            />
          </Stack>

          <Stack direction="row" spacing={1} justifyContent="flex-end">
            {form.id && (
              <Button
                size="small"
                color="inherit"
                onClick={() => {
                  setForm({ ...EMPTY_PROVIDER });
                  setSlugTouched(false);
                }}
              >
                Hủy sửa
              </Button>
            )}
            <Button
              size="small"
              variant="contained"
              startIcon={saving ? <CircularProgress size={14} color="inherit" /> : <AddIcon />}
              disabled={saving}
              onClick={handleSave}
            >
              {form.id ? "Cập nhật dịch vụ" : "Thêm dịch vụ AI"}
            </Button>
          </Stack>
        </Stack>
      </Paper>

      <Divider />

      <Typography variant="subtitle2" fontWeight={700}>
        Dịch vụ AI đã thêm ({providers.length})
      </Typography>
      {providers.length === 0 ? (
        <Alert severity="warning">Chưa có dịch vụ AI tùy biến nào. Thêm ở form phía trên để tạo tab mới.</Alert>
      ) : (
        <Stack spacing={1}>
          {providers.map((p) => (
            <Paper
              key={p.id}
              variant="outlined"
              sx={{
                p: 1.5,
                opacity: p.is_active ? 1 : 0.6,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1.5,
                flexWrap: "wrap",
              }}
            >
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                  <Typography variant="body2" fontWeight={700}>
                    {p.display_name}
                  </Typography>
                  <Chip size="small" label={`{{SECRET:${p.slug}}}`} variant="outlined" color="primary" />
                  <Chip size="small" label={CATEGORY_LABELS[p.category] || p.category} />
                  <Chip
                    size="small"
                    color={p.active_account_count > 0 ? "success" : "default"}
                    label={`${p.active_account_count}/${p.account_count} TK bật`}
                  />
                </Stack>
                <Typography variant="caption" color="text.secondary" display="block" mt={0.25}>
                  {[p.base_url, p.allowed_domains ? `allow: ${p.allowed_domains}` : "", p.note].filter(Boolean).join(" · ")}
                </Typography>
              </Box>
              <Stack direction="row" alignItems="center" spacing={0.5}>
                {Boolean(p.is_active) && (
                  <Button size="small" variant="outlined" onClick={() => onSelectProvider?.(p.slug)}>
                    Quản lý TK
                  </Button>
                )}
                <Switch size="small" checked={Boolean(p.is_active)} onChange={() => handleToggle(p)} />
                <Tooltip title="Sửa">
                  <IconButton
                    size="small"
                    onClick={() => {
                      setSlugTouched(true);
                      setForm({
                        id: p.id,
                        display_name: p.display_name,
                        slug: p.slug,
                        category: p.category || "other",
                        base_url: p.base_url || "",
                        allowed_domains: p.allowed_domains || "",
                        auth_type: p.auth_type || "bearer",
                        auth_header: p.auth_header || "Authorization",
                        sort_order: p.sort_order ?? 100,
                        is_active: p.is_active ? 1 : 0,
                        note: p.note || "",
                      });
                    }}
                  >
                    <EditOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Xóa">
                  <IconButton size="small" color="error" onClick={() => handleDelete(p)}>
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
            </Paper>
          ))}
        </Stack>
      )}
    </Stack>
  );
}
