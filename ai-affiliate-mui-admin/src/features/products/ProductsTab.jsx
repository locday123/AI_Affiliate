import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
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
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import CloseIcon from "@mui/icons-material/Close";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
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
  images: [],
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


function ProductImagesEditor({
  images,
  onChange,
  uploading,
  onUploadFiles,
  label = "Ảnh sản phẩm (nhiều ảnh)",
}) {
  const [urlInput, setUrlInput] = useState("");
  const safeImages = Array.isArray(images) ? images : [];

  const handleAddUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (!safeImages.includes(trimmed)) {
      onChange([...safeImages, trimmed]);
    }
    setUrlInput("");
  };

  const handleRemove = (idx) => {
    onChange(safeImages.filter((_, i) => i !== idx));
  };

  const handleSetCover = (idx) => {
    if (idx === 0) return;
    const picked = safeImages[idx];
    const rest = safeImages.filter((_, i) => i !== idx);
    onChange([picked, ...rest]);
  };

  return (
    <Box sx={{ mt: 1.5 }}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.25}
        alignItems={{ xs: "stretch", sm: "center" }}
      >
        <TextField
          size="small"
          fullWidth
          label={label}
          placeholder="Dán link ảnh rồi bấm Thêm, hoặc tải nhiều ảnh lên Cloudinary"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAddUrl();
            }
          }}
        />
        <Button
          variant="outlined"
          onClick={handleAddUrl}
          disabled={!urlInput.trim()}
          sx={{ whiteSpace: "nowrap", flexShrink: 0 }}
        >
          Thêm link
        </Button>
        <Button
          component="label"
          variant="outlined"
          startIcon={<CloudUploadOutlinedIcon />}
          disabled={uploading}
          sx={{ whiteSpace: "nowrap", flexShrink: 0 }}
        >
          {uploading ? "Đang tải..." : "Tải nhiều ảnh"}
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/gif"
            hidden
            onChange={onUploadFiles}
          />
        </Button>
      </Stack>

      {safeImages.length > 0 && (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1.25 }}>
          {safeImages.map((url, idx) => (
            <Box
              key={`${url}-${idx}`}
              sx={{
                position: "relative",
                width: 72,
                height: 72,
                borderRadius: 1.5,
                overflow: "hidden",
                border: idx === 0 ? "2px solid #6366f1" : "1px solid",
                borderColor: idx === 0 ? "primary.main" : "divider",
                bgcolor: "action.hover",
              }}
            >
              <Avatar
                src={url}
                variant="square"
                sx={{ width: "100%", height: "100%" }}
              >
                <ImageOutlinedIcon fontSize="small" />
              </Avatar>
              <IconButton
                size="small"
                onClick={() => handleRemove(idx)}
                sx={{
                  position: "absolute",
                  top: 2,
                  right: 2,
                  width: 20,
                  height: 20,
                  bgcolor: "rgba(0,0,0,0.65)",
                  color: "#fff",
                  "&:hover": { bgcolor: "rgba(239,68,68,0.9)" },
                }}
              >
                <CloseIcon sx={{ fontSize: 13 }} />
              </IconButton>
              {idx === 0 ? (
                <Chip
                  label="Bìa"
                  size="small"
                  color="primary"
                  sx={{
                    position: "absolute",
                    bottom: 2,
                    left: 2,
                    height: 18,
                    fontSize: "0.62rem",
                    "& .MuiChip-label": { px: 0.6 },
                  }}
                />
              ) : (
                <Tooltip title="Đặt làm ảnh bìa">
                  <Chip
                    label="Bìa"
                    size="small"
                    onClick={() => handleSetCover(idx)}
                    sx={{
                      position: "absolute",
                      bottom: 2,
                      left: 2,
                      height: 18,
                      fontSize: "0.62rem",
                      bgcolor: "rgba(0,0,0,0.6)",
                      color: "#fff",
                      cursor: "pointer",
                      "& .MuiChip-label": { px: 0.6 },
                    }}
                  />
                </Tooltip>
              )}
            </Box>
          ))}
        </Stack>
      )}
    </Box>
  );
}

