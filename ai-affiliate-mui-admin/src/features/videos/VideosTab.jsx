import React, { useMemo, useState } from "react";
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  IconButton,
  MenuItem,
  Paper,
  Stack,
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

const INITIAL_FORM = {
  product_id: "",
  prompt_id: "",
  title_caption: "",
  hashtags_used: "",
  status: "scheduled",
  scheduled_at: "",
  hook_text: "",
  script_body: "",
  cta_text: "",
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
  prompts = [],
  onFetchProductHashtags,
  onCreate,
  onDelete,
}) {
  const [form, setForm] = useState(INITIAL_FORM);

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
      prompt_id: form.prompt_id ? Number(form.prompt_id) : null,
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

  return (
    <Stack spacing={3}>
      <Card variant="outlined">
        <CardContent sx={{ p: 3 }}>
          <Typography variant="subtitle1" sx={{ mb: 2.5 }}>
            Lên lịch &amp; tạo Kịch bản / Video (Luồng Demo)
          </Typography>
          <Box component="form" onSubmit={handleSubmit}>
            <Stack spacing={2.5}>
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "1fr",
                    md: "1.5fr 1.2fr 1.2fr 1fr",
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
                  select
                  label="Mẫu kịch bản / Prompt"
                  value={form.prompt_id}
                  onChange={(e) => setForm({ ...form, prompt_id: e.target.value })}
                  fullWidth
                >
                  <MenuItem value="">(Dùng mẫu demo mặc định)</MenuItem>
                  {prompts.map((pr) => (
                    <MenuItem key={pr.id} value={String(pr.id)}>
                      #{pr.id} — {pr.name} (v{pr.version})
                    </MenuItem>
                  ))}
                </TextField>

                <TextField
                  type="datetime-local"
                  label="Ngày & giờ chạy demo"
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
                            ? `${row.status} · Đã tạo`
                            : row.status === "failed"
                            ? `${row.status} · Lỗi`
                            : `${row.status} · Chờ chạy`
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
