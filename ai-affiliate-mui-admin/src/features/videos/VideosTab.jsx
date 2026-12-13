import React, { useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  FormControlLabel,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import SaveIcon from "@mui/icons-material/Save";

const INITIAL_FORM = {
  product_id: "",
  title_caption: "",
  hashtags_used: "",
  status: "scheduled",
  scheduled_at: "",
  hook_text: "",
  script_body: "",
  cta_text: "",
};

const INITIAL_CONFIG_FORM = {
  enabled: true,
  daily_video_limit: 6,
  slots_text: "08:30,11:30,14:30,17:30,20:00,21:30",
  min_gap_minutes: 90,
};

function formatScheduleDateTime(raw) {
  if (!raw) return "Chưa đặt lịch";
  const d = new Date(
    raw.includes("T") && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw) ? `${raw}+07:00` : raw
  );
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour12: false,
  });
}

export default function VideosTab({
  items,
  products = [],
  auto24hConfig,
  onSaveAuto24hConfig,
  onFetchProductHashtags,
  onCreate,
  onDelete,
  onRunDueNow,
}) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [runningDue, setRunningDue] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [cfgForm, setCfgForm] = useState(INITIAL_CONFIG_FORM);

  useEffect(() => {
    if (!auto24hConfig) return;
    setCfgForm({
      enabled: Boolean(auto24hConfig.enabled ?? true),
      daily_video_limit: Number(auto24hConfig.daily_video_limit ?? auto24hConfig.dailyVideoLimit ?? 6),
      slots_text:
        auto24hConfig.slots_text ||
        (Array.isArray(auto24hConfig.slots)
          ? auto24hConfig.slots.join(",")
          : INITIAL_CONFIG_FORM.slots_text),
      min_gap_minutes: Number(auto24hConfig.min_gap_minutes ?? auto24hConfig.minGapMinutes ?? 90),
    });
  }, [auto24hConfig]);

  const productMap = useMemo(() => {
    const map = new Map();
    products.forEach((p) => {
      map.set(Number(p.id), p);
    });
    return map;
  }, [products]);

  const handleSelectProduct = async (productIdValue) => {
    const prod = productMap.get(Number(productIdValue));
    setForm((prev) => ({
      ...prev,
      product_id: productIdValue,
      title_caption:
        prev.title_caption || (prod ? `${prod.title} — Demo kịch bản` : ""),
    }));
    if (!productIdValue || !onFetchProductHashtags) return;

    const attached = await onFetchProductHashtags(Number(productIdValue));
    if (Array.isArray(attached) && attached.length > 0) {
      const joined = attached
        .map((h) => (h.tag.startsWith("#") ? h.tag : `#${h.tag}`))
        .join(" ");
      setForm((prev) => ({ ...prev, hashtags_used: joined }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.product_id) return;

    const normalizedStatus =
      form.scheduled_at && form.status === "draft" ? "scheduled" : form.status;

    await onCreate({
      product_id: Number(form.product_id),
      title_caption: form.title_caption.trim() || null,
      hashtags_used: form.hashtags_used.trim() || null,
      scheduled_at: form.scheduled_at ? form.scheduled_at.trim() : null,
      status: normalizedStatus,
      hook_text: form.hook_text.trim() || null,
      script_body: form.script_body.trim() || null,
      cta_text: form.cta_text.trim() || null,
    });
    setForm(INITIAL_FORM);
  };

  const handleRunDue = async () => {
    if (!onRunDueNow) return;
    setRunningDue(true);
    try {
      await onRunDueNow();
    } finally {
      setRunningDue(false);
    }
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (!onSaveAuto24hConfig) return;
    setSavingConfig(true);
    try {
      await onSaveAuto24hConfig({
        enabled: cfgForm.enabled,
        daily_video_limit: Number(cfgForm.daily_video_limit || 6),
        slots_text: cfgForm.slots_text,
        min_gap_minutes: Number(cfgForm.min_gap_minutes || 90),
      });
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <Stack spacing={3}>
      <Card variant="outlined">
        <CardContent sx={{ p: 3 }}>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            justifyContent="space-between"
            alignItems={{ xs: "flex-start", sm: "center" }}
            spacing={1.5}
            sx={{ mb: 2 }}
          >
            <Box>
              <Typography variant="subtitle1">
                Cấu hình tự động lên lịch trong ngày (Lưu trên D1)
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Áp dụng cho các sản phẩm bật công tắc tự động — lưu trực tiếp vào bảng <code>auto_24h_config</code> trên database D1.
              </Typography>
            </Box>

            <FormControlLabel
              control={
                <Switch
                  checked={cfgForm.enabled}
                  onChange={(e) =>
                    setCfgForm((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                />
              }
              label={cfgForm.enabled ? "Đang bật tự động 24h" : "Đang tắt tự động 24h"}
            />
          </Stack>

          <Box component="form" onSubmit={handleSaveConfig}>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "1fr",
                  sm: "repeat(2, 1fr)",
                  md: "1fr 2.2fr 1fr auto",
                },
                gap: 2,
                alignItems: "center",
              }}
            >
              <TextField
                type="number"
                size="small"
                label="Số lượng / ngày"
                inputProps={{ min: 1, max: 50 }}
                value={cfgForm.daily_video_limit}
                onChange={(e) =>
                  setCfgForm((prev) => ({
                    ...prev,
                    daily_video_limit: e.target.value,
                  }))
                }
                fullWidth
              />

              <TextField
                size="small"
                label="Danh sách khung giờ (HH:mm, cách nhau dấu phẩy)"
                value={cfgForm.slots_text}
                onChange={(e) =>
                  setCfgForm((prev) => ({ ...prev, slots_text: e.target.value }))
                }
                fullWidth
              />

              <TextField
                type="number"
                size="small"
                label="Giãn cách tối thiểu (phút)"
                inputProps={{ min: 15, max: 720 }}
                value={cfgForm.min_gap_minutes}
                onChange={(e) =>
                  setCfgForm((prev) => ({
                    ...prev,
                    min_gap_minutes: e.target.value,
                  }))
                }
                fullWidth
              />

              <Button
                type="submit"
                variant="contained"
                startIcon={<SaveIcon fontSize="small" />}
                disabled={savingConfig}
                sx={{ height: 40, px: 2 }}
              >
                {savingConfig ? "Đang lưu..." : "Lưu cấu hình"}
              </Button>
            </Box>
          </Box>
        </CardContent>
      </Card>

      <Card variant="outlined">
        <CardContent sx={{ p: 3 }}>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            justifyContent="space-between"
            alignItems={{ xs: "flex-start", sm: "center" }}
            spacing={1.5}
            sx={{ mb: 2.5 }}
          >
            <Box>
              <Typography variant="subtitle1">
                Lên lịch Kịch bản / Video (Tự chạy trực tiếp theo giờ đặt)
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Hệ thống tự chia lịch trong ngày (tối đa {cfgForm.daily_video_limit} mục/ngày) cho các sản phẩm bật công tắc tự động — Cron 1 phút tự quét và cập nhật trạng thái khi tới giờ.
              </Typography>
            </Box>

            <Button
              type="button"
              size="small"
              variant="outlined"
              startIcon={<PlayArrowIcon fontSize="small" />}
              disabled={runningDue}
              onClick={handleRunDue}
            >
              {runningDue ? "Đang quét..." : "Quét các mục tới giờ ngay"}
            </Button>
          </Stack>

          <Box component="form" onSubmit={handleSubmit}>
            <Stack spacing={2.5}>
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "1fr",
                    md: "1.6fr 1.2fr 1fr",
                  },
                  gap: 2.5,
                }}
              >
                <TextField
                  select
                  label="Sản phẩm *"
                  value={form.product_id}
                  onChange={(e) => handleSelectProduct(e.target.value)}
                  required
                  fullWidth
                  helperText={
                    products.length === 0
                      ? "Chưa có sản phẩm nào — hãy thêm ở tab Sản phẩm trước"
                      : undefined
                  }
                >
                  {products.length === 0 ? (
                    <MenuItem value="" disabled>
                      Không có sản phẩm nào
                    </MenuItem>
                  ) : (
                    products.map((product) => (
                      <MenuItem key={product.id} value={String(product.id)}>
                        #{product.id} — {product.title}
                      </MenuItem>
                    ))
                  )}
                </TextField>

                <TextField
                  type="datetime-local"
                  label="Ngày & giờ chạy"
                  value={form.scheduled_at}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      scheduled_at: e.target.value,
                      status:
                        e.target.value && prev.status === "draft"
                          ? "scheduled"
                          : prev.status,
                    }))
                  }
                  InputLabelProps={{ shrink: true }}
                  fullWidth
                />

                <TextField
                  select
                  label="Trạng thái"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  fullWidth
                >
                  <MenuItem value="scheduled">scheduled (Đã lên lịch)</MenuItem>
                  <MenuItem value="draft">draft (Nháp)</MenuItem>
                  <MenuItem value="generating">generating (Đang xử lý)</MenuItem>
                  <MenuItem value="pending_approval">pending_approval (Xong - Chờ duyệt)</MenuItem>
                  <MenuItem value="published">published (Đã đăng)</MenuItem>
                  <MenuItem value="failed">failed (Lỗi)</MenuItem>
                </TextField>
              </Box>

              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "1fr",
                    md: "1.4fr 1.6fr",
                  },
                  gap: 2.5,
                }}
              >
                <TextField
                  label="Tiêu đề / Caption"
                  value={form.title_caption}
                  onChange={(e) => setForm({ ...form, title_caption: e.target.value })}
                  fullWidth
                />
                <TextField
                  label="Hashtags sử dụng (tự điền từ sản phẩm nếu có)"
                  placeholder="#xuhuong #demoaffiliate..."
                  value={form.hashtags_used}
                  onChange={(e) => setForm({ ...form, hashtags_used: e.target.value })}
                  fullWidth
                />
              </Box>

              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "1fr",
                    md: "repeat(3, 1fr)",
                  },
                  gap: 2.5,
                }}
              >
                <TextField
                  label="Hook (3s đầu — để trống tự điền mẫu demo)"
                  value={form.hook_text}
                  onChange={(e) => setForm({ ...form, hook_text: e.target.value })}
                  multiline
                  rows={2}
                  fullWidth
                />
                <TextField
                  label="Script Body (để trống tự điền mẫu demo)"
                  value={form.script_body}
                  onChange={(e) => setForm({ ...form, script_body: e.target.value })}
                  multiline
                  rows={2}
                  fullWidth
                />
                <TextField
                  label="CTA (để trống tự điền mẫu demo)"
                  value={form.cta_text}
                  onChange={(e) => setForm({ ...form, cta_text: e.target.value })}
                  multiline
                  rows={2}
                  fullWidth
                />
              </Box>
            </Stack>

            <Box sx={{ mt: 2.5, display: "flex", justifyContent: "flex-end" }}>
              <Button
                type="submit"
                variant="contained"
                startIcon={<AddIcon />}
                disabled={!form.product_id}
                sx={{ px: 2.5, py: 1 }}
              >
                Lưu lịch Kịch bản / Video
              </Button>
            </Box>
          </Box>
        </CardContent>
      </Card>

      <TableContainer component={Paper} variant="outlined">
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>ID</TableCell>
              <TableCell>Sản phẩm</TableCell>
              <TableCell>Ngày &amp; giờ chạy</TableCell>
              <TableCell>Caption, Hook &amp; Hashtags</TableCell>
              <TableCell>Trạng thái</TableCell>
              <TableCell align="right">Thao tác</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 5, color: "text.secondary" }}>
                  Chưa có kịch bản/video nào
                </TableCell>
              </TableRow>
            ) : (
              items.map((row) => {
                const matchedProduct = productMap.get(Number(row.product_id));
                return (
                  <TableRow key={row.id} hover>
                    <TableCell sx={{ color: "text.secondary" }}>#{row.id}</TableCell>
                    <TableCell sx={{ fontWeight: 500 }}>
                      {matchedProduct
                        ? `#${matchedProduct.id} — ${matchedProduct.title}`
                        : `SP #${row.product_id}`}
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {formatScheduleDateTime(row.scheduled_at)}
                      </Typography>
                      {row.video_url && (
                        <Typography
                          variant="caption"
                          color="secondary.main"
                          sx={{ display: "block", wordBreak: "break-all" }}
                        >
                          {row.video_url}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>
                        {row.title_caption || "(Chưa có caption)"}
                      </Typography>
                      {row.hook_text && (
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                          Hook: {row.hook_text}
                        </Typography>
                      )}
                      {row.script_body && (
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                          Body: {row.script_body}
                        </Typography>
                      )}
                      {row.cta_text && (
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                          CTA: {row.cta_text}
                        </Typography>
                      )}
                      {row.hashtags_used && (
                        <Typography variant="caption" color="primary.main" sx={{ display: "block", mt: 0.25 }}>
                          {row.hashtags_used}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={
                          row.status === "pending_approval" ||
                          row.status === "published"
                            ? `${row.status} · Đã chạy`
                            : row.status === "failed"
                            ? `${row.status} · Lỗi`
                            : `${row.status} · Chờ tới giờ`
                        }
                        size="small"
                        color={
                          row.status === "pending_approval" || row.status === "published"
                            ? "success"
                            : row.status === "failed"
                            ? "error"
                            : "warning"
                        }
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell align="right">
                      <IconButton size="small" color="error" onClick={() => onDelete(row.id)}>
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  );
}