export default function ProductsTab({
  products,
  items,
  hashtags,
  productHashtagsMap,
  onReload,
  onNotify,
  onCreate,
  onUpdate,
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
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [editForm, setEditForm] = useState(INITIAL_FORM);
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploadingEditImage, setUploadingEditImage] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryProduct, setGalleryProduct] = useState(null);
  const [galleryImages, setGalleryImages] = useState([]);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [touchStartX, setTouchStartX] = useState(null);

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
        thumbnail_url: (form.images?.[0] || form.thumbnail_url || "").trim() || null,
        description: form.description.trim() || null,
      };

      const imagesToSave = Array.isArray(form.images) ? form.images : [];
      if (typeof onCreate === "function") {
        await onCreate({
          productPayload: payload,
          hashtagIds: form.hashtag_ids,
          images: imagesToSave,
        });
      } else {
        const created = await d1Api.create("products", payload);
        const createdId = created?.data?.id;
        if (createdId && form.hashtag_ids.length > 0) {
          await d1Api.syncProductHashtags(createdId, form.hashtag_ids);
        }
        if (createdId && imagesToSave.length > 0) {
          await d1Api.syncProductImages(createdId, imagesToSave);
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

  const uploadFilesToCloudinary = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return [];
    const uploadedUrls = [];
    for (const file of files) {
      const res = await d1Api.uploadProductImage(file);
      if (res?.data?.url) {
        uploadedUrls.push(res.data.url);
      }
    }
    return uploadedUrls;
  };

  const handleUploadImage = async (event) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    setUploadingImage(true);
    try {
      const urls = await uploadFilesToCloudinary(files);
      if (urls.length > 0) {
        setForm((prev) => {
          const nextImages = [...(prev.images || []), ...urls];
          return {
            ...prev,
            images: nextImages,
            thumbnail_url: nextImages[0] || "",
          };
        });
        notifyUser(`Đã tải ${urls.length} ảnh lên Cloudinary`, "success");
      }
    } catch (err) {
      notifyUser(err.message || "Lỗi tải ảnh lên Cloudinary", "error");
    } finally {
      event.target.value = "";
      setUploadingImage(false);
    }
  };

  const handleUploadEditImages = async (event) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    setUploadingEditImage(true);
    try {
      const urls = await uploadFilesToCloudinary(files);
      if (urls.length > 0) {
        setEditForm((prev) => {
          const nextImages = [...(prev.images || []), ...urls];
          return {
            ...prev,
            images: nextImages,
            thumbnail_url: nextImages[0] || "",
          };
        });
        notifyUser(`Đã tải ${urls.length} ảnh lên Cloudinary`, "success");
      }
    } catch (err) {
      notifyUser(err.message || "Lỗi tải ảnh lên Cloudinary", "error");
    } finally {
      event.target.value = "";
      setUploadingEditImage(false);
    }
  };

  const openGalleryModal = async (product) => {
    setGalleryProduct(product);
    const fallback = product?.thumbnail_url ? [product.thumbnail_url] : [];
    setGalleryImages(fallback);
    setGalleryIndex(0);
    setGalleryOpen(true);
    setGalleryLoading(true);

    try {
      const res = await d1Api.getProductImages(product.id);
      const list = Array.isArray(res?.data) ? res.data : [];
      const urls = list.map((item) => item.image_url).filter(Boolean);
      if (urls.length > 0) {
        setGalleryImages(urls);
        setGalleryIndex(0);
      }
    } catch {
      // Giữ ảnh bìa hiện tại nếu không tải được danh sách
    } finally {
      setGalleryLoading(false);
    }
  };

  const handleGalleryPrev = () => {
    if (galleryImages.length <= 1) return;
    setGalleryIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length);
  };

  const handleGalleryNext = () => {
    if (galleryImages.length <= 1) return;
    setGalleryIndex((prev) => (prev + 1) % galleryImages.length);
  };

  useEffect(() => {
    if (!galleryOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "ArrowLeft") handleGalleryPrev();
      else if (e.key === "ArrowRight") handleGalleryNext();
      else if (e.key === "Escape") setGalleryOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [galleryOpen, galleryImages.length]);

  const openEditModal = async (product) => {
    setEditingProduct(product);
    const initialImages = product.thumbnail_url ? [product.thumbnail_url] : [];
    setEditForm({
      title: product.title || "",
      source: product.source || "tiktok",
      external_id: product.external_id || "",
      shop_name: product.shop_name || "",
      category: product.category || "",
      price: Number(product.price || 0),
      stock: Number(product.stock || 0),
      commission_rate: Number(product.commission_rate || 0),
      sales_count: Number(product.sales_count || 0),
      sales_7d: Number(product.sales_7d || 0),
      sales_30d: Number(product.sales_30d || 0),
      rating: Number(product.rating || 0),
      review_count: Number(product.review_count || 0),
      creator_video_count: Number(product.creator_video_count || 0),
      status: product.status || "new",
      source_url: product.source_url || "",
      thumbnail_url: product.thumbnail_url || "",
      images: initialImages,
      description: product.description || "",
      hashtag_ids: [],
    });
    setEditModalOpen(true);

    try {
      const res = await d1Api.getProductImages(product.id);
      const list = Array.isArray(res?.data) ? res.data : [];
      if (list.length > 0) {
        const urls = list.map((item) => item.image_url).filter(Boolean);
        setEditForm((prev) => ({
          ...prev,
          images: urls,
          thumbnail_url: urls[0] || "",
        }));
      }
    } catch {
      // Giữ ảnh bìa hiện tại nếu chưa migrate bảng product_images
    }
  };

  const handleSaveEdit = async () => {
    if (!editingProduct) return;
    if (!editForm.title.trim()) {
      notifyUser("Tên sản phẩm không được để trống", "warning");
      return;
    }

    setSavingEdit(true);
    try {
      const imagesToSave = Array.isArray(editForm.images) ? editForm.images : [];
      const payload = {
        title: editForm.title.trim(),
        source: editForm.source,
        external_id: editForm.external_id.trim() || null,
        shop_name: editForm.shop_name.trim() || null,
        category: editForm.category.trim() || null,
        price: Number(editForm.price || 0),
        stock: Number(editForm.stock || 0),
        commission_rate: Number(editForm.commission_rate || 0),
        sales_count: Number(editForm.sales_count || 0),
        sales_7d: Number(editForm.sales_7d || 0),
        sales_30d: Number(editForm.sales_30d || 0),
        rating: Number(editForm.rating || 0),
        review_count: Number(editForm.review_count || 0),
        creator_video_count: Number(editForm.creator_video_count || 0),
        status: editForm.status,
        source_url: editForm.source_url.trim() || null,
        thumbnail_url: imagesToSave[0] || null,
        description: editForm.description.trim() || null,
      };

      if (typeof onUpdate === "function") {
        await onUpdate({
          id: editingProduct.id,
          productPayload: payload,
          images: imagesToSave,
        });
      } else {
        await d1Api.update("products", editingProduct.id, payload);
        await d1Api.syncProductImages(editingProduct.id, imagesToSave);
        notifyUser(`Đã cập nhật sản phẩm #${editingProduct.id}`, "success");
        await reloadData();
      }
      setEditModalOpen(false);
    } catch (err) {
      notifyUser(err.message || "Lỗi cập nhật sản phẩm", "error");
    } finally {
      setSavingEdit(false);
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
              <ProductImagesEditor
                images={form.images}
                onChange={(nextImages) =>
                  setForm((prev) => ({
                    ...prev,
                    images: nextImages,
                    thumbnail_url: nextImages[0] || "",
                  }))
                }
                uploading={uploadingImage}
                onUploadFiles={handleUploadImage}
              />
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
                          <Tooltip title={p.thumbnail_url ? "Bấm để xem bộ ảnh sản phẩm" : "Chưa có ảnh (bấm để mở)"}>
                            <Avatar
                              src={p.thumbnail_url || undefined}
                              alt={p.title}
                              variant="rounded"
                              onClick={() => openGalleryModal(p)}
                              sx={{
                                width: 44,
                                height: 44,
                                bgcolor: "action.hover",
                                flexShrink: 0,
                                cursor: "pointer",
                                transition: "transform 0.15s ease, box-shadow 0.15s ease",
                                "&:hover": {
                                  transform: "scale(1.06)",
                                  boxShadow: 2,
                                },
                              }}
                            >
                              <ImageOutlinedIcon fontSize="small" />
                            </Avatar>
                          </Tooltip>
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
                      <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                        <Tooltip title="Chỉnh sửa sản phẩm & nhiều ảnh">
                          <IconButton
                            size="small"
                            color="info"
                            onClick={() => openEditModal(p)}
                          >
                            <EditOutlinedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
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

      <Dialog
        open={editModalOpen}
        onClose={() => !savingEdit && setEditModalOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          Chỉnh sửa sản phẩm #{editingProduct?.id || ""}
        </DialogTitle>
        <DialogContent dividers>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", md: "1fr 1fr 1fr" },
              gap: 1.5,
            }}
          >
            <TextField
              size="small"
              label="Tên sản phẩm"
              value={editForm.title}
              onChange={(e) => setEditForm((prev) => ({ ...prev, title: e.target.value }))}
              sx={{ gridColumn: { xs: "span 1", sm: "span 2" } }}
            />
            <FormControl size="small" fullWidth>
              <InputLabel>Nguồn</InputLabel>
              <Select
                label="Nguồn"
                value={editForm.source}
                onChange={(e) => setEditForm((prev) => ({ ...prev, source: e.target.value }))}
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
              label="Ngành hàng"
              value={editForm.category}
              onChange={(e) => setEditForm((prev) => ({ ...prev, category: e.target.value }))}
            />
            <TextField
              size="small"
              label="Giá bán (VND)"
              type="number"
              value={editForm.price}
              onChange={(e) => setEditForm((prev) => ({ ...prev, price: e.target.value }))}
            />
            <TextField
              size="small"
              label="Hoa hồng (%)"
              type="number"
              value={editForm.commission_rate}
              onChange={(e) =>
                setEditForm((prev) => ({ ...prev, commission_rate: e.target.value }))
              }
            />
            <TextField
              size="small"
              label="Tồn kho"
              type="number"
              value={editForm.stock}
              onChange={(e) => setEditForm((prev) => ({ ...prev, stock: e.target.value }))}
            />
            <TextField
              size="small"
              label="Lượt bán 7d"
              type="number"
              value={editForm.sales_7d}
              onChange={(e) => setEditForm((prev) => ({ ...prev, sales_7d: e.target.value }))}
            />
            <TextField
              size="small"
              label="Tổng lượt bán"
              type="number"
              value={editForm.sales_count}
              onChange={(e) => setEditForm((prev) => ({ ...prev, sales_count: e.target.value }))}
            />
            <TextField
              size="small"
              label="Đánh giá (sao)"
              type="number"
              inputProps={{ step: 0.1, min: 0, max: 5 }}
              value={editForm.rating}
              onChange={(e) => setEditForm((prev) => ({ ...prev, rating: e.target.value }))}
            />
            <TextField
              size="small"
              label="Số review"
              type="number"
              value={editForm.review_count}
              onChange={(e) => setEditForm((prev) => ({ ...prev, review_count: e.target.value }))}
            />
            <FormControl size="small" fullWidth>
              <InputLabel>Trạng thái</InputLabel>
              <Select
                label="Trạng thái"
                value={editForm.status}
                onChange={(e) => setEditForm((prev) => ({ ...prev, status: e.target.value }))}
              >
                {STATUSES.map((s) => (
                  <MenuItem key={s} value={s}>
                    {s}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              size="small"
              label="Tên shop"
              value={editForm.shop_name}
              onChange={(e) => setEditForm((prev) => ({ ...prev, shop_name: e.target.value }))}
            />
            <TextField
              size="small"
              label="Link sản phẩm"
              value={editForm.source_url}
              onChange={(e) => setEditForm((prev) => ({ ...prev, source_url: e.target.value }))}
              sx={{ gridColumn: { xs: "span 1", sm: "span 2" } }}
            />
            <TextField
              size="small"
              label="Điểm nổi bật / Nỗi đau khách hàng"
              multiline
              minRows={2}
              value={editForm.description}
              onChange={(e) => setEditForm((prev) => ({ ...prev, description: e.target.value }))}
              sx={{ gridColumn: { xs: "span 1", sm: "span 2", md: "span 3" } }}
            />
          </Box>

          <ProductImagesEditor
            label="Bộ ảnh sản phẩm (ảnh đầu tiên là ảnh bìa)"
            images={editForm.images}
            onChange={(nextImages) =>
              setEditForm((prev) => ({
                ...prev,
                images: nextImages,
                thumbnail_url: nextImages[0] || "",
              }))
            }
            uploading={uploadingEditImage}
            onUploadFiles={handleUploadEditImages}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditModalOpen(false)} disabled={savingEdit}>
            Hủy
          </Button>
          <Button variant="contained" onClick={handleSaveEdit} disabled={savingEdit}>
            {savingEdit ? "Đang lưu..." : "Lưu thay đổi"}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={galleryOpen}
        onClose={() => setGalleryOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
            pr: 1.5,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" fontWeight={700} noWrap>
              {galleryProduct?.title || "Bộ ảnh sản phẩm"}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {galleryImages.length > 0
                ? `Ảnh ${galleryIndex + 1} / ${galleryImages.length}`
                : "Chưa có ảnh"}
              {galleryLoading ? " • Đang tải..." : ""}
            </Typography>
          </Box>
          <IconButton size="small" onClick={() => setGalleryOpen(false)}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {galleryImages.length === 0 ? (
            <Box
              sx={{
                py: 8,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 1,
                color: "text.secondary",
              }}
            >
              {galleryLoading ? (
                <CircularProgress size={28} />
              ) : (
                <>
                  <ImageOutlinedIcon sx={{ fontSize: 48, opacity: 0.5 }} />
                  <Typography variant="body2">
                    Sản phẩm này chưa có ảnh. Bấm nút sửa để tải ảnh lên.
                  </Typography>
                </>
              )}
            </Box>
          ) : (
            <Box>
              <Box
                onTouchStart={(e) => setTouchStartX(e.touches[0]?.clientX ?? null)}
                onTouchEnd={(e) => {
                  if (touchStartX === null) return;
                  const endX = e.changedTouches[0]?.clientX ?? touchStartX;
                  const delta = endX - touchStartX;
                  if (delta > 50) handleGalleryPrev();
                  else if (delta < -50) handleGalleryNext();
                  setTouchStartX(null);
                }}
                sx={{
                  position: "relative",
                  width: "100%",
                  height: { xs: 300, sm: 420 },
                  bgcolor: isDark ? "rgba(15,23,42,0.85)" : "#f1f5f9",
                  borderRadius: 2,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                  userSelect: "none",
                }}
              >
                <Box
                  component="img"
                  src={galleryImages[galleryIndex]}
                  alt={`${galleryProduct?.title || "product"}-${galleryIndex + 1}`}
                  sx={{
                    maxWidth: "100%",
                    maxHeight: "100%",
                    objectFit: "contain",
                    display: "block",
                  }}
                />
                {galleryImages.length > 1 && (
                  <>
                    <IconButton
                      onClick={handleGalleryPrev}
                      sx={{
                        position: "absolute",
                        left: 10,
                        bgcolor: "rgba(0,0,0,0.55)",
                        color: "#fff",
                        "&:hover": { bgcolor: "rgba(0,0,0,0.8)" },
                      }}
                    >
                      <ChevronLeftIcon />
                    </IconButton>
                    <IconButton
                      onClick={handleGalleryNext}
                      sx={{
                        position: "absolute",
                        right: 10,
                        bgcolor: "rgba(0,0,0,0.55)",
                        color: "#fff",
                        "&:hover": { bgcolor: "rgba(0,0,0,0.8)" },
                      }}
                    >
                      <ChevronRightIcon />
                    </IconButton>
                  </>
                )}
              </Box>

              {galleryImages.length > 1 && (
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{
                    mt: 2,
                    pb: 0.5,
                    overflowX: "auto",
                  }}
                >
                  {galleryImages.map((url, idx) => (
                    <Box
                      key={`${url}-${idx}`}
                      onClick={() => setGalleryIndex(idx)}
                      sx={{
                        width: 68,
                        height: 68,
                        borderRadius: 1.5,
                        overflow: "hidden",
                        flexShrink: 0,
                        cursor: "pointer",
                        border: idx === galleryIndex ? "2px solid" : "1px solid",
                        borderColor: idx === galleryIndex ? "primary.main" : "divider",
                        opacity: idx === galleryIndex ? 1 : 0.65,
                        transition: "opacity 0.15s ease, border-color 0.15s ease",
                        "&:hover": { opacity: 1 },
                      }}
                    >
                      <Avatar
                        src={url}
                        variant="square"
                        sx={{ width: "100%", height: "100%" }}
                      >
                        <ImageOutlinedIcon fontSize="small" />
                      </Avatar>
                    </Box>
                  ))}
                </Stack>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          {galleryProduct && (
            <Button
              startIcon={<EditOutlinedIcon />}
              onClick={() => {
                const target = galleryProduct;
                setGalleryOpen(false);
                openEditModal(target);
              }}
            >
              Chỉnh sửa ảnh
            </Button>
          )}
          <Button variant="contained" onClick={() => setGalleryOpen(false)}>
            Đóng
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
