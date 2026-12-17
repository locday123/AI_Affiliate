import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  Switch,
  TableRow,
  TextField,
  Tooltip,
  Typography,
  useTheme,
} from "@mui/material";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import AddIcon from "@mui/icons-material/Add";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import TuneIcon from "@mui/icons-material/Tune";
import LocalFireDepartmentIcon from "@mui/icons-material/LocalFireDepartment";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import { d1Api } from "../../services/d1Api";

const SOURCES = ["tiktok", "shopee", "manual"];
const STATUSES = ["new", "ready", "posted", "archived"];

const INITIAL_FORM = {
  title: "",
  source: "tiktok",
  external_id: "",
  shop_name: "",
  category: "",
  price: 0,
  stock: 100,
  commission_rate: 10,
  sales_count: 0,
  sales_7d: 0,
  sales_30d: 0,
  rating: 4.9,
  review_count: 0,
  creator_video_count: 0,
  status: "new",
  source_url: "",
  thumbnail_url: "",
  description: "",
  hashtag_ids: [],
};

function formatVnd(val) {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return "0 đ";
  return `${num.toLocaleString("vi-VN")} đ`;
}

function estimateHotScore(form) {
  const s7 = Math.max(0, Number(form.sales_7d || 0));
  const s30 = Math.max(0, Number(form.sales_30d || 0));
  const totalSales = Math.max(0, Number(form.sales_count || 0));
  const comm = Math.max(0, Number(form.commission_rate || 0));
  const rating = Math.min(5, Math.max(0, Number(form.rating || 0)));
  const reviews = Math.max(0, Number(form.review_count || 0));
  const koc = Math.max(0, Number(form.creator_video_count || 0));

  const salesSignal = Math.min(40, Math.log10(s7 * 4 + s30 + totalSales * 0.25 + 1) * 11);
  const commSignal = Math.min(20, comm * 0.9);
  const ratingSignal = rating > 0 ? ((rating - 3.5) / 1.5) * 15 : 0;
  const socialSignal = Math.min(25, Math.log10(reviews + koc * 15 + 1) * 9);

  const raw = salesSignal + commSignal + Math.max(0, ratingSignal) + socialSignal;
  return Number(Math.min(100, raw).toFixed(1));
}

