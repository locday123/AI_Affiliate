import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CloseIcon from "@mui/icons-material/Close";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import LocalFireDepartmentIcon from "@mui/icons-material/LocalFireDepartment";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";
import SearchIcon from "@mui/icons-material/Search";
import StarIcon from "@mui/icons-material/Star";
import StarOutlineIcon from "@mui/icons-material/StarOutline";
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

function ProductImagesEditor({ images, onChange, uploading, onUploadFiles }) {
  const [urlInput, setUrlInput] = useState("");
  const safeImages = Array.isArray(images) ? images : [];

  const handleAddUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (!safeImages.includes(trimmed)) onChange([...safeImages, trimmed]);
    setUrlInput("");
  };

  const handleRemove = (idx) => {
    onChange(safeImages.filter((_, i) => i !== idx));
  };

  const handleSetCover = (idx) => {
    if (idx === 0) return;
    const next = [...safeImages];
    const [item] = next.splice(idx, 1);
    next.unshift(item);
    onChange(next);
  };

  return (
    <Stack spacing={1.25}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
        <TextField
          size="small"
          placeholder="Dán URL ảnh sản phẩm..."
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAddUrl();
            }
          }}
          fullWidth
        />
        <Button variant="outlined" onClick={handleAddUrl} sx={{ whiteSpace: "nowrap" }}>
          Thêm URL
        </Button>
        <Button
          component="label"
          variant="outlined"
          color="secondary"
          startIcon={
            uploading ? <CircularProgress size={14} color="inherit" /> : <CloudUploadOutlinedIcon />
          }
          disabled={uploading}
          sx={{ whiteSpace: "nowrap" }}
        >
          {uploading ? "Đang tải..." : "Tải ảnh"}
          <input type="file" hidden multiple accept="image/*" onChange={onUploadFiles} />
        </Button>
      </Stack>

      {safeImages.length > 0 && (
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
          {safeImages.map((url, idx) => (
            <Paper
              key={`${url}-${idx}`}
              variant="outlined"
              sx={{
                p: 0.75,
                borderRadius: 1.5,
                borderColor: idx === 0 ? "warning.main" : "divider",
                display: "flex",
                alignItems: "center",
                gap: 0.75,
              }}
            >
              <Avatar src={url} variant="rounded" sx={{ width: 42, height: 42 }}>
                <ImageOutlinedIcon fontSize="small" />
              </Avatar>
              <Stack direction="row" spacing={0.25} alignItems="center">
                <Tooltip title={idx === 0 ? "Ảnh bìa" : "Đặt làm ảnh bìa"}>
                  <IconButton
                    size="small"
                    color={idx === 0 ? "warning" : "default"}
                    onClick={() => handleSetCover(idx)}
                  >
                    {idx === 0 ? <StarIcon fontSize="small" /> : <StarOutlineIcon fontSize="small" />}
                  </IconButton>
                </Tooltip>
                <Tooltip title="Xóa ảnh">
                  <IconButton size="small" color="error" onClick={() => handleRemove(idx)}>
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
            </Paper>
          ))}
        </Box>
      )}
    </Stack>
  );
}

