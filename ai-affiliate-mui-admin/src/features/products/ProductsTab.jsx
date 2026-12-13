import React, { useState } from "react";
import {
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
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
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";
import WhatshotIcon from "@mui/icons-material/Whatshot";

const INITIAL_FORM = {
  title: "",
  source: "manual",
  external_id: "",
  shop_name: "",
  category: "",
  price: "0",
  stock: "100",
  commission_rate: "10",
  sales_count: "0",
  sales_7d: "0",
  sales_30d: "0",
  rating: "4.9",
  review_count: "0",
  creator_video_count: "0",
  source_url: "",
  status: "new",
  description: "",
  selectedHashtags: [],
};

function formatVndDigits(rawValue) {
  const digitsOnly = String(rawValue ?? "").replace(/\D/g, "");
  if (!digitsOnly) return "";
  const normalized = digitsOnly.replace(/^0+(?=\d)/, "");
  return Number(normalized).toLocaleString("vi-VN");
}

function parseFormattedNumber(formattedValue) {
  const digitsOnly = String(formattedValue ?? "").replace(/\D/g, "");
  return digitsOnly ? Number(digitsOnly) : 0;
}

function getHotBadgeColor(score) {
  const s = Number(score || 0);
  if (s >= 70) return "error";
  if (s >= 45) return "warning";
  return "default";
}

/**
 * Tab Sản phẩm: đầy đủ chỉ số đánh giá độ hot Shopee/TikTok + gắn Hashtag đi chung với sản phẩm
 */
export default function ProductsTab({
  items,
  hashtags = [],
  onCreate,
  onDelete,
  onFetchProductHashtags,
  onSyncProductHashtags,
}) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);

  // Dialog quản lý hashtag cho sản phẩm đã có
  const [tagDialog, setTagDialog] = useState({
    open: false,
    product: null,
    selected: [],
    saving: false,
  });

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleFormattedNumberChange = (field) => (e) => {
    const formatted = formatVndDigits(e.target.value);
    setForm((prev) => ({ ...prev, [field]: formatted }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onCreate({
        productPayload: {
          title: form.title.trim(),
          source: form.source,
          external_id: form.external_id.trim() || null,
          shop_name: form.shop_name.trim() || null,
          category: form.category.trim() || null,
          price: parseFormattedNumber(form.price),
          stock: parseFormattedNumber(form.stock),
          commission_rate: Number(form.commission_rate || 0),
          sales_count: parseFormattedNumber(form.sales_count),
          sales_7d: parseFormattedNumber(form.sales_7d),
          sales_30d: parseFormattedNumber(form.sales_30d),
          rating: Number(form.rating || 0),
          review_count: parseFormattedNumber(form.review_count),
          creator_video_count: parseFormattedNumber(form.creator_video_count),
          source_url: form.source_url.trim() || null,
          status: form.status,
          description: form.description.trim() || null,
        },
        hashtagIds: form.selectedHashtags.map((h) => h.id),
      });
      setForm(INITIAL_FORM);
    } finally {
      setSubmitting(false);
    }
  };

  const openHashtagModal = async (product) => {
    setTagDialog({ open: true, product, selected: [], saving: false });
    if (onFetchProductHashtags) {
      const attached = await onFetchProductHashtags(product.id);
      const attachedIds = new Set((attached || []).map((t) => Number(t.id)));
      const matched = hashtags.filter((h) => attachedIds.has(Number(h.id)));
      setTagDialog((prev) => ({ ...prev, selected: matched }));
    }
  };

  const handleSaveProductHashtags = async () => {
    if (!tagDialog.product || !onSyncProductHashtags) return;
    setTagDialog((prev) => ({ ...prev, saving: true }));
    try {
      await onSyncProductHashtags(
        tagDialog.product.id,
        tagDialog.selected.map((h) => h.id)
      );
      setTagDialog({ open: false, product: null, selected: [], saving: false });
    } finally {
      setTagDialog((prev) => ({ ...prev, saving: false }));
    }
  };

  return (
    <Stack spacing={3}>
      <Card variant="outlined">
        <CardContent sx={{ p: 3 }}>
          <Typography variant="subtitle1" sx={{ mb: 2.5 }}>
            Thêm sản phẩm mới & chỉ số đánh giá độ Hot
          </Typography>

          <Box component="form" onSubmit={handleSubmit}>
            {/* Hàng 1: Thông tin định danh */}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "1fr",
                  md: "2.2fr 1fr 1.1fr 1.1fr 1.1fr",
                },
                gap: 2,
                mb: 2,
              }}
            >
              <TextField
                label="Tên sản phẩm"
                placeholder="VD: Đèn bàn học chống cận cảm ứng"
                value={form.title}
                onChange={handleChange("title")}
                required
                fullWidth
              />
              <TextField
                select
                label="Nguồn"
                value={form.source}
                onChange={handleChange("source")}
                fullWidth
              >
                <MenuItem value="manual">manual</MenuItem>
                <MenuItem value="shopee">shopee</MenuItem>
                <MenuItem value="tiktok">tiktok</MenuItem>
              </TextField>
              <TextField
                label="Mã SP sàn (ID)"
                placeholder="VD: 172948102"
                value={form.external_id}
                onChange={handleChange("external_id")}
                fullWidth
              />
              <TextField
                label="Tên Shop"
                placeholder="VD: Baseus Official"
                value={form.shop_name}
                onChange={handleChange("shop_name")}
                fullWidth
              />
              <TextField
                label="Ngành hàng"
                placeholder="VD: Gia dụng"
                value={form.category}
                onChange={handleChange("category")}
                fullWidth
              />
            </Box>

            {/* Hàng 2: Giá, Tồn kho, Hoa hồng, Lượt bán */}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "1fr",
                  sm: "repeat(3, 1fr)",
                  md: "repeat(6, 1fr)",
                },
                gap: 2,
                mb: 2,
              }}
            >
              <TextField
                label="Giá bán (VND)"
                type="text"
                inputMode="numeric"
                value={form.price}
                onChange={handleFormattedNumberChange("price")}
                slotProps={{
                  input: {
                    endAdornment: <InputAdornment position="end">₫</InputAdornment>,
                  },
                }}
                fullWidth
              />
              <TextField
                label="Tồn kho"
                type="text"
                inputMode="numeric"
                value={form.stock}
                onChange={handleFormattedNumberChange("stock")}
                fullWidth
              />
              <TextField
                label="Hoa hồng (%)"
                type="number"
                inputProps={{ step: "0.5", min: 0, max: 100 }}
                value={form.commission_rate}
                onChange={handleChange("commission_rate")}
                slotProps={{
                  input: {
                    endAdornment: <InputAdornment position="end">%</InputAdornment>,
                  },
                }}
                fullWidth
              />
              <TextField
                label="Tổng lượt bán"
                type="text"
                inputMode="numeric"
                value={form.sales_count}
                onChange={handleFormattedNumberChange("sales_count")}
                fullWidth
              />
              <TextField
                label="Bán 7 ngày"
                type="text"
                inputMode="numeric"
                value={form.sales_7d}
                onChange={handleFormattedNumberChange("sales_7d")}
                fullWidth
              />
              <TextField
                label="Bán 30 ngày"
                type="text"
                inputMode="numeric"
                value={form.sales_30d}
                onChange={handleFormattedNumberChange("sales_30d")}
                fullWidth
              />
            </Box>

            {/* Hàng 3: Rating, Reviews, Video KOC, Trạng thái, Link */}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "1fr",
                  sm: "repeat(2, 1fr)",
                  md: "0.8fr 1fr 1fr 1.1fr 2fr",
                },
                gap: 2,
                mb: 2,
              }}
            >
              <TextField
                label="Sao (Rating)"
                type="number"
                inputProps={{ step: "0.1", min: 0, max: 5 }}
                value={form.rating}
                onChange={handleChange("rating")}
                fullWidth
              />
              <TextField
                label="Lượt đánh giá"
                type="text"
                inputMode="numeric"
                value={form.review_count}
                onChange={handleFormattedNumberChange("review_count")}
                fullWidth
              />
              <TextField
                label="Video KOC gắn"
                type="text"
                inputMode="numeric"
                value={form.creator_video_count}
                onChange={handleFormattedNumberChange("creator_video_count")}
                fullWidth
              />
              <TextField
                select
                label="Trạng thái"
                value={form.status}
                onChange={handleChange("status")}
                fullWidth
              >
                <MenuItem value="new">new (Mới)</MenuItem>
                <MenuItem value="ready">ready (Sẵn sàng)</MenuItem>
                <MenuItem value="out_of_stock">out_of_stock (Hết hàng)</MenuItem>
                <MenuItem value="archived">archived (Lưu trữ)</MenuItem>
              </TextField>
              <TextField
                label="Link sản phẩm"
                placeholder="https://..."
                value={form.source_url}
                onChange={handleChange("source_url")}
                fullWidth
              />
            </Box>

            {/* Hàng 4: Hashtag đi chung với sản phẩm & Mô tả */}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "1fr",
                  md: "1.4fr 1.6fr",
                },
                gap: 2,
              }}
            >
              <Autocomplete
                multiple
                options={hashtags}
                getOptionLabel={(opt) => `${opt.tag}${opt.niche ? ` (${opt.niche})` : ""}`}
                value={form.selectedHashtags}
                onChange={(_, val) => setForm((prev) => ({ ...prev, selectedHashtags: val }))}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Hashtags đi chung với sản phẩm"
                    placeholder="Chọn bộ hashtag mặc định..."
                  />
                )}
              />
              <TextField
                label="Điểm nổi bật / Nỗi đau khách hàng"
                placeholder="Ưu điểm chính để AI viết hook & kịch bản..."
                value={form.description}
                onChange={handleChange("description")}
                fullWidth
              />
            </Box>

            <Box sx={{ mt: 2.5, display: "flex", justifyContent: "flex-end" }}>
              <Button
                type="submit"
                variant="contained"
                startIcon={<AddIcon />}
                disabled={submitting}
                sx={{ px: 2.5, py: 1 }}
              >
                {submitting ? "Đang lưu..." : "Lưu sản phẩm"}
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
              <TableCell>Nguồn / Ngách</TableCell>
              <TableCell align="right">Giá bán</TableCell>
              <TableCell align="right">Hoa hồng</TableCell>
              <TableCell align="right">Bán (7d / Tổng)</TableCell>
              <TableCell align="right">Kho / Sao</TableCell>
              <TableCell align="center">Hot Score</TableCell>
              <TableCell align="right">Thao tác</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} align="center" sx={{ py: 5, color: "text.secondary" }}>
                  Chưa có sản phẩm nào trong database.
                </TableCell>
              </TableRow>
            ) : (
              items.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell sx={{ color: "text.secondary" }}>#{row.id}</TableCell>
                  <TableCell>
                    <Typography variant="body2" fontWeight={600}>
                      {row.title}
                    </Typography>
                    {row.shop_name && (
                      <Typography variant="caption" color="text.secondary">
                        Shop: {row.shop_name}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">{row.source}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {row.category || "-"}
                    </Typography>
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    {Number(row.price || 0).toLocaleString("vi-VN")} ₫
                  </TableCell>
                  <TableCell align="right">
                    <Chip
                      label={`${Number(row.commission_rate || 0)}%`}
                      size="small"
                      color={Number(row.commission_rate || 0) >= 10 ? "success" : "default"}
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Typography variant="body2" fontWeight={600}>
                      +{Number(row.sales_7d || 0).toLocaleString("vi-VN")}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Tổng: {Number(row.sales_count || 0).toLocaleString("vi-VN")}
                    </Typography>
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Typography variant="body2">
                      Kho: {Number(row.stock || 0).toLocaleString("vi-VN")}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {Number(row.rating || 0).toFixed(1)}★ ({Number(row.review_count || 0).toLocaleString("vi-VN")})
                    </Typography>
                  </TableCell>
                  <TableCell align="center">
                    <Chip
                      icon={<WhatshotIcon sx={{ fontSize: 15 }} />}
                      label={Number(row.hot_score || 0).toFixed(1)}
                      size="small"
                      color={getHotBadgeColor(row.hot_score)}
                    />
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Tooltip title="Gắn / Sửa Hashtags của sản phẩm">
                      <IconButton size="small" color="primary" onClick={() => openHashtagModal(row)}>
                        <LocalOfferOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <IconButton size="small" color="error" onClick={() => onDelete(row.id)}>
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Modal chỉnh sửa bộ hashtag đi chung với sản phẩm */}
      <Dialog
        open={tagDialog.open}
        onClose={() => setTagDialog({ open: false, product: null, selected: [], saving: false })}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          Hashtags đi chung với: {tagDialog.product?.title}
        </DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          <Autocomplete
            multiple
            options={hashtags}
            getOptionLabel={(opt) => `${opt.tag}${opt.niche ? ` (${opt.niche})` : ""}`}
            value={tagDialog.selected}
            onChange={(_, val) => setTagDialog((prev) => ({ ...prev, selected: val }))}
            sx={{ mt: 1 }}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Danh sách Hashtags của sản phẩm"
                placeholder="Chọn thêm hoặc gỡ bỏ hashtag..."
              />
            )}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={() => setTagDialog({ open: false, product: null, selected: [], saving: false })}
          >
            Hủy
          </Button>
          <Button
            variant="contained"
            disabled={tagDialog.saving}
            onClick={handleSaveProductHashtags}
          >
            {tagDialog.saving ? "Đang lưu..." : "Lưu Hashtags"}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