export default function ProductsTab({
  products,
  items,
  hashtags,
  productHashtagsMap,
  onReload,
  onNotify,
  onCreate,
  onDelete,
  onToggleAi,
  onFetchProductHashtags,
  onSyncProductHashtags,
}) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const headingColor = isDark ? "#f8fafc" : "#0f172a";
  const mutedColor = isDark ? "#94a3b8" : "#475569";
  const mutedTextColor = mutedColor;
  const placeholderColor = isDark ? "#64748b" : "#94a3b8";
  const salesPosColor = isDark ? "#86efac" : "#15803d";
  const dashedBorderColor = isDark ? "1px dashed rgba(148,163,184,0.22)" : "1px dashed #cbd5e1";
  const hotButtonBorder = isDark ? "rgba(148,163,184,0.28)" : "#cbd5e1";
  const hotSectionLabelColor = isDark ? "#a5b4fc" : "#4f46e5";

  const [form, setForm] = useState(INITIAL_FORM);
  const [showHotFields, setShowHotFields] = useState(false);
  const hotButtonColor = showHotFields ? "#ffffff" : (isDark ? "#e2e8f0" : "#1e293b");
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [hashtagModalOpen, setHashtagModalOpen] = useState(false);
  const [activeProduct, setActiveProduct] = useState(null);
  const [selectedHashtagIds, setSelectedHashtagIds] = useState([]);
  const [savingHashtags, setSavingHashtags] = useState(false);
  const [localHashtagsMap, setLocalHashtagsMap] = useState({});

  const safeHashtags = Array.isArray(hashtags) ? hashtags : [];
  const safeProducts = useMemo(() => {
    if (Array.isArray(products) && products.length > 0) return products;
    if (Array.isArray(products)) return products;
    if (Array.isArray(items)) return items;
    return [];
  }, [products, items]);

  const effectiveHashtagsMap = useMemo(
    () => ({
      ...(productHashtagsMap && typeof productHashtagsMap === "object" ? productHashtagsMap : {}),
      ...localHashtagsMap,
    }),
    [productHashtagsMap, localHashtagsMap]
  );

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      hashtag_ids: prev.hashtag_ids.filter((id) =>
        safeHashtags.some((h) => Number(h.id) === Number(id))
      ),
    }));
  }, [safeHashtags]);

  const hashtagById = useMemo(() => {
    const map = new Map();
    safeHashtags.forEach((h) => map.set(Number(h.id), h));
    return map;
  }, [safeHashtags]);

  const previewHotScore = useMemo(() => estimateHotScore(form), [form]);

  const advancedFilledCount = useMemo(() => {
    let count = 0;
    if (form.external_id?.trim()) count += 1;
    if (form.shop_name?.trim()) count += 1;
    if (form.category?.trim()) count += 1;
    if (Number(form.stock || 0) !== 100) count += 1;
    if (Number(form.sales_count || 0) > 0) count += 1;
    if (Number(form.sales_7d || 0) > 0) count += 1;
    if (Number(form.sales_30d || 0) > 0) count += 1;
    if (Number(form.rating || 4.9) !== 4.9) count += 1;
    if (Number(form.review_count || 0) > 0) count += 1;
    if (Number(form.creator_video_count || 0) > 0) count += 1;
    if (form.status !== "new") count += 1;
    if (form.source_url?.trim()) count += 1;
    if (form.description?.trim()) count += 1;
    return count;
  }, [form]);

  const notifyUser = (msg, severity = "info") => {
    if (typeof onNotify === "function") {
      onNotify(msg, severity);
    }
  };

  const reloadData = async () => {
    if (typeof onReload === "function") {
      await onReload();
    }
  };

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      notifyUser("Vui lòng nhập tên sản phẩm", "warning");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        source: form.source,
        external_id: form.external_id.trim() || null,
        shop_name: form.shop_name.trim() || null,
        category: form.category.trim() || null,
        price: Number(form.price || 0),
        stock: Number(form.stock || 0),
        commission_rate: Number(form.commission_rate || 0),
        sales_count: Number(form.sales_count || 0),
        sales_7d: Number(form.sales_7d || 0),
        sales_30d: Number(form.sales_30d || 0),
        rating: Number(form.rating || 0),
        review_count: Number(form.review_count || 0),
        creator_video_count: Number(form.creator_video_count || 0),
        status: form.status,
        source_url: form.source_url.trim() || null,
        thumbnail_url: form.thumbnail_url.trim() || null,
        description: form.description.trim() || null,
      };

      if (typeof onCreate === "function") {
        await onCreate({ productPayload: payload, hashtagIds: form.hashtag_ids });
      } else {
        const created = await d1Api.create("products", payload);
        const createdId = created?.data?.id;
        if (createdId && form.hashtag_ids.length > 0) {
          await d1Api.syncProductHashtags(createdId, form.hashtag_ids);
        }
        notifyUser("Đã thêm sản phẩm và cập nhật điểm Hot", "success");
        await reloadData();
      }

      setForm(INITIAL_FORM);
    } catch (err) {
      notifyUser(err.message || "Lỗi thêm sản phẩm", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleUploadImage = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploadingImage(true);
    try {
      const res = await d1Api.uploadProductImage(file);
      const uploadedUrl = res?.data?.url;
      if (uploadedUrl) {
        handleFieldChange("thumbnail_url", uploadedUrl);
        notifyUser("Đã tải ảnh sản phẩm lên Cloudinary", "success");
      } else {
        throw new Error("API upload không trả về URL ảnh");
      }
    } catch (err) {
      notifyUser(err.message || "Lỗi tải ảnh lên Cloudinary", "error");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleDelete = async (product) => {
    try {
      if (typeof onDelete === "function") {
        await onDelete(product.id);
      } else {
        await d1Api.remove("products", product.id);
        notifyUser(`Đã xóa sản phẩm #${product.id}`, "success");
        await reloadData();
      }
    } catch (err) {
      notifyUser(err.message || "Lỗi xóa sản phẩm", "error");
    }
  };

  const openHashtagModal = async (product) => {
    setActiveProduct(product);
    const cachedIds = (effectiveHashtagsMap?.[product.id] || []).map((h) => Number(h.id));
    setSelectedHashtagIds(cachedIds);
    setHashtagModalOpen(true);

    try {
      const list =
        typeof onFetchProductHashtags === "function"
          ? await onFetchProductHashtags(product.id)
          : (await d1Api.getProductHashtags(product.id))?.data || [];
      const ids = (Array.isArray(list) ? list : []).map((h) => Number(h.id));
      setSelectedHashtagIds(ids);
      setLocalHashtagsMap((prev) => ({ ...prev, [product.id]: list }));
    } catch {
      // Giữ danh sách cache nếu request phụ gặp lỗi
    }
  };

  const handleSaveProductHashtags = async () => {
    if (!activeProduct) return;
    setSavingHashtags(true);
    try {
      if (typeof onSyncProductHashtags === "function") {
        await onSyncProductHashtags(activeProduct.id, selectedHashtagIds);
      } else {
        await d1Api.syncProductHashtags(activeProduct.id, selectedHashtagIds);
        notifyUser(`Đã lưu hashtags cho "${activeProduct.title}"`, "success");
        await reloadData();
      }
      const nextTags = selectedHashtagIds
        .map((id) => hashtagById.get(Number(id)))
        .filter(Boolean);
      setLocalHashtagsMap((prev) => ({ ...prev, [activeProduct.id]: nextTags }));
      setHashtagModalOpen(false);
    } catch (err) {
      notifyUser(err.message || "Lỗi lưu hashtags sản phẩm", "error");
    } finally {
      setSavingHashtags(false);
    }
  };

  return (
    <Stack spacing={2.5}>
      <Card
        sx={{
          bgcolor: "background.paper",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 2.5,
        }}
      >
        <CardContent component="form" onSubmit={handleCreate} sx={{ p: 2.5 }}>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            justifyContent="space-between"
            alignItems={{ xs: "flex-start", sm: "center" }}
            spacing={1.5}
            sx={{ mb: 2 }}
          >
            <Box>
              <Typography variant="subtitle1" fontWeight={700} color={headingColor}>
                Thêm sản phẩm nhanh
              </Typography>
              <Typography variant="caption" color={mutedTextColor}>
                Nhập thông tin cơ bản để lưu ngay; bấm <strong>Chỉ số Hot</strong> khi cần chấm điểm chi tiết.
              </Typography>
            </Box>

            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
              <Chip
                icon={<LocalFireDepartmentIcon sx={{ fontSize: 16 }} />}
                label={`Dự kiến Hot: ${previewHotScore}`}
                size="small"
                sx={{
                  bgcolor:
                    previewHotScore >= 70
                      ? "rgba(239,68,68,0.16)"
                      : previewHotScore >= 40
                      ? "rgba(245,158,11,0.16)"
                      : (isDark ? "rgba(148,163,184,0.14)" : "#f1f5f9"),
                  color:
                    previewHotScore >= 70
                      ? "#fca5a5"
                      : previewHotScore >= 40
                      ? "#fcd34d"
                      : (isDark ? "#cbd5e1" : "#334155"),
                  fontWeight: 700,
                }}
              />

              <Button
                type="button"
                size="small"
                variant={showHotFields ? "contained" : "outlined"}
                startIcon={<TuneIcon fontSize="small" />}
                endIcon={showHotFields ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                onClick={() => setShowHotFields((prev) => !prev)}
                sx={{
                  textTransform: "none",
                  borderRadius: 2,
                  borderColor: hotButtonBorder,
                  color: hotButtonColor,
                  bgcolor: showHotFields ? "#4f46e5" : "transparent",
                }}
              >
                Chỉ số Hot
                {advancedFilledCount > 0 ? ` (${advancedFilledCount})` : ""}
              </Button>
            </Stack>
          </Stack>

          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "1fr",
                sm: "2fr 1fr",
                md: "2.4fr 0.9fr 1fr 0.9fr",
              },
              gap: 1.5,
              alignItems: "center",
            }}
          >
            <TextField name="product_t_n_s_n_ph_m_1"
              size="small"
              label="Tên sản phẩm *"
              placeholder="VD: Đèn bàn học chống cận..."
              value={form.title}
              onChange={(e) => handleFieldChange("title", e.target.value)}
              required
            />

            <FormControl size="small">
              <InputLabel id="product-source-label" htmlFor="product-source-select">Nguồn</InputLabel>
              <Select
                id="product-source-select"
                labelId="product-source-label"
                name="product_ngu_n_2"
                label="Nguồn"
                value={form.source}
                onChange={(e) => handleFieldChange("source", e.target.value)}
              >
                {SOURCES.map((s) => (
                  <MenuItem key={s} value={s}>
                    {s}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <TextField
              size="small"
              type="number"
              label="Giá bán"
              value={form.price}
              onChange={(e) => handleFieldChange("price", e.target.value)}
              InputProps={{
                endAdornment: <InputAdornment position="end">đ</InputAdornment>,
              }}
            />

            <TextField name="product_hoa_h_ng_3"
              size="small"
              type="number"
              label="Hoa hồng"
              value={form.commission_rate}
              onChange={(e) => handleFieldChange("commission_rate", e.target.value)}
              InputProps={{
                endAdornment: <InputAdornment position="end">%</InputAdornment>,
              }}
            />
          </Box>

          <Stack
            direction={{ xs: "column", md: "row" }}
            spacing={1.5}
            alignItems={{ xs: "stretch", md: "center" }}
            justifyContent="space-between"
            sx={{ mt: 1.5 }}
          >
            <FormControl size="small" sx={{ flex: 1 }}>
              <InputLabel id="product-hashtags-label" htmlFor="product-hashtags-select">Hashtags đi chung với sản phẩm</InputLabel>
              <Select
                id="product-hashtags-select"
                labelId="product-hashtags-label"
                name="product_hashtags_i_chung_v_i_s_n_4"
                multiple
                label="Hashtags đi chung với sản phẩm"
                value={form.hashtag_ids}
                onChange={(e) =>
                  handleFieldChange(
                    "hashtag_ids",
                    e.target.value.map((v) => Number(v))
                  )
                }
                renderValue={(selected) => {
                  const list = Array.isArray(selected) ? selected : [];
                  if (list.length === 0) {
                    return (
                      <Typography variant="body2" color={placeholderColor}>
                        Chọn hashtags đi chung...
                      </Typography>
                    );
                  }
                  return (
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                      {list.map((id) => {
                        const h = hashtagById.get(Number(id));
                        return (
                          <Chip
                            key={id}
                            size="small"
                            label={h ? `#${h.tag}` : `#${id}`}
                          />
                        );
                      })}
                    </Box>
                  );
                }}
              >
                {safeHashtags.map((h) => (
                  <MenuItem key={h.id} value={Number(h.id)}>
                    #{h.tag} {h.category ? `(${h.category})` : ""}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <Button
              type="submit"
              variant="contained"
              startIcon={<AddIcon />}
              disabled={saving}
              sx={{
                minWidth: 156,
                height: 40,
                textTransform: "none",
                fontWeight: 700,
                borderRadius: 2,
                bgcolor: "#6366f1",
                "&:hover": { bgcolor: "#4f46e5" },
              }}
            >
              {saving ? "Đang lưu..." : "Lưu sản phẩm"}
            </Button>
          </Stack>

          <Collapse in={showHotFields} timeout={220} unmountOnExit>
            <Box
              sx={{
                mt: 2,
                pt: 2,
                borderTop: dashedBorderColor,
              }}
            >
              <Typography
                variant="caption"
                fontWeight={700}
                color={hotSectionLabelColor}
                sx={{ display: "block", mb: 1.5 }}
              >
                CHỈ SỐ ĐÁNH GIÁ ĐỘ HOT & THÔNG TIN MỞ RỘNG
              </Typography>

              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "repeat(2, 1fr)",
                    sm: "repeat(3, 1fr)",
                    md: "repeat(6, 1fr)",
                  },
                  gap: 1.5,
                }}
              >
                <TextField name="product_b_n_7_ng_y_5"
                  size="small"
                  type="number"
                  label="Bán 7 ngày"
                  value={form.sales_7d}
                  onChange={(e) => handleFieldChange("sales_7d", e.target.value)}
                />
                <TextField name="product_b_n_30_ng_y_6"
                  size="small"
                  type="number"
                  label="Bán 30 ngày"
                  value={form.sales_30d}
                  onChange={(e) => handleFieldChange("sales_30d", e.target.value)}
                />
                <TextField name="product_t_ng_l_t_b_n_7"
                  size="small"
                  type="number"
                  label="Tổng lượt bán"
                  value={form.sales_count}
                  onChange={(e) => handleFieldChange("sales_count", e.target.value)}
                />
                <TextField name="product_t_n_kho_8"
                  size="small"
                  type="number"
                  label="Tồn kho"
                  value={form.stock}
                  onChange={(e) => handleFieldChange("stock", e.target.value)}
                />
                <TextField name="product_sao_rating_9"
                  size="small"
                  type="number"
                  inputProps={{ step: "0.1", min: "0", max: "5" }}
                  label="Sao (Rating)"
                  value={form.rating}
                  onChange={(e) => handleFieldChange("rating", e.target.value)}
                />
                <TextField name="product_l_t_nh_gi_10"
                  size="small"
                  type="number"
                  label="Lượt đánh giá"
                  value={form.review_count}
                  onChange={(e) => handleFieldChange("review_count", e.target.value)}
                />
              </Box>

              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "1fr",
                    sm: "repeat(2, 1fr)",
                    md: "repeat(4, 1fr)",
                  },
                  gap: 1.5,
                  mt: 1.5,
                }}
              >
                <TextField name="product_video_koc_g_n_11"
                  size="small"
                  type="number"
                  label="Video KOC gắn"
                  value={form.creator_video_count}
                  onChange={(e) =>
                    handleFieldChange("creator_video_count", e.target.value)
                  }
                />
                <TextField name="product_m_sp_s_n_id_12"
                  size="small"
                  label="Mã SP sàn (ID)"
                  value={form.external_id}
                  onChange={(e) => handleFieldChange("external_id", e.target.value)}
                />
                <TextField name="product_t_n_shop_13"
                  size="small"
                  label="Tên Shop"
                  value={form.shop_name}
                  onChange={(e) => handleFieldChange("shop_name", e.target.value)}
                />
                <FormControl size="small">
                  <InputLabel id="product-status-label" htmlFor="product-status-select">Trạng thái</InputLabel>
                  <Select
                    id="product-status-select"
                    labelId="product-status-label"
                    name="product_tr_ng_th_i_14"
                    label="Trạng thái"
                    value={form.status}
                    onChange={(e) => handleFieldChange("status", e.target.value)}
                  >
                    {STATUSES.map((st) => (
                      <MenuItem key={st} value={st}>
                        {st}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Box>

              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", md: "1fr 1fr 1.4fr" },
                  gap: 1.5,
                  mt: 1.5,
                }}
              >
                <TextField
                  size="small"
                  label="Ngành hàng"
                  value={form.category}
                  onChange={(e) => handleFieldChange("category", e.target.value)}
                />
                <TextField name="product_link_s_n_ph_m_15"
                  size="small"
                  label="Link sản phẩm"
                  value={form.source_url}
                  onChange={(e) => handleFieldChange("source_url", e.target.value)}
                />
                <TextField name="product_i_m_n_i_b_t_n_i_au_kh_ch_16"
                  size="small"
                  label="Điểm nổi bật / Nỗi đau khách hàng"
                  value={form.description}
                  onChange={(e) => handleFieldChange("description", e.target.value)}
                />
              </Box>
              <Stack
                direction={{ xs: "column", sm: "row" }}
                spacing={1.5}
                alignItems={{ xs: "stretch", sm: "center" }}
                sx={{ mt: 1.5 }}
              >
                <Avatar
                  src={form.thumbnail_url || undefined}
                  variant="rounded"
                  sx={{ width: 48, height: 48, bgcolor: "action.hover", flexShrink: 0 }}
                >
                  <ImageOutlinedIcon fontSize="small" />
                </Avatar>
                <TextField
                  size="small"
                  fullWidth
                  label="URL ảnh sản phẩm (thumbnail_url)"
                  placeholder="Dán link ảnh hoặc bấm Tải ảnh lên (Cloudinary)"
                  value={form.thumbnail_url}
                  onChange={(e) => handleFieldChange("thumbnail_url", e.target.value)}
                />
                <Button
                  component="label"
                  variant="outlined"
                  startIcon={<CloudUploadOutlinedIcon />}
                  disabled={uploadingImage}
                  sx={{ whiteSpace: "nowrap", flexShrink: 0 }}
                >
                  {uploadingImage ? "Đang tải..." : "Tải ảnh lên"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    hidden
                    onChange={handleUploadImage}
                  />
                </Button>
                {form.thumbnail_url && (
                  <Button
                    size="small"
                    color="inherit"
                    onClick={() => handleFieldChange("thumbnail_url", "")}
                    sx={{ whiteSpace: "nowrap", flexShrink: 0 }}
                  >
                    Xóa ảnh
                  </Button>
                )}
              </Stack>
            </Box>
          </Collapse>
        </CardContent>
      </Card>

      <Card
        sx={{
          bgcolor: "background.paper",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 2.5,
        }}
      >
        <TableContainer>
          <Table size="small">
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
                <TableCell align="center">AI</TableCell>
              <TableCell align="right">Thao tác</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {safeProducts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} align="center" sx={{ py: 4, color: mutedColor }}>
                    Chưa có sản phẩm nào trong D1.
                  </TableCell>
                </TableRow>
              ) : (
                safeProducts.map((p) => {
                  const score = Number(p.hot_score || 0);
                  const attached = effectiveHashtagsMap?.[p.id] || [];
                  return (
                    <TableRow key={p.id} hover>
                      <TableCell>#{p.id}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1.25} alignItems="center">
                          <Avatar
                            src={p.thumbnail_url || undefined}
                            alt={p.title}
                            variant="rounded"
                            sx={{ width: 44, height: 44, bgcolor: "action.hover", flexShrink: 0 }}
                          >
                            <ImageOutlinedIcon fontSize="small" />
                          </Avatar>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" fontWeight={600} color={headingColor}>
                              {p.title}
                            </Typography>
                        {attached.length > 0 && (
                          <Stack direction="row" spacing={0.5} flexWrap="wrap" sx={{ mt: 0.5 }}>
                            {attached.map((h) => (
                              <Chip
                                key={h.id}
                                size="small"
                                label={`#${h.tag}`}
                                sx={{ height: 20, fontSize: "0.7rem" }}
                              />
                            ))}
                          </Stack>
                        )}
                          </Box>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{p.source}</Typography>
                        <Typography variant="caption" color={mutedTextColor}>
                          {p.category || "-"}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">{formatVnd(p.price)}</TableCell>
                      <TableCell align="right">
                        <Chip
                          size="small"
                          label={`${Number(p.commission_rate || 0)}%`}
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="body2" fontWeight={600} color={salesPosColor}>
                          +{Number(p.sales_7d || 0)}
                        </Typography>
                        <Typography variant="caption" color={mutedTextColor}>
                          Tổng: {Number(p.sales_count || 0)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="body2">Kho: {Number(p.stock || 0)}</Typography>
                        <Typography variant="caption" color={mutedTextColor}>
                          {Number(p.rating || 0).toFixed(1)}★ ({Number(p.review_count || 0)})
                        </Typography>
                      </TableCell>
                      <TableCell align="center">
                        <Chip
                          size="small"
                          icon={<LocalFireDepartmentIcon sx={{ fontSize: 15 }} />}
                          label={score.toFixed(1)}
                          sx={{
                            fontWeight: 700,
                            bgcolor:
                              score >= 70
                                ? "rgba(239,68,68,0.18)"
                                : score >= 40
                                ? "rgba(245,158,11,0.18)"
                                : (isDark ? "rgba(100,116,139,0.2)" : "#e2e8f0"),
                            color:
                              score >= 70
                                ? "#fca5a5"
                                : score >= 40
                                ? "#fcd34d"
                                : (isDark ? "#cbd5e1" : "#334155"),
                          }}
                        />
                      </TableCell>
                      <TableCell align="center">
                        <Tooltip
                          title={
                            Number(p.ai_enabled || 0) === 1
                              ? "Đang BẬT chạy AI cho sản phẩm này"
                              : "Đang TẮT chạy AI (bấm để bật)"
                          }
                        >
                          <Switch
                            size="small"
                            checked={Number(p.ai_enabled || 0) === 1}
                            onChange={() => onToggleAi && onToggleAi(p)}
                          />
                        </Tooltip>
                      </TableCell>
                      <TableCell align="right">
                        <Tooltip title="Gắn / sửa Hashtags đi chung">
                          <IconButton
                            size="small"
                            color="primary"
                            onClick={() => openHashtagModal(p)}
                          >
                            <LocalOfferOutlinedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Xóa sản phẩm">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => handleDelete(p)}
                          >
                            <DeleteOutlineIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <Dialog
        open={hashtagModalOpen}
        onClose={() => setHashtagModalOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          Hashtags đi chung với: {activeProduct?.title || ""}
        </DialogTitle>
        <DialogContent dividers>
          <Alert severity="info" sx={{ mb: 2 }}>
            Khi chọn sản phẩm này ở tab <strong>Kịch bản &amp; Video</strong>, hệ thống sẽ tự lấy
            bộ hashtag này làm mặc định.
          </Alert>
          <FormControl fullWidth size="small">
            <InputLabel id="product-modal-hashtags-label" htmlFor="product-modal-hashtags-select">Danh sách Hashtags của sản phẩm</InputLabel>
            <Select
              id="product-modal-hashtags-select"
              labelId="product-modal-hashtags-label"
              name="product_danh_s_ch_hashtags_c_a_s_17"
              multiple
              label="Danh sách Hashtags của sản phẩm"
              value={selectedHashtagIds}
              onChange={(e) =>
                setSelectedHashtagIds(e.target.value.map((v) => Number(v)))
              }
              renderValue={(selected) => (
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                  {selected.map((id) => {
                    const h = hashtagById.get(Number(id));
                    return (
                      <Chip
                        key={id}
                        size="small"
                        label={h ? `#${h.tag}` : `#${id}`}
                      />
                    );
                  })}
                </Box>
              )}
            >
              {safeHashtags.map((h) => (
                <MenuItem key={h.id} value={Number(h.id)}>
                  #{h.tag} {h.category ? `(${h.category})` : ""}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHashtagModalOpen(false)}>Hủy</Button>
          <Button
            variant="contained"
            onClick={handleSaveProductHashtags}
            disabled={savingHashtags}
          >
            {savingHashtags ? "Đang lưu..." : "Lưu Hashtags"}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