export default function ProductsTab({
  items,
  products: productsProp,
  hashtags = [],
  onCreate,
  onUpdate,
  onDelete,
  onToggleAi,
  onFetchProductHashtags,
  onSyncProductHashtags,
}) {
  const products = useMemo(
    () => (Array.isArray(items) ? items : Array.isArray(productsProp) ? productsProp : []),
    [items, productsProp]
  );

  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState("all");
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const [selectedId, setSelectedId] = useState(null);

  // Inspector linked hashtags & images cache
  const [inspectorHashtags, setInspectorHashtags] = useState([]);
  const [inspectorImages, setInspectorImages] = useState([]);
  const [loadingInspector, setLoadingInspector] = useState(false);

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Hashtag bind modal
  const [tagModalOpen, setTagModalOpen] = useState(false);
  const [activeProduct, setActiveProduct] = useState(null);
  const [selectedHashtagIds, setSelectedHashtagIds] = useState([]);
  const [savingTags, setSavingTags] = useState(false);

  // Gallery lightbox modal
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryProduct, setGalleryProduct] = useState(null);
  const [galleryImages, setGalleryImages] = useState([]);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [galleryLoading, setGalleryLoading] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const okQ =
        !q ||
        String(p.title || "").toLowerCase().includes(q) ||
        String(p.shop_name || "").toLowerCase().includes(q) ||
        String(p.category || "").toLowerCase().includes(q);
      const hot = Number(p.hot_score ?? estimateHotScore(p));
      const okF =
        filterMode === "all" ||
        (filterMode === "ai" && Number(p.ai_enabled || 0) === 1) ||
        (filterMode === "hot" && hot >= 75) ||
        p.source === filterMode;
      return okQ && okF;
    });
  }, [products, search, filterMode]);

  const selectedProduct = useMemo(() => {
    if (filteredProducts.length === 0) return null;
    return filteredProducts.find((p) => Number(p.id) === Number(selectedId)) || filteredProducts[0];
  }, [filteredProducts, selectedId]);

  useEffect(() => {
    if (!selectedProduct) {
      setInspectorHashtags([]);
      setInspectorImages([]);
      return;
    }
    let cancelled = false;
    setLoadingInspector(true);
    Promise.allSettled([
      onFetchProductHashtags
        ? onFetchProductHashtags(selectedProduct.id)
        : d1Api.getProductHashtags(selectedProduct.id).then((r) => r.data || []),
      d1Api.getProductImages(selectedProduct.id).then((r) => r.data || []),
    ])
      .then(([tagRes, imgRes]) => {
        if (cancelled) return;
        setInspectorHashtags(
          tagRes.status === "fulfilled" && Array.isArray(tagRes.value) ? tagRes.value : []
        );
        const imgs =
          imgRes.status === "fulfilled" && Array.isArray(imgRes.value)
            ? imgRes.value.map((x) => (typeof x === "string" ? x : x.image_url)).filter(Boolean)
            : [];
        if (imgs.length === 0 && selectedProduct.thumbnail_url) {
          setInspectorImages([selectedProduct.thumbnail_url]);
        } else {
          setInspectorImages(imgs);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingInspector(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedProduct?.id, selectedProduct?.thumbnail_url]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!galleryOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") setGalleryOpen(false);
      if (e.key === "ArrowLeft" && galleryImages.length > 0) {
        setGalleryIndex((i) => (i - 1 + galleryImages.length) % galleryImages.length);
      }
      if (e.key === "ArrowRight" && galleryImages.length > 0) {
        setGalleryIndex((i) => (i + 1) % galleryImages.length);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [galleryOpen, galleryImages.length]);

  const stats = useMemo(() => {
    const aiOn = products.filter((p) => Number(p.ai_enabled || 0) === 1).length;
    const hotCount = products.filter(
      (p) => Number(p.hot_score ?? estimateHotScore(p)) >= 75
    ).length;
    const avgComm = products.length
      ? (
          products.reduce((s, p) => s + Number(p.commission_rate || 0), 0) / products.length
        ).toFixed(1)
      : "0";
    return { total: products.length, aiOn, hotCount, avgComm };
  }, [products]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setForm(INITIAL_FORM);
    setModalOpen(true);
  };

  const openEditModal = async (product) => {
    setEditingProduct(product);
    setForm({
      title: product.title || "",
      source: product.source || "tiktok",
      external_id: product.external_id || "",
      shop_name: product.shop_name || "",
      category: product.category || "",
      price: product.price ?? 0,
      stock: product.stock ?? 0,
      commission_rate: product.commission_rate ?? 0,
      sales_count: product.sales_count ?? 0,
      sales_7d: product.sales_7d ?? 0,
      sales_30d: product.sales_30d ?? 0,
      rating: product.rating ?? 0,
      review_count: product.review_count ?? 0,
      creator_video_count: product.creator_video_count ?? 0,
      status: product.status || "new",
      source_url: product.source_url || "",
      thumbnail_url: product.thumbnail_url || "",
      images: product.thumbnail_url ? [product.thumbnail_url] : [],
      description: product.description || "",
      hashtag_ids: [],
    });
    setModalOpen(true);
    try {
      const res = await d1Api.getProductImages(product.id);
      const urls = (res?.data || [])
        .map((x) => (typeof x === "string" ? x : x.image_url))
        .filter(Boolean);
      if (urls.length > 0) {
        setForm((prev) => ({ ...prev, images: urls }));
      }
    } catch (_) {}
  };

  const handleUploadFiles = async (event) => {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const uploaded = [];
      for (const file of files) {
        const res = await d1Api.uploadProductImage(file);
        if (res?.data?.url) uploaded.push(res.data.url);
      }
      if (uploaded.length > 0) {
        setForm((prev) => {
          const merged = [...(Array.isArray(prev.images) ? prev.images : [])];
          uploaded.forEach((u) => {
            if (!merged.includes(u)) merged.push(u);
          });
          return { ...prev, images: merged, thumbnail_url: merged[0] || prev.thumbnail_url };
        });
      }
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  const handleSaveModal = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const imagesToSave = Array.isArray(form.images) ? form.images.filter(Boolean) : [];
    const coverUrl = imagesToSave[0] || form.thumbnail_url.trim() || null;
    const productPayload = {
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
      hot_score: estimateHotScore(form),
      status: form.status,
      source_url: form.source_url.trim() || null,
      thumbnail_url: coverUrl,
      description: form.description.trim() || null,
    };

    setSaving(true);
    try {
      if (editingProduct) {
        if (onUpdate) {
          await onUpdate({ id: editingProduct.id, productPayload, images: imagesToSave });
        } else {
          await d1Api.update("products", editingProduct.id, productPayload);
          await d1Api.syncProductImages(editingProduct.id, imagesToSave);
        }
      } else {
        if (onCreate) {
          await onCreate({
            productPayload,
            hashtagIds: form.hashtag_ids,
            images: imagesToSave,
          });
        } else {
          const created = await d1Api.create("products", productPayload);
          const createdId = created?.data?.id;
          if (createdId && imagesToSave.length > 0) {
            await d1Api.syncProductImages(createdId, imagesToSave);
          }
        }
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (product) => {
    if (!product) return;
    if (onDelete) {
      await onDelete(product.id);
    } else {
      await d1Api.remove("products", product.id);
    }
  };

  const openTagBindModal = async (product) => {
    setActiveProduct(product);
    setTagModalOpen(true);
    try {
      const list = onFetchProductHashtags
        ? await onFetchProductHashtags(product.id)
        : (await d1Api.getProductHashtags(product.id))?.data || [];
      setSelectedHashtagIds(list.map((h) => Number(h.id || h.hashtag_id)));
    } catch (_) {
      setSelectedHashtagIds([]);
    }
  };

  const handleSaveTags = async () => {
    if (!activeProduct) return;
    setSavingTags(true);
    try {
      if (onSyncProductHashtags) {
        await onSyncProductHashtags(activeProduct.id, selectedHashtagIds);
      } else {
        await d1Api.syncProductHashtags(activeProduct.id, selectedHashtagIds);
      }
      if (Number(selectedProduct?.id) === Number(activeProduct.id)) {
        const nextTags = hashtags.filter((h) => selectedHashtagIds.includes(Number(h.id)));
        setInspectorHashtags(nextTags);
      }
      setTagModalOpen(false);
    } finally {
      setSavingTags(false);
    }
  };

  const openGallery = async (product) => {
    setGalleryProduct(product);
    setGalleryIndex(0);
    setGalleryImages(product.thumbnail_url ? [product.thumbnail_url] : []);
    setGalleryOpen(true);
    setGalleryLoading(true);
    try {
      const res = await d1Api.getProductImages(product.id);
      const urls = (res?.data || [])
        .map((x) => (typeof x === "string" ? x : x.image_url))
        .filter(Boolean);
      if (urls.length > 0) setGalleryImages(urls);
    } finally {
      setGalleryLoading(false);
    }
  };

  return (
    <Stack spacing={2.25}>
      {/* KPI Strip */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(4, 1fr)" },
          gap: 1.5,
        }}
      >
        {[
          { label: "Tổng sản phẩm", value: stats.total, color: "text.primary" },
          { label: "Đang bật AI", value: stats.aiOn, color: "success.main" },
          { label: "Hot Score ≥ 75", value: stats.hotCount, color: "warning.main" },
          { label: "Hoa hồng TB", value: `${stats.avgComm}%`, color: "primary.main" },
        ].map((kpi) => (
          <Paper key={kpi.label} variant="outlined" sx={{ p: 1.75, borderRadius: 2 }}>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ textTransform: "uppercase", letterSpacing: "0.04em", fontSize: 11 }}
            >
              {kpi.label}
            </Typography>
            <Typography variant="h5" fontWeight={700} sx={{ color: kpi.color, mt: 0.25 }}>
              {kpi.value}
            </Typography>
          </Paper>
        ))}
      </Box>

      {/* Search / Filter Toolbar */}
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={1.25}
        justifyContent="space-between"
        alignItems={{ xs: "stretch", md: "center" }}
      >
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25} alignItems={{ sm: "center" }}>
          <TextField
            size="small"
            placeholder="Tìm tên sản phẩm, shop, ngành..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ minWidth: { sm: 260 } }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" sx={{ color: "text.secondary" }} />
                </InputAdornment>
              ),
            }}
          />
          <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
            {[
              ["all", "Tất cả"],
              ["ai", "Bật AI"],
              ["hot", "Hot ≥ 75"],
              ["tiktok", "TikTok"],
              ["shopee", "Shopee"],
            ].map(([val, label]) => (
              <Chip
                key={val}
                label={label}
                size="small"
                color={filterMode === val ? "primary" : "default"}
                variant={filterMode === val ? "filled" : "outlined"}
                onClick={() => setFilterMode(val)}
              />
            ))}
          </Stack>
        </Stack>

        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={openCreateModal}
          sx={{ whiteSpace: "nowrap", alignSelf: { xs: "stretch", md: "auto" } }}
        >
          Thêm sản phẩm
        </Button>
      </Stack>

      {/* Split Studio (2 Columns) */}
      {filteredProducts.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 5, textAlign: "center", borderRadius: 2 }}>
          <Typography color="text.secondary">
            Không có sản phẩm nào phù hợp. Bấm <strong>Thêm sản phẩm</strong> để bắt đầu.
          </Typography>
        </Paper>
      ) : (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", lg: "380px 1fr" },
            gap: 2,
            alignItems: "start",
          }}
        >
          {/* Left List */}
          <Stack spacing={1} sx={{ maxHeight: { lg: "72vh" }, overflowY: { lg: "auto" }, pr: { lg: 0.5 } }}>
            {filteredProducts.map((p) => {
              const active = Number(selectedProduct?.id) === Number(p.id);
              const hot = Number(p.hot_score ?? estimateHotScore(p));
              const aiOn = Number(p.ai_enabled || 0) === 1;
              return (
                <Paper
                  key={p.id}
                  variant="outlined"
                  onClick={() => setSelectedId(p.id)}
                  sx={{
                    p: 1.25,
                    borderRadius: 2,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 1.25,
                    borderColor: active ? "primary.main" : "divider",
                    bgcolor: active ? "action.selected" : "background.paper",
                    transition: "border-color 0.15s, background-color 0.15s",
                    "&:hover": { borderColor: "primary.main" },
                  }}
                >
                  <Avatar
                    src={p.thumbnail_url || undefined}
                    variant="rounded"
                    sx={{ width: 46, height: 46, flexShrink: 0 }}
                  >
                    <ImageOutlinedIcon fontSize="small" />
                  </Avatar>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" fontWeight={600} noWrap>
                      {p.title}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
                      {formatVnd(p.price)} · HH {p.commission_rate ?? 0}% · 🔥 {hot}
                    </Typography>
                  </Box>
                  <Tooltip title={aiOn ? "Đang bật AI tự động" : "Đang tắt AI tự động"}>
                    <Switch
                      size="small"
                      checked={aiOn}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => onToggleAi && onToggleAi(p)}
                    />
                  </Tooltip>
                </Paper>
              );
            })}
          </Stack>

          {/* Right Inspector */}
          {selectedProduct && (
            <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, position: { lg: "sticky" }, top: 76 }}>
              <Stack spacing={2}>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems="flex-start">
                  <Box
                    onClick={() => openGallery(selectedProduct)}
                    sx={{
                      width: 96,
                      height: 96,
                      borderRadius: 2,
                      overflow: "hidden",
                      flexShrink: 0,
                      cursor: "pointer",
                      border: "1px solid",
                      borderColor: "divider",
                      position: "relative",
                    }}
                  >
                    <Avatar
                      src={inspectorImages[0] || selectedProduct.thumbnail_url || undefined}
                      variant="square"
                      sx={{ width: "100%", height: "100%" }}
                    >
                      <ImageOutlinedIcon />
                    </Avatar>
                    <Chip
                      size="small"
                      label={`${inspectorImages.length} ảnh`}
                      sx={{
                        position: "absolute",
                        bottom: 4,
                        right: 4,
                        height: 18,
                        fontSize: 10,
                        bgcolor: "rgba(0,0,0,0.65)",
                        color: "#fff",
                      }}
                    />
                  </Box>

                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap mb={0.75}>
                      <Chip
                        size="small"
                        icon={<LocalFireDepartmentIcon sx={{ fontSize: 14 }} />}
                        label={`Hot ${Number(selectedProduct.hot_score ?? estimateHotScore(selectedProduct))}`}
                        color="warning"
                        variant="outlined"
                      />
                      <Chip size="small" label={selectedProduct.source || "manual"} variant="outlined" />
                      <Chip
                        size="small"
                        label={selectedProduct.status || "new"}
                        color={selectedProduct.status === "ready" ? "success" : "default"}
                        variant="outlined"
                      />
                    </Stack>
                    <Typography variant="h6" fontWeight={700} sx={{ lineHeight: 1.3 }}>
                      {selectedProduct.title}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Shop: {selectedProduct.shop_name || "Chưa cập nhật"} · Ngành:{" "}
                      {selectedProduct.category || "Chung"} · ID #{selectedProduct.id}
                    </Typography>
                  </Box>
                </Stack>

                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(3, 1fr)" }, gap: 1.25 }}>
                  <Paper variant="outlined" sx={{ p: 1.25, borderRadius: 1.5, bgcolor: "background.default" }}>
                    <Typography variant="caption" color="text.secondary">
                      GIÁ BÁN
                    </Typography>
                    <Typography variant="subtitle1" fontWeight={700}>
                      {formatVnd(selectedProduct.price)}
                    </Typography>
                  </Paper>
                  <Paper variant="outlined" sx={{ p: 1.25, borderRadius: 1.5, bgcolor: "background.default" }}>
                    <Typography variant="caption" color="text.secondary">
                      HOA HỒNG
                    </Typography>
                    <Typography variant="subtitle1" fontWeight={700} color="success.main">
                      {selectedProduct.commission_rate ?? 0}%
                    </Typography>
                  </Paper>
                  <Paper variant="outlined" sx={{ p: 1.25, borderRadius: 1.5, bgcolor: "background.default" }}>
                    <Typography variant="caption" color="text.secondary">
                      KHO / BÁN 7D
                    </Typography>
                    <Typography variant="subtitle1" fontWeight={700}>
                      {selectedProduct.stock ?? 0} / {selectedProduct.sales_7d ?? 0}
                    </Typography>
                  </Paper>
                </Box>

                {selectedProduct.description && (
                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.4 }}>
                      Mô tả / Điểm nổi bật
                    </Typography>
                    <Typography variant="body2" color="text.primary" sx={{ whiteSpace: "pre-line" }}>
                      {selectedProduct.description}
                    </Typography>
                  </Box>
                )}

                <Box>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" mb={0.75}>
                    <Typography variant="caption" color="text.secondary">
                      Hashtags đi chung mặc định {loadingInspector ? "(đang tải...)" : `(${inspectorHashtags.length})`}
                    </Typography>
                    <Button
                      size="small"
                      startIcon={<LocalOfferOutlinedIcon sx={{ fontSize: 14 }} />}
                      onClick={() => openTagBindModal(selectedProduct)}
                    >
                      Chỉnh sửa Hashtag
                    </Button>
                  </Stack>
                  <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                    {inspectorHashtags.length === 0 ? (
                      <Typography variant="caption" color="text.secondary">
                        Chưa gắn hashtag nào.
                      </Typography>
                    ) : (
                      inspectorHashtags.map((h) => (
                        <Chip key={h.id || h.tag} size="small" label={h.tag} color="primary" variant="outlined" />
                      ))
                    )}
                  </Stack>
                </Box>

                <Divider />

                <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
                  <Button
                    color="error"
                    startIcon={<DeleteOutlineIcon fontSize="small" />}
                    onClick={() => handleDeleteProduct(selectedProduct)}
                  >
                    Xóa
                  </Button>
                  <Stack direction="row" spacing={1}>
                    <Button
                      variant="outlined"
                      startIcon={<ImageOutlinedIcon fontSize="small" />}
                      onClick={() => openGallery(selectedProduct)}
                    >
                      Xem bộ ảnh ({inspectorImages.length})
                    </Button>
                    <Button
                      variant="contained"
                      startIcon={<EditOutlinedIcon fontSize="small" />}
                      onClick={() => openEditModal(selectedProduct)}
                    >
                      Chỉnh sửa đầy đủ
                    </Button>
                  </Stack>
                </Stack>
              </Stack>
            </Paper>
          )}
        </Box>
      )}

      {/* CREATE / EDIT PRODUCT DIALOG */}
      <Dialog open={modalOpen} onClose={() => setModalOpen(false)} maxWidth="md" fullWidth fullScreen={isMobile}>
        <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Typography variant="subtitle1" fontWeight={700}>
            {editingProduct ? `Chỉnh sửa sản phẩm #${editingProduct.id}` : "Thêm sản phẩm mới"}
          </Typography>
          <Stack direction="row" spacing={1} alignItems="center">
            <Chip
              size="small"
              color="warning"
              label={`🔥 Hot Score: ${estimateHotScore(form)}`}
            />
            <IconButton size="small" onClick={() => setModalOpen(false)}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
        </DialogTitle>
        <Box component="form" onSubmit={handleSaveModal}>
          <DialogContent dividers>
            <Stack spacing={2}>
              <TextField
                size="small"
                label="Tên sản phẩm"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                required
                fullWidth
              />
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
                  gap: 1.5,
                }}
              >
                <TextField
                  size="small"
                  select
                  label="Nguồn"
                  value={form.source}
                  onChange={(e) => setForm({ ...form, source: e.target.value })}
                >
                  {SOURCES.map((s) => (
                    <MenuItem key={s} value={s}>
                      {s}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  size="small"
                  select
                  label="Trạng thái"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  {STATUSES.map((s) => (
                    <MenuItem key={s} value={s}>
                      {s}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  size="small"
                  label="Mã sản phẩm (external_id)"
                  value={form.external_id}
                  onChange={(e) => setForm({ ...form, external_id: e.target.value })}
                />
                <TextField
                  size="small"
                  label="Shop"
                  value={form.shop_name}
                  onChange={(e) => setForm({ ...form, shop_name: e.target.value })}
                />
                <TextField
                  size="small"
                  label="Ngành hàng"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                />
                <TextField
                  size="small"
                  type="number"
                  label="Giá bán (VNĐ)"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                />
                <TextField
                  size="small"
                  type="number"
                  inputProps={{ step: "0.1" }}
                  label="Hoa hồng (%)"
                  value={form.commission_rate}
                  onChange={(e) => setForm({ ...form, commission_rate: e.target.value })}
                />
                <TextField
                  size="small"
                  type="number"
                  label="Tồn kho"
                  value={form.stock}
                  onChange={(e) => setForm({ ...form, stock: e.target.value })}
                />
                <TextField
                  size="small"
                  type="number"
                  inputProps={{ step: "0.1", min: 0, max: 5 }}
                  label="Đánh giá (0–5)"
                  value={form.rating}
                  onChange={(e) => setForm({ ...form, rating: e.target.value })}
                />
                <TextField
                  size="small"
                  type="number"
                  label="Bán 7 ngày"
                  value={form.sales_7d}
                  onChange={(e) => setForm({ ...form, sales_7d: e.target.value })}
                />
                <TextField
                  size="small"
                  type="number"
                  label="Bán 30 ngày"
                  value={form.sales_30d}
                  onChange={(e) => setForm({ ...form, sales_30d: e.target.value })}
                />
                <TextField
                  size="small"
                  type="number"
                  label="Tổng lượt bán"
                  value={form.sales_count}
                  onChange={(e) => setForm({ ...form, sales_count: e.target.value })}
                />
                <TextField
                  size="small"
                  type="number"
                  label="Lượt đánh giá"
                  value={form.review_count}
                  onChange={(e) => setForm({ ...form, review_count: e.target.value })}
                />
                <TextField
                  size="small"
                  type="number"
                  label="Số video KOC"
                  value={form.creator_video_count}
                  onChange={(e) => setForm({ ...form, creator_video_count: e.target.value })}
                />
              </Box>
              <TextField
                size="small"
                label="Link gốc sản phẩm (source_url)"
                value={form.source_url}
                onChange={(e) => setForm({ ...form, source_url: e.target.value })}
                fullWidth
              />
              <TextField
                size="small"
                multiline
                minRows={2}
                label="Mô tả / Điểm nổi bật"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                fullWidth
              />
              {!editingProduct && hashtags.length > 0 && (
                <FormControl size="small" fullWidth>
                  <InputLabel id="create-prod-hashtags">Hashtags mặc định</InputLabel>
                  <Select
                    labelId="create-prod-hashtags"
                    label="Hashtags mặc định"
                    multiple
                    value={form.hashtag_ids}
                    onChange={(e) => setForm({ ...form, hashtag_ids: e.target.value })}
                    renderValue={(sel) =>
                      sel
                        .map((id) => hashtags.find((h) => Number(h.id) === Number(id))?.tag || `#${id}`)
                        .join(", ")
                    }
                  >
                    {hashtags.map((h) => (
                      <MenuItem key={h.id} value={Number(h.id)}>
                        <Checkbox checked={form.hashtag_ids.includes(Number(h.id))} size="small" />
                        <ListItemText primary={h.tag} secondary={h.category} />
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              )}
              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.75 }}>
                  Bộ ảnh sản phẩm (★ đặt làm ảnh bìa)
                </Typography>
                <ProductImagesEditor
                  images={form.images}
                  onChange={(imgs) => setForm((prev) => ({ ...prev, images: imgs }))}
                  uploading={uploading}
                  onUploadFiles={handleUploadFiles}
                />
              </Box>
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button color="inherit" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" variant="contained" disabled={saving}>
              {saving ? "Đang lưu..." : editingProduct ? "Cập nhật" : "Lưu sản phẩm"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* HASHTAG BIND DIALOG */}
      <Dialog open={tagModalOpen} onClose={() => setTagModalOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Hashtags đi chung với: {activeProduct?.title || ""}</DialogTitle>
        <DialogContent dividers>
          <Alert severity="info" sx={{ mb: 2 }}>
            Khi chọn sản phẩm này ở tab <strong>Kịch bản &amp; Video</strong>, hệ thống sẽ tự lấy
            bộ hashtag này làm mặc định.
          </Alert>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
            {hashtags.map((h) => {
              const id = Number(h.id);
              const selected = selectedHashtagIds.includes(id);
              return (
                <Chip
                  key={id}
                  label={selected ? `✓ ${h.tag}` : h.tag}
                  color={selected ? "primary" : "default"}
                  variant={selected ? "filled" : "outlined"}
                  onClick={() =>
                    setSelectedHashtagIds((prev) =>
                      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                    )
                  }
                />
              );
            })}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setTagModalOpen(false)}>
            Hủy
          </Button>
          <Button variant="contained" disabled={savingTags} onClick={handleSaveTags}>
            {savingTags ? "Đang lưu..." : "Lưu bộ Hashtag"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* GALLERY LIGHTBOX DIALOG */}
      <Dialog open={galleryOpen} onClose={() => setGalleryOpen(false)} maxWidth="sm" fullWidth fullScreen={isMobile}>
        <DialogTitle
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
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
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {galleryImages.length === 0 ? (
            <Typography color="text.secondary" align="center" sx={{ py: 5 }}>
              Sản phẩm chưa có ảnh nào.
            </Typography>
          ) : (
            <Stack spacing={1.5} alignItems="center">
              <Box
                component="img"
                src={galleryImages[galleryIndex]}
                alt=""
                sx={{
                  width: "100%",
                  maxHeight: 420,
                  objectFit: "contain",
                  borderRadius: 2,
                  bgcolor: "background.default",
                }}
              />
              {galleryImages.length > 1 && (
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <IconButton
                    onClick={() =>
                      setGalleryIndex((i) => (i - 1 + galleryImages.length) % galleryImages.length)
                    }
                  >
                    <ChevronLeftIcon />
                  </IconButton>
                  <Typography variant="caption" color="text.secondary">
                    {galleryIndex + 1} / {galleryImages.length}
                  </Typography>
                  <IconButton
                    onClick={() => setGalleryIndex((i) => (i + 1) % galleryImages.length)}
                  >
                    <ChevronRightIcon />
                  </IconButton>
                </Stack>
              )}
            </Stack>
          )}
        </DialogContent>
      </Dialog>
    </Stack>
  );
}
