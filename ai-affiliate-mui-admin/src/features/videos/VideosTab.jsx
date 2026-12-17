import React, { useEffect, useMemo, useState } from "react";
import {
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  FormControl,
  FormControlLabel,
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
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import CloseIcon from "@mui/icons-material/Close";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import RecordVoiceOverIcon from "@mui/icons-material/RecordVoiceOver";
import SaveIcon from "@mui/icons-material/Save";
import ScheduleIcon from "@mui/icons-material/Schedule";
import SearchIcon from "@mui/icons-material/Search";
import TuneIcon from "@mui/icons-material/Tune";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import UploadFileOutlinedIcon from "@mui/icons-material/UploadFileOutlined";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import StarOutlineIcon from "@mui/icons-material/StarOutline";
import StarIcon from "@mui/icons-material/Star";
import { aiApi } from "../../services/aiApi.js";
import { d1Api } from "../../services/d1Api.js";

const INITIAL_FORM = {
  product_id: "",
  title_caption: "",
  hashtags_used: "",
  status: "scheduled",
  scheduled_at: "",
  hook_text: "",
  script_body: "",
  cta_text: "",
  script_notes: "",
  thumbnail_url: "",
};

const INITIAL_CONFIG_FORM = {
  enabled: true,
  daily_video_limit: 6,
  slots_text: "08:30,11:30,14:30,17:30,20:00,21:30",
  min_gap_minutes: 90,
  prompt_id: "",
};

const STATUS_META = {
  scheduled: { label: "Đã lên lịch", color: "warning" },
  draft: { label: "Nháp", color: "default" },
  generating: { label: "Đang xử lý", color: "info" },
  pending_approval: { label: "Chờ duyệt", color: "secondary" },
  published: { label: "Đã đăng", color: "success" },
  failed: { label: "Lỗi", color: "error" },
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

function toDatetimeLocalValue(raw) {
  if (!raw) return "";
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) {
    return s.slice(0, 16);
  }
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function formatCharCount(n) {
  return `${Number(n || 0).toLocaleString("vi-VN")} ký tự`;
}

export default function VideosTab({
  items = [],
  products = [],
  prompts = [],
  auto24hConfig,
  onSaveAuto24hConfig,
  onFetchProductHashtags,
  onCreate,
  onUpdate,
  onDelete,
  onRunDueNow,
  onNotify,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [configOpen, setConfigOpen] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);

  const [detailRow, setDetailRow] = useState(null);

  const [runningDue, setRunningDue] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [cfgForm, setCfgForm] = useState(INITIAL_CONFIG_FORM);

  const [generatingScript, setGeneratingScript] = useState(false);
  const [selectedPromptIds, setSelectedPromptIds] = useState([]);
  const [generatingFormVoice, setGeneratingFormVoice] = useState(false);
  const [formAudioUrl, setFormAudioUrl] = useState("");

  const [productImages, setProductImages] = useState([]);
  const [loadingProductImages, setLoadingProductImages] = useState(false);
  const [selectedRefImageUrl, setSelectedRefImageUrl] = useState("");
  const [imagePromptId, setImagePromptId] = useState("");
  const [imageCustomPrompt, setImageCustomPrompt] = useState("");
  const [imageAspectRatio, setImageAspectRatio] = useState("9:16");
  const [generatingImage, setGeneratingImage] = useState(false);
  const [videoImages, setVideoImages] = useState([]);
  const [loadingVideoImages, setLoadingVideoImages] = useState(false);
  const [selectedVideoImgIdx, setSelectedVideoImgIdx] = useState(0);
  const [newImageUrlInput, setNewImageUrlInput] = useState("");
  const [uploadingVideoImage, setUploadingVideoImage] = useState(false);
  const [detailImages, setDetailImages] = useState([]);

  const [rowAudioMap, setRowAudioMap] = useState({});
  const [rowVoiceLoadingId, setRowVoiceLoadingId] = useState(null);

  const notify = (msg, severity = "success") => {
    if (typeof onNotify === "function") onNotify(msg, severity);
  };

  useEffect(() => {
    if (!auto24hConfig) return;
    setCfgForm({
      enabled: Boolean(auto24hConfig.enabled ?? true),
      daily_video_limit: Number(
        auto24hConfig.daily_video_limit ?? auto24hConfig.dailyVideoLimit ?? 6
      ),
      slots_text:
        auto24hConfig.slots_text ||
        (Array.isArray(auto24hConfig.slots)
          ? auto24hConfig.slots.join(",")
          : INITIAL_CONFIG_FORM.slots_text),
      min_gap_minutes: Number(
        auto24hConfig.min_gap_minutes ?? auto24hConfig.minGapMinutes ?? 90
      ),
      prompt_id: auto24hConfig.prompt_id ? String(auto24hConfig.prompt_id) : "",
    });
  }, [auto24hConfig]);

  const productMap = useMemo(() => {
    const map = new Map();
    products.forEach((p) => map.set(Number(p.id), p));
    return map;
  }, [products]);

  const activePrompts = useMemo(
    () => (Array.isArray(prompts) ? prompts : []).filter((pr) => Number(pr.is_active ?? 1) === 1),
    [prompts]
  );

  const promptById = useMemo(() => {
    const map = new Map();
    (Array.isArray(prompts) ? prompts : []).forEach((pr) => map.set(Number(pr.id), pr));
    return map;
  }, [prompts]);

  const stats = useMemo(() => {
    const list = Array.isArray(items) ? items : [];
    return {
      total: list.length,
      scheduled: list.filter((r) => r.status === "scheduled").length,
      pending: list.filter((r) => r.status === "pending_approval").length,
      published: list.filter((r) => r.status === "published").length,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (Array.isArray(items) ? items : []).filter((row) => {
      if (statusFilter !== "all" && row.status !== statusFilter) return false;
      if (!q) return true;
      const prod = productMap.get(Number(row.product_id));
      const hay = [
        `#${row.id}`,
        prod?.title || "",
        row.title_caption || "",
        row.hook_text || "",
        row.script_body || "",
        row.cta_text || "",
        row.hashtags_used || "",
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [items, searchQuery, statusFilter, productMap]);

  const loadProductGallery = (productIdValue) => {
    const prod = productMap.get(Number(productIdValue));
    if (!productIdValue) {
      setProductImages([]);
      setSelectedRefImageUrl("");
      return;
    }
    const fallbackImgs = prod?.thumbnail_url ? [prod.thumbnail_url] : [];
    setProductImages(fallbackImgs);
    setSelectedRefImageUrl(fallbackImgs[0] || "");
    setLoadingProductImages(true);
    d1Api
      .getProductImages(Number(productIdValue))
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : [];
        const urls = list.map((it) => it.image_url).filter(Boolean);
        if (urls.length > 0) {
          setProductImages(urls);
          setSelectedRefImageUrl(urls[0]);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingProductImages(false));
  };

  const handleOpenCreateDrawer = () => {
    setEditingId(null);
    setForm(INITIAL_FORM);
    setFormAudioUrl("");
    setSelectedPromptIds([]);
    setProductImages([]);
    setSelectedRefImageUrl("");
    setImagePromptId("");
    setImageCustomPrompt("");
    setVideoImages([]);
    setSelectedVideoImgIdx(0);
    setNewImageUrlInput("");
    setDrawerOpen(true);
  };

  const handleOpenEditDrawer = (row) => {
    setEditingId(row.id);
    setForm({
      product_id: row.product_id ? String(row.product_id) : "",
      title_caption: row.title_caption || "",
      hashtags_used: row.hashtags_used || "",
      status: row.status || "scheduled",
      scheduled_at: toDatetimeLocalValue(row.scheduled_at),
      hook_text: row.hook_text || "",
      script_body: row.script_body || "",
      cta_text: row.cta_text || "",
      script_notes: row.script_notes || "",
      thumbnail_url: row.thumbnail_url || "",
    });
    setFormAudioUrl(rowAudioMap[row.id] || "");
    setSelectedPromptIds(row.prompt_id ? [Number(row.prompt_id)] : []);
    setImageCustomPrompt("");
    if (row.product_id) {
      loadProductGallery(String(row.product_id));
    } else {
      setProductImages([]);
      setSelectedRefImageUrl("");
    }
    const fallbackVideoImgs = row.thumbnail_url
      ? [{ image_url: row.thumbnail_url, scene_label: "Cảnh 1" }]
      : [];
    setVideoImages(fallbackVideoImgs);
    setSelectedVideoImgIdx(0);
    setNewImageUrlInput("");
    setLoadingVideoImages(true);
    d1Api
      .getVideoImages(Number(row.id))
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : [];
        if (list.length > 0) {
          setVideoImages(
            list
              .filter((it) => it?.image_url)
              .map((it, i) => ({
                image_url: it.image_url,
                scene_label: it.scene_label || `Cảnh ${i + 1}`,
              }))
          );
          setSelectedVideoImgIdx(0);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingVideoImages(false));
    setDrawerOpen(true);
  };

  const handleSelectProduct = async (productIdValue) => {
    const prod = productMap.get(Number(productIdValue));
    setFormAudioUrl("");
    setForm((prev) => ({
      ...prev,
      product_id: productIdValue,
      title_caption:
        prev.title_caption || (prod ? `${prod.title} — Demo kịch bản` : ""),
    }));
    loadProductGallery(productIdValue);

    if (!productIdValue || !onFetchProductHashtags) return;
    const attached = await onFetchProductHashtags(Number(productIdValue));
    if (Array.isArray(attached) && attached.length > 0) {
      const joined = attached
        .map((h) => (h.tag.startsWith("#") ? h.tag : `#${h.tag}`))
        .join(" ");
      setForm((prev) => ({ ...prev, hashtags_used: joined }));
    }
  };

  const handleAiGenerateScript = async () => {
    const prod = productMap.get(Number(form.product_id));
    if (!prod) {
      notify("Vui lòng chọn sản phẩm trước khi gọi AI viết kịch bản", "warning");
      return;
    }
    const chosenPrompts = selectedPromptIds
      .map((id) => promptById.get(Number(id)))
      .filter(Boolean);

    setGeneratingScript(true);
    try {
      const res = await aiApi.generateScript({
        product: prod,
        hashtags_used: form.hashtags_used,
        prompt: chosenPrompts[0] || null,
        prompts: chosenPrompts,
      });
      const d = res?.data || {};
      setForm((prev) => ({
        ...prev,
        title_caption: d.title_caption || prev.title_caption,
        hook_text: d.hook_text || prev.hook_text,
        script_body: d.script_body || prev.script_body,
        cta_text: d.cta_text || prev.cta_text,
        script_notes: d.script_notes || prev.script_notes,
        hashtags_used: d.hashtags_used || prev.hashtags_used,
      }));
      notify(
        d.note
          ? `Đã tạo kịch bản mẫu (${d.note})`
          : `AI (${d.provider || "worker"}) đã viết xong kịch bản!`,
        "success"
      );
    } catch (err) {
      notify(err.message || "Lỗi gọi AI Worker sinh kịch bản", "error");
    } finally {
      setGeneratingScript(false);
    }
  };

  const handleGenerateFormVoice = async () => {
    if (!form.hook_text && !form.script_body && !form.cta_text) {
      notify("Vui lòng nhập hoặc dùng AI tạo nội dung Hook / Script / CTA trước", "warning");
      return;
    }
    setGeneratingFormVoice(true);
    try {
      const res = await aiApi.generateVoice({
        hook_text: form.hook_text,
        script_body: form.script_body,
        cta_text: form.cta_text,
      });
      const audioUrl = res?.data?.audio_data_url || "";
      setFormAudioUrl(audioUrl);
      if (editingId && audioUrl) {
        setRowAudioMap((prev) => ({ ...prev, [editingId]: audioUrl }));
      }
      notify(
        `Đã tạo thoại ElevenLabs (${res?.data?.character_count || 0} ký tự)!`,
        "success"
      );
    } catch (err) {
      notify(err.message || "Lỗi gọi ElevenLabs qua AI Worker", "error");
    } finally {
      setGeneratingFormVoice(false);
    }
  };

  const handleGenerateRowVoice = async (row) => {
    setRowVoiceLoadingId(row.id);
    try {
      const res = await aiApi.generateVoice({
        hook_text: row.hook_text,
        script_body: row.script_body,
        cta_text: row.cta_text,
        text: !row.hook_text && !row.script_body && !row.cta_text ? row.title_caption : "",
      });
      const audioUrl = res?.data?.audio_data_url || "";
      setRowAudioMap((prev) => ({ ...prev, [row.id]: audioUrl }));
      notify(`Đã tạo thoại ElevenLabs cho kịch bản #${row.id}!`, "success");
    } catch (err) {
      notify(err.message || "Lỗi tạo thoại ElevenLabs", "error");
    } finally {
      setRowVoiceLoadingId(null);
    }
  };

  const handleAiGenerateImage = async () => {
    const prod = productMap.get(Number(form.product_id));
    if (!prod) {
      notify("Vui lòng chọn sản phẩm trước khi dùng AI tạo ảnh", "warning");
      return;
    }
    const chosenPrompt = imagePromptId
      ? prompts.find((p) => Number(p.id) === Number(imagePromptId)) || null
      : null;

    if (
      !selectedRefImageUrl &&
      !chosenPrompt &&
      !imageCustomPrompt.trim() &&
      !form.hook_text.trim()
    ) {
      notify("Hãy chọn ít nhất 1 ảnh sản phẩm mẫu hoặc Prompt mô tả ảnh", "warning");
      return;
    }

    setGeneratingImage(true);
    try {
      const res = await aiApi.generateImage({
        product: prod,
        reference_image_url: selectedRefImageUrl || prod.thumbnail_url || "",
        prompt: chosenPrompt,
        custom_prompt: imageCustomPrompt.trim(),
        aspect_ratio: imageAspectRatio,
        script: {
          title_caption: form.title_caption,
          hook_text: form.hook_text,
          script_body: form.script_body,
          cta_text: form.cta_text,
        },
      });

      const generated = res?.data;
      const rawImage = generated?.image_url || generated?.image_data_url || generated?.url;
      if (!rawImage) {
        throw new Error("AI Worker không trả về dữ liệu ảnh");
      }

      let finalUrl = rawImage;
      try {
        const upRes = await d1Api.uploadImageFromUrl(
          generated?.image_data_url || generated?.url || rawImage,
          "ai-affiliate/videos"
        );
        if (upRes?.data?.url) {
          finalUrl = upRes.data.url;
        }
      } catch (uploadErr) {
        notify(
          `Đã tạo ảnh nhưng chưa lưu được lên Cloudinary (${uploadErr.message}). Đang tạm hiển thị bản xem trước.`,
          "warning"
        );
      }

      setVideoImages((prev) => {
        const exists = prev.some((it) => it.image_url === finalUrl);
        if (exists) return prev;
        const next = [
          ...prev,
          { image_url: finalUrl, scene_label: `Cảnh ${prev.length + 1}` },
        ];
        setSelectedVideoImgIdx(next.length - 1);
        return next;
      });
      setForm((prev) => ({
        ...prev,
        thumbnail_url: prev.thumbnail_url || finalUrl,
      }));
      notify(
        `Đã tạo ảnh kịch bản bằng AI${generated?.model ? ` (${generated.model})` : ""}!`,
        "success"
      );
    } catch (err) {
      notify(err.message || "Lỗi gọi AI tạo ảnh", "error");
    } finally {
      setGeneratingImage(false);
    }
  };

  const handleAddImageUrl = () => {
    const clean = newImageUrlInput.trim();
    if (!clean) return;
    setVideoImages((prev) => {
      if (prev.some((it) => it.image_url === clean)) return prev;
      const next = [...prev, { image_url: clean, scene_label: `Cảnh ${prev.length + 1}` }];
      setSelectedVideoImgIdx(next.length - 1);
      if (!prev.length) {
        setForm((f) => ({ ...f, thumbnail_url: clean }));
      }
      return next;
    });
    setNewImageUrlInput("");
  };

  const handleUploadVideoImages = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setUploadingVideoImage(true);
    try {
      const uploaded = [];
      for (const file of files) {
        const res = await d1Api.uploadProductImage(file);
        if (res?.data?.url) uploaded.push(res.data.url);
      }
      if (uploaded.length > 0) {
        setVideoImages((prev) => {
          const existing = new Set(prev.map((it) => it.image_url));
          const added = uploaded
            .filter((u) => !existing.has(u))
            .map((u, idx) => ({
              image_url: u,
              scene_label: `Cảnh ${prev.length + idx + 1}`,
            }));
          const next = [...prev, ...added];
          setSelectedVideoImgIdx(next.length - 1);
          if (prev.length === 0 && next[0]) {
            setForm((f) => ({ ...f, thumbnail_url: next[0].image_url }));
          }
          return next;
        });
        notify(`Đã tải lên ${uploaded.length} ảnh cảnh quay!`, "success");
      }
    } catch (err) {
      notify(err.message || "Lỗi tải ảnh lên Cloudinary", "error");
    } finally {
      setUploadingVideoImage(false);
    }
  };

  const handleRemoveVideoImage = (idx) => {
    setVideoImages((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      setSelectedVideoImgIdx((cur) =>
        next.length === 0 ? 0 : Math.min(cur, next.length - 1)
      );
      setForm((f) => ({ ...f, thumbnail_url: next[0]?.image_url || "" }));
      return next;
    });
  };

  const handleSetCoverVideoImage = (idx) => {
    if (idx <= 0) return;
    setVideoImages((prev) => {
      const next = [...prev];
      const [picked] = next.splice(idx, 1);
      next.unshift(picked);
      setSelectedVideoImgIdx(0);
      setForm((f) => ({ ...f, thumbnail_url: picked.image_url }));
      return next;
    });
  };

  const handleMoveVideoImage = (idx, dir) => {
    setVideoImages((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      setSelectedVideoImgIdx(target);
      setForm((f) => ({ ...f, thumbnail_url: next[0]?.image_url || "" }));
      return next;
    });
  };

  const handleUpdateSceneLabel = (idx, val) => {
    setVideoImages((prev) =>
      prev.map((it, i) => (i === idx ? { ...it, scene_label: val } : it))
    );
  };

  const handleOpenDetail = (row) => {
    setDetailRow(row);
    const fallback = row.thumbnail_url
      ? [{ image_url: row.thumbnail_url, scene_label: "Cảnh 1" }]
      : [];
    setDetailImages(fallback);
    d1Api
      .getVideoImages(Number(row.id))
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : [];
        if (list.length > 0) setDetailImages(list);
      })
      .catch(() => {});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.product_id) return;

    const normalizedStatus =
      form.scheduled_at && form.status === "draft" ? "scheduled" : form.status;
    const firstPromptId =
      selectedPromptIds.length > 0 ? Number(selectedPromptIds[0]) : null;

    const payload = {
      product_id: Number(form.product_id),
      prompt_id: firstPromptId,
      title_caption: form.title_caption.trim() || null,
      hashtags_used: form.hashtags_used.trim() || null,
      scheduled_at: form.scheduled_at ? form.scheduled_at.trim() : null,
      status: normalizedStatus,
      hook_text: form.hook_text.trim() || null,
      script_body: form.script_body.trim() || null,
      cta_text: form.cta_text.trim() || null,
      script_notes: form.script_notes.trim() || null,
      thumbnail_url: videoImages[0]?.image_url || form.thumbnail_url.trim() || null,
    };

    setSubmitting(true);
    try {
      if (editingId && typeof onUpdate === "function") {
        await onUpdate(editingId, payload, videoImages);
      } else if (typeof onCreate === "function") {
        await onCreate(payload, videoImages);
      }
      setDrawerOpen(false);
      setEditingId(null);
      setForm(INITIAL_FORM);
      setVideoImages([]);
      setFormAudioUrl("");
    } finally {
      setSubmitting(false);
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
        prompt_id: cfgForm.prompt_id ? Number(cfgForm.prompt_id) : null,
      });
    } finally {
      setSavingConfig(false);
    }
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

  const handleCopyText = async (label, val) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      notify(`Đã sao chép ${label}`, "success");
    } catch {
      notify("Trình duyệt không cho phép sao chép tự động", "warning");
    }
  };

  const handleCopyFullScript = (row) => {
    const parts = [];
    if (row.title_caption) parts.push(`Caption:\n${row.title_caption}`);
    if (row.hook_text) parts.push(`Hook:\n${row.hook_text}`);
    if (row.script_body) parts.push(`Script Body:\n${row.script_body}`);
    if (row.cta_text) parts.push(`CTA:\n${row.cta_text}`);
    if (row.hashtags_used) parts.push(`Hashtags:\n${row.hashtags_used}`);
    handleCopyText("toàn bộ kịch bản", parts.join("\n\n"));
  };

  return (
    <Stack spacing={2.5}>
      {/* Header Toolbar */}
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        alignItems={{ xs: "flex-start", sm: "center" }}
        spacing={1.5}
      >
        <Box>
          <Typography variant="h6" fontWeight={700}>
            Kịch bản &amp; Video
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Lên lịch, viết kịch bản AI, tạo thoại ElevenLabs và tạo ảnh bìa từ sản phẩm.
          </Typography>
        </Box>

        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Button
            size="small"
            variant={configOpen ? "contained" : "outlined"}
            color={configOpen ? "secondary" : "inherit"}
            startIcon={<TuneIcon fontSize="small" />}
            onClick={() => setConfigOpen((v) => !v)}
          >
            Cấu hình Auto 24h ({cfgForm.enabled ? "Bật" : "Tắt"})
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={
              runningDue ? <CircularProgress size={14} color="inherit" /> : <PlayArrowIcon fontSize="small" />
            }
            disabled={runningDue}
            onClick={handleRunDue}
          >
            {runningDue ? "Đang quét..." : "Quét tới giờ ngay"}
          </Button>
          <Button
            size="small"
            variant="contained"
            startIcon={<AddIcon fontSize="small" />}
            onClick={handleOpenCreateDrawer}
            sx={{ px: 2 }}
          >
            Tạo kịch bản
          </Button>
        </Stack>
      </Stack>

      {/* Collapsible Auto-24h Config (no model_name override) */}
      <Collapse in={configOpen}>
        <Card variant="outlined" sx={{ borderRadius: 2 }}>
          <CardContent sx={{ p: 2.5 }}>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              justifyContent="space-between"
              alignItems={{ xs: "flex-start", sm: "center" }}
              spacing={1}
              sx={{ mb: 2 }}
            >
              <Box>
                <Typography variant="subtitle2" fontWeight={700}>
                  Cấu hình tự động lên lịch trong ngày
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Lưu trực tiếp vào bảng <code>auto_24h_config</code> trên D1. Model AI sẽ tự lấy từ Prompt mặc định.
                </Typography>
              </Box>
              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    checked={cfgForm.enabled}
                    onChange={(e) =>
                      setCfgForm((prev) => ({ ...prev, enabled: e.target.checked }))
                    }
                  />
                }
                label={
                  <Typography variant="caption" fontWeight={600}>
                    {cfgForm.enabled ? "Đang bật tự động 24h" : "Đang tắt"}
                  </Typography>
                }
              />
            </Stack>

            <Box component="form" onSubmit={handleSaveConfig}>
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "1fr",
                    sm: "repeat(2, 1fr)",
                    md: "0.7fr 1.8fr 0.8fr 1.4fr auto",
                  },
                  gap: 1.5,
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
                    setCfgForm((prev) => ({ ...prev, daily_video_limit: e.target.value }))
                  }
                  fullWidth
                />

                <TextField
                  size="small"
                  label="Khung giờ (HH:mm, cách dấu phẩy)"
                  value={cfgForm.slots_text}
                  onChange={(e) =>
                    setCfgForm((prev) => ({ ...prev, slots_text: e.target.value }))
                  }
                  fullWidth
                />

                <TextField
                  type="number"
                  size="small"
                  label="Giãn cách (phút)"
                  inputProps={{ min: 15, max: 720 }}
                  value={cfgForm.min_gap_minutes}
                  onChange={(e) =>
                    setCfgForm((prev) => ({ ...prev, min_gap_minutes: e.target.value }))
                  }
                  fullWidth
                />

                <TextField
                  select
                  size="small"
                  label="Prompt AI mặc định"
                  value={cfgForm.prompt_id}
                  onChange={(e) =>
                    setCfgForm((prev) => ({ ...prev, prompt_id: e.target.value }))
                  }
                  fullWidth
                >
                  <MenuItem value="">Tự động (Prompt active mới nhất)</MenuItem>
                  {(prompts || []).map((pr) => (
                    <MenuItem key={pr.id} value={String(pr.id)}>
                      {pr.name} (v{pr.version})
                    </MenuItem>
                  ))}
                </TextField>

                <Button
                  type="submit"
                  variant="contained"
                  startIcon={<SaveIcon fontSize="small" />}
                  disabled={savingConfig}
                  sx={{ height: 40, whiteSpace: "nowrap" }}
                >
                  {savingConfig ? "Đang lưu..." : "Lưu cấu hình"}
                </Button>
              </Box>
            </Box>
          </CardContent>
        </Card>
      </Collapse>

      {/* KPI summary */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(4, 1fr)" },
          gap: 1.5,
        }}
      >
        {[
          { label: "Tổng kịch bản", value: stats.total, color: "text.primary" },
          { label: "Đã lên lịch", value: stats.scheduled, color: "warning.main" },
          { label: "Chờ duyệt", value: stats.pending, color: "secondary.main" },
          { label: "Đã đăng", value: stats.published, color: "success.main" },
        ].map((stat) => (
          <Card key={stat.label} variant="outlined" sx={{ borderRadius: 2 }}>
            <CardContent sx={{ py: 1.5, px: 2, "&:last-child": { pb: 1.5 } }}>
              <Typography variant="caption" color="text.secondary">
                {stat.label}
              </Typography>
              <Typography variant="h5" fontWeight={700} color={stat.color} sx={{ mt: 0.25 }}>
                {stat.value}
              </Typography>
            </CardContent>
          </Card>
        ))}
      </Box>

      {/* Search & Status Filters */}
      <Stack
        direction={{ xs: "column", md: "row" }}
        justifyContent="space-between"
        alignItems={{ xs: "stretch", md: "center" }}
        spacing={1.5}
      >
        <TextField
          size="small"
          placeholder="Tìm theo sản phẩm, caption, hook, hashtags..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          sx={{ maxWidth: { xs: "100%", md: 360 }, width: "100%" }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" color="action" />
              </InputAdornment>
            ),
          }}
        />

        <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
          {[
            { id: "all", label: "Tất cả" },
            { id: "scheduled", label: "Đã lên lịch" },
            { id: "draft", label: "Nháp" },
            { id: "pending_approval", label: "Chờ duyệt" },
            { id: "published", label: "Đã đăng" },
            { id: "failed", label: "Lỗi" },
          ].map((pill) => (
            <Chip
              key={pill.id}
              label={pill.label}
              size="small"
              clickable
              color={statusFilter === pill.id ? "primary" : "default"}
              variant={statusFilter === pill.id ? "filled" : "outlined"}
              onClick={() => setStatusFilter(pill.id)}
            />
          ))}
        </Stack>
      </Stack>

      {/* Card Grid */}
      {filteredItems.length === 0 ? (
        <Card variant="outlined" sx={{ borderRadius: 2 }}>
          <CardContent sx={{ py: 6, textAlign: "center" }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              {items.length === 0
                ? "Chưa có kịch bản/video nào. Bấm 'Tạo kịch bản' để bắt đầu."
                : "Không tìm thấy kịch bản phù hợp với bộ lọc."}
            </Typography>
            {items.length === 0 && (
              <Button variant="outlined" startIcon={<AddIcon />} onClick={handleOpenCreateDrawer}>
                Tạo kịch bản đầu tiên
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: {
              xs: "1fr",
              md: "repeat(2, 1fr)",
              xl: "repeat(3, 1fr)",
            },
            gap: 2,
          }}
        >
          {filteredItems.map((row) => {
            const matchedProduct = productMap.get(Number(row.product_id));
            const thumb = row.thumbnail_url || matchedProduct?.thumbnail_url || "";
            const statusInfo = STATUS_META[row.status] || { label: row.status || "—", color: "default" };
            const audioSrc = rowAudioMap[row.id];
            const totalChars =
              (row.hook_text || "").length +
              (row.script_body || "").length +
              (row.cta_text || "").length;

            return (
              <Card
                key={row.id}
                variant="outlined"
                sx={{
                  borderRadius: 2,
                  display: "flex",
                  flexDirection: "column",
                  transition: "border-color 0.15s ease",
                  "&:hover": { borderColor: "primary.main" },
                }}
              >
                <CardContent sx={{ p: 2, flex: 1, display: "flex", flexDirection: "column", gap: 1.25 }}>
                  {/* Header with thumbnail + title + status */}
                  <Stack direction="row" spacing={1.5} alignItems="flex-start">
                    <Avatar
                      src={thumb || undefined}
                      variant="rounded"
                      sx={{
                        width: 56,
                        height: 56,
                        flexShrink: 0,
                        bgcolor: "action.hover",
                        border: "1px solid",
                        borderColor: "divider",
                      }}
                    >
                      <ImageOutlinedIcon fontSize="small" color="action" />
                    </Avatar>

                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={0.5}>
                        <Typography variant="caption" color="text.secondary" fontWeight={600}>
                          #{row.id}
                        </Typography>
                        <Chip
                          size="small"
                          label={statusInfo.label}
                          color={statusInfo.color}
                          variant="outlined"
                          sx={{ height: 20, fontSize: "0.68rem" }}
                        />
                      </Stack>
                      <Typography
                        variant="subtitle2"
                        fontWeight={700}
                        noWrap
                        sx={{ mt: 0.25 }}
                        title={matchedProduct?.title || ""}
                      >
                        {matchedProduct ? matchedProduct.title : `Sản phẩm #${row.product_id}`}
                      </Typography>
                      <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 0.25 }}>
                        <ScheduleIcon sx={{ fontSize: 13, color: "text.secondary" }} />
                        <Typography variant="caption" color="text.secondary" noWrap>
                          {formatScheduleDateTime(row.scheduled_at)}
                        </Typography>
                      </Stack>
                    </Box>
                  </Stack>

                  {/* Caption & Hook preview */}
                  <Box sx={{ flex: 1 }}>
                    <Typography
                      variant="body2"
                      fontWeight={600}
                      sx={{
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                        lineHeight: 1.4,
                      }}
                    >
                      {row.title_caption || "(Chưa có caption)"}
                    </Typography>

                    {row.hook_text && (
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          mt: 0.75,
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                          lineHeight: 1.45,
                        }}
                      >
                        <Box component="span" sx={{ color: "success.main", fontWeight: 600 }}>
                          Hook:{" "}
                        </Box>
                        {row.hook_text}
                      </Typography>
                    )}

                    {row.hashtags_used && (
                      <Typography
                        variant="caption"
                        color="primary.main"
                        noWrap
                        sx={{ display: "block", mt: 0.75 }}
                      >
                        {row.hashtags_used}
                      </Typography>
                    )}
                  </Box>

                  {/* Audio player if generated */}
                  {audioSrc && (
                    <Box sx={{ pt: 0.25 }}>
                      <audio controls src={audioSrc} style={{ width: "100%", height: 32 }} />
                    </Box>
                  )}

                  <Divider />

                  {/* Actions Footer */}
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.7rem" }}>
                      {formatCharCount(totalChars)}
                    </Typography>

                    <Stack direction="row" spacing={0.5} alignItems="center">
                      <Button
                        size="small"
                        color="inherit"
                        startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 15 }} />}
                        onClick={() => handleOpenDetail(row)}
                        sx={{ minWidth: 0, px: 1, fontSize: "0.74rem" }}
                      >
                        Chi tiết
                      </Button>
                      <Tooltip title="Tạo thoại ElevenLabs">
                        <span>
                          <IconButton
                            size="small"
                            color="secondary"
                            disabled={rowVoiceLoadingId === row.id}
                            onClick={() => handleGenerateRowVoice(row)}
                          >
                            {rowVoiceLoadingId === row.id ? (
                              <CircularProgress size={16} />
                            ) : (
                              <RecordVoiceOverIcon fontSize="small" />
                            )}
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title="Chỉnh sửa trong Studio">
                        <IconButton
                          size="small"
                          color="primary"
                          onClick={() => handleOpenEditDrawer(row)}
                        >
                          <EditOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Xóa kịch bản">
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => onDelete && onDelete(row.id)}
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </Stack>
                </CardContent>
              </Card>
            );
          })}
        </Box>
      )}

      {/* Slide-over Studio Drawer (Create & Edit) */}
      <Drawer
        anchor="right"
        open={drawerOpen}
        onClose={() => !submitting && setDrawerOpen(false)}
        PaperProps={{
          sx: {
            width: { xs: "100vw", md: "88vw", lg: 1220 },
            maxWidth: "100vw",
            backgroundImage: "none",
            display: "flex",
            flexDirection: "column",
          },
        }}
      >
        {/* Drawer Header */}
        <Box sx={{ px: 3, py: 2, borderBottom: "1px solid", borderColor: "divider" }}>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            justifyContent="space-between"
            alignItems={{ xs: "flex-start", sm: "center" }}
            spacing={1.5}
          >
            <Box>
              <Typography variant="subtitle1" fontWeight={700}>
                {editingId ? `Chỉnh sửa Kịch bản #${editingId}` : "Tạo Kịch bản / Video mới"}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Studio 3 cột: Cấu hình ngữ cảnh · Soạn kịch bản &amp; thoại · Tạo ảnh AI từ sản phẩm.
              </Typography>
            </Box>

            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Button
                size="small"
                variant="outlined"
                color="secondary"
                startIcon={
                  generatingScript ? <CircularProgress size={14} color="inherit" /> : <AutoAwesomeIcon fontSize="small" />
                }
                disabled={!form.product_id || generatingScript}
                onClick={handleAiGenerateScript}
              >
                {generatingScript ? "AI đang viết..." : "AI viết kịch bản"}
              </Button>

              <Button
                size="small"
                variant="outlined"
                startIcon={
                  generatingFormVoice ? <CircularProgress size={14} color="inherit" /> : <RecordVoiceOverIcon fontSize="small" />
                }
                disabled={generatingFormVoice}
                onClick={handleGenerateFormVoice}
              >
                {generatingFormVoice ? "Đang tạo thoại..." : "Tạo thoại"}
              </Button>

              <IconButton size="small" onClick={() => setDrawerOpen(false)} disabled={submitting}>
                <CloseIcon fontSize="small" />
              </IconButton>
            </Stack>
          </Stack>
        </Box>

        {/* Drawer Body */}
        <Box
          component="form"
          id="video-studio-form"
          onSubmit={handleSubmit}
          sx={{ flex: 1, overflowY: "auto", p: 3 }}
        >
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", lg: "1fr 1.2fr 0.95fr" },
              gap: 2.5,
              alignItems: "start",
            }}
          >
            {/* Column 1: Config & Context */}
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 2 }}>
                1. Cấu hình &amp; Ngữ cảnh AI
              </Typography>
              <Stack spacing={1.75}>
                <TextField
                  select
                  size="small"
                  label="Sản phẩm *"
                  value={form.product_id}
                  onChange={(e) => handleSelectProduct(e.target.value)}
                  required
                  fullWidth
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
                  size="small"
                  label="Ngày & giờ chạy"
                  value={form.scheduled_at}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      scheduled_at: e.target.value,
                      status:
                        e.target.value && prev.status === "draft" ? "scheduled" : prev.status,
                    }))
                  }
                  InputLabelProps={{ shrink: true }}
                  fullWidth
                />

                <TextField
                  select
                  size="small"
                  label="Trạng thái"
                  value={form.status}
                  onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
                  fullWidth
                >
                  <MenuItem value="scheduled">scheduled (Đã lên lịch)</MenuItem>
                  <MenuItem value="draft">draft (Nháp)</MenuItem>
                  <MenuItem value="generating">generating (Đang xử lý)</MenuItem>
                  <MenuItem value="pending_approval">pending_approval (Chờ duyệt)</MenuItem>
                  <MenuItem value="published">published (Đã đăng)</MenuItem>
                  <MenuItem value="failed">failed (Lỗi)</MenuItem>
                </TextField>

                <TextField
                  size="small"
                  label="Tiêu đề / Caption"
                  value={form.title_caption}
                  onChange={(e) => setForm((prev) => ({ ...prev, title_caption: e.target.value }))}
                  multiline
                  minRows={2}
                  fullWidth
                />

                <TextField
                  size="small"
                  label="Hashtags sử dụng"
                  placeholder="#xuhuong #affiliate..."
                  value={form.hashtags_used}
                  onChange={(e) => setForm((prev) => ({ ...prev, hashtags_used: e.target.value }))}
                  fullWidth
                />

                <FormControl fullWidth size="small">
                  <InputLabel id="drawer-multi-prompt-label">Chọn Prompt viết kịch bản</InputLabel>
                  <Select
                    labelId="drawer-multi-prompt-label"
                    multiple
                    label="Chọn Prompt viết kịch bản"
                    value={selectedPromptIds}
                    onChange={(e) =>
                      setSelectedPromptIds(
                        (Array.isArray(e.target.value) ? e.target.value : []).map(Number)
                      )
                    }
                    renderValue={(selected) => {
                      const list = Array.isArray(selected) ? selected : [];
                      if (list.length === 0) {
                        return (
                          <Typography variant="body2" color="text.secondary">
                            Mặc định (AI dùng hướng dẫn chuẩn)
                          </Typography>
                        );
                      }
                      return (
                        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                          {list.map((id) => {
                            const pr = promptById.get(Number(id));
                            return (
                              <Chip
                                key={id}
                                size="small"
                                color="primary"
                                variant="outlined"
                                label={pr ? pr.name : `Prompt #${id}`}
                              />
                            );
                          })}
                        </Box>
                      );
                    }}
                  >
                    {activePrompts.length === 0 ? (
                      <MenuItem disabled value="">
                        Chưa có Prompt active nào
                      </MenuItem>
                    ) : (
                      activePrompts.map((pr) => {
                        const idNum = Number(pr.id);
                        return (
                          <MenuItem key={pr.id} value={idNum}>
                            <Checkbox size="small" checked={selectedPromptIds.includes(idNum)} />
                            <ListItemText
                              primary={pr.name}
                              secondary={`${pr.prompt_key || ""} · ${pr.model_name || ""}`}
                            />
                          </MenuItem>
                        );
                      })
                    )}
                  </Select>
                </FormControl>
              </Stack>
            </Paper>

            {/* Column 2: Script & Notes */}
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
                <Typography variant="subtitle2" fontWeight={700}>
                  2. Kịch bản thoại &amp; Ghi chú
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {formatCharCount(
                    (form.hook_text || "").length +
                      (form.script_body || "").length +
                      (form.cta_text || "").length
                  )}
                </Typography>
              </Stack>

              <Stack spacing={1.75}>
                <TextField
                  size="small"
                  label="Hook (3s đầu)"
                  value={form.hook_text}
                  onChange={(e) => setForm((prev) => ({ ...prev, hook_text: e.target.value }))}
                  multiline
                  minRows={2}
                  maxRows={6}
                  fullWidth
                />

                <TextField
                  size="small"
                  label="Script Body"
                  value={form.script_body}
                  onChange={(e) => setForm((prev) => ({ ...prev, script_body: e.target.value }))}
                  multiline
                  minRows={6}
                  maxRows={14}
                  fullWidth
                />

                <TextField
                  size="small"
                  label="CTA"
                  value={form.cta_text}
                  onChange={(e) => setForm((prev) => ({ ...prev, cta_text: e.target.value }))}
                  multiline
                  minRows={2}
                  maxRows={5}
                  fullWidth
                />

                <TextField
                  size="small"
                  label="Ghi chú cảnh quay / Nhịp đọc (không gửi TTS)"
                  value={form.script_notes}
                  onChange={(e) => setForm((prev) => ({ ...prev, script_notes: e.target.value }))}
                  multiline
                  minRows={2}
                  maxRows={5}
                  fullWidth
                />

                {formAudioUrl && (
                  <Box
                    sx={{
                      p: 1.25,
                      borderRadius: 1.5,
                      border: "1px solid",
                      borderColor: "divider",
                      bgcolor: "background.default",
                    }}
                  >
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.5 }}>
                      Bản nghe thử ElevenLabs:
                    </Typography>
                    <audio controls src={formAudioUrl} style={{ width: "100%", height: 34 }} />
                  </Box>
                )}
              </Stack>
            </Paper>

            {/* Column 3: Multi-image Storyboard & AI Image Generation */}
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.75 }}>
                <Box>
                  <Typography variant="subtitle2" fontWeight={700}>
                    3. Ảnh cảnh quay ({videoImages.length})
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Ảnh đầu tiên sẽ làm ảnh bìa.
                  </Typography>
                </Box>
                <Button
                  size="small"
                  variant="contained"
                  color="secondary"
                  startIcon={
                    generatingImage ? (
                      <CircularProgress size={14} color="inherit" />
                    ) : (
                      <AutoAwesomeIcon fontSize="small" />
                    )
                  }
                  disabled={!form.product_id || generatingImage}
                  onClick={handleAiGenerateImage}
                >
                  {generatingImage ? "Đang tạo..." : "Tạo ảnh AI"}
                </Button>
              </Stack>

              <Stack spacing={1.5}>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.75 }}>
                    Ảnh gốc sản phẩm tham chiếu{loadingProductImages ? " (đang tải...)" : ""}:
                  </Typography>
                  {!form.product_id ? (
                    <Typography variant="caption" color="text.secondary">
                      Chọn sản phẩm ở cột 1 để tải ảnh mẫu.
                    </Typography>
                  ) : productImages.length === 0 ? (
                    <Typography variant="caption" color="warning.main">
                      Sản phẩm chưa có ảnh gốc.
                    </Typography>
                  ) : (
                    <Stack direction="row" spacing={1} sx={{ overflowX: "auto", pb: 0.5 }}>
                      {productImages.map((url, idx) => {
                        const active = selectedRefImageUrl === url;
                        return (
                          <Box
                            key={`${url}-${idx}`}
                            onClick={() => setSelectedRefImageUrl(url)}
                            sx={{
                              width: 50,
                              height: 50,
                              borderRadius: 1.5,
                              overflow: "hidden",
                              flexShrink: 0,
                              cursor: "pointer",
                              border: active ? "2px solid" : "1px solid",
                              borderColor: active ? "primary.main" : "divider",
                              opacity: active ? 1 : 0.7,
                            }}
                          >
                            <Avatar src={url} variant="square" sx={{ width: "100%", height: "100%" }}>
                              <ImageOutlinedIcon fontSize="small" />
                            </Avatar>
                          </Box>
                        );
                      })}
                    </Stack>
                  )}
                </Box>

                <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                  <FormControl size="small" fullWidth>
                    <InputLabel id="drawer-img-prompt-label">Prompt tạo ảnh</InputLabel>
                    <Select
                      labelId="drawer-img-prompt-label"
                      label="Prompt tạo ảnh"
                      value={imagePromptId}
                      onChange={(e) => setImagePromptId(e.target.value)}
                    >
                      <MenuItem value="">
                        <em>Mặc định tự động</em>
                      </MenuItem>
                      {(Array.isArray(prompts) ? prompts : []).map((pr) => (
                        <MenuItem key={pr.id} value={String(pr.id)}>
                          {pr.name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>

                  <FormControl size="small" sx={{ minWidth: { xs: "100%", sm: 120 } }}>
                    <InputLabel id="drawer-img-ratio-label">Tỉ lệ</InputLabel>
                    <Select
                      labelId="drawer-img-ratio-label"
                      label="Tỉ lệ"
                      value={imageAspectRatio}
                      onChange={(e) => setImageAspectRatio(e.target.value)}
                    >
                      <MenuItem value="9:16">9:16</MenuItem>
                      <MenuItem value="1:1">1:1</MenuItem>
                      <MenuItem value="4:5">4:5</MenuItem>
                      <MenuItem value="16:9">16:9</MenuItem>
                    </Select>
                  </FormControl>
                </Stack>

                <TextField
                  size="small"
                  label="Yêu cầu bối cảnh thêm (tùy chọn)"
                  value={imageCustomPrompt}
                  onChange={(e) => setImageCustomPrompt(e.target.value)}
                  multiline
                  minRows={2}
                  fullWidth
                />

                {/* Preview active selected scene */}
                <Box
                  sx={{
                    border: "1px dashed",
                    borderColor: "divider",
                    borderRadius: 2,
                    p: 1.25,
                    minHeight: 165,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 1,
                    bgcolor: "background.default",
                  }}
                >
                  {loadingVideoImages ? (
                    <CircularProgress size={24} />
                  ) : videoImages[selectedVideoImgIdx] ? (
                    <>
                      <Box
                        component="img"
                        src={videoImages[selectedVideoImgIdx].image_url}
                        alt={videoImages[selectedVideoImgIdx].scene_label || "Cảnh quay"}
                        sx={{
                          maxWidth: "100%",
                          maxHeight: 185,
                          borderRadius: 1.5,
                          objectFit: "contain",
                        }}
                      />
                      <TextField
                        size="small"
                        fullWidth
                        label={`Nhãn cảnh #${selectedVideoImgIdx + 1}`}
                        value={videoImages[selectedVideoImgIdx].scene_label || ""}
                        onChange={(e) =>
                          handleUpdateSceneLabel(selectedVideoImgIdx, e.target.value)
                        }
                      />
                      <Stack direction="row" spacing={0.5} flexWrap="wrap" justifyContent="center">
                        <Tooltip title="Đưa sang trái">
                          <span>
                            <IconButton
                              size="small"
                              disabled={selectedVideoImgIdx === 0}
                              onClick={() => handleMoveVideoImage(selectedVideoImgIdx, -1)}
                            >
                              <ArrowBackIcon fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                        <Tooltip title="Đưa sang phải">
                          <span>
                            <IconButton
                              size="small"
                              disabled={selectedVideoImgIdx >= videoImages.length - 1}
                              onClick={() => handleMoveVideoImage(selectedVideoImgIdx, 1)}
                            >
                              <ArrowForwardIcon fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                        <Button
                          size="small"
                          color={selectedVideoImgIdx === 0 ? "warning" : "inherit"}
                          startIcon={
                            selectedVideoImgIdx === 0 ? (
                              <StarIcon fontSize="small" />
                            ) : (
                              <StarOutlineIcon fontSize="small" />
                            )
                          }
                          disabled={selectedVideoImgIdx === 0}
                          onClick={() => handleSetCoverVideoImage(selectedVideoImgIdx)}
                        >
                          {selectedVideoImgIdx === 0 ? "Ảnh bìa" : "Đặt bìa"}
                        </Button>
                        <Button
                          size="small"
                          color="error"
                          onClick={() => handleRemoveVideoImage(selectedVideoImgIdx)}
                        >
                          Xóa
                        </Button>
                      </Stack>
                    </>
                  ) : (
                    <>
                      <ImageOutlinedIcon sx={{ fontSize: 32, opacity: 0.4 }} />
                      <Typography variant="caption" color="text.secondary" align="center">
                        Bấm &ldquo;Tạo ảnh AI&rdquo; hoặc tải ảnh lên để thêm các cảnh quay.
                      </Typography>
                    </>
                  )}
                </Box>

                {/* Storyboard thumbnail strip */}
                {videoImages.length > 0 && (
                  <Stack direction="row" spacing={1} sx={{ overflowX: "auto", pb: 0.5 }}>
                    {videoImages.map((img, idx) => {
                      const active = idx === selectedVideoImgIdx;
                      return (
                        <Box
                          key={`${img.image_url}-${idx}`}
                          onClick={() => setSelectedVideoImgIdx(idx)}
                          sx={{
                            position: "relative",
                            width: 58,
                            height: 76,
                            borderRadius: 1.5,
                            overflow: "hidden",
                            flexShrink: 0,
                            cursor: "pointer",
                            border: active ? "2px solid" : "1px solid",
                            borderColor: active ? "primary.main" : "divider",
                          }}
                        >
                          <Box
                            component="img"
                            src={img.image_url}
                            alt={img.scene_label || `Cảnh ${idx + 1}`}
                            sx={{ width: "100%", height: "100%", objectFit: "cover" }}
                          />
                          <Chip
                            size="small"
                            label={idx === 0 ? "Bìa" : `#${idx + 1}`}
                            color={idx === 0 ? "warning" : "default"}
                            sx={{
                              position: "absolute",
                              top: 2,
                              left: 2,
                              height: 16,
                              fontSize: "0.6rem",
                              bgcolor: idx === 0 ? undefined : "rgba(0,0,0,0.65)",
                              color: idx === 0 ? undefined : "#fff",
                              "& .MuiChip-label": { px: 0.5 },
                            }}
                          />
                        </Box>
                      );
                    })}
                  </Stack>
                )}

                {/* Upload & manual URL add */}
                <Stack direction="row" spacing={1}>
                  <Button
                    component="label"
                    size="small"
                    variant="outlined"
                    startIcon={
                      uploadingVideoImage ? (
                        <CircularProgress size={14} color="inherit" />
                      ) : (
                        <UploadFileOutlinedIcon fontSize="small" />
                      )
                    }
                    disabled={uploadingVideoImage}
                    sx={{ whiteSpace: "nowrap" }}
                  >
                    {uploadingVideoImage ? "Đang tải..." : "Tải ảnh lên"}
                    <input
                      type="file"
                      hidden
                      multiple
                      accept="image/*"
                      onChange={handleUploadVideoImages}
                    />
                  </Button>

                  <TextField
                    size="small"
                    placeholder="Hoặc dán URL ảnh..."
                    value={newImageUrlInput}
                    onChange={(e) => setNewImageUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddImageUrl();
                      }
                    }}
                    fullWidth
                  />

                  <Button
                    size="small"
                    variant="outlined"
                    onClick={handleAddImageUrl}
                    disabled={!newImageUrlInput.trim()}
                    sx={{ whiteSpace: "nowrap", minWidth: 56 }}
                  >
                    Thêm
                  </Button>
                </Stack>
              </Stack>
            </Paper>
          </Box>
        </Box>

        {/* Sticky Drawer Footer */}
        <Stack
          direction="row"
          justifyContent="flex-end"
          spacing={1.5}
          sx={{ px: 3, py: 2, borderTop: "1px solid", borderColor: "divider" }}
        >
          <Button color="inherit" onClick={() => setDrawerOpen(false)} disabled={submitting}>
            Hủy
          </Button>
          <Button
            type="submit"
            form="video-studio-form"
            variant="contained"
            startIcon={<SaveIcon fontSize="small" />}
            disabled={!form.product_id || submitting}
            sx={{ px: 2.5 }}
          >
            {submitting
              ? "Đang lưu..."
              : editingId
              ? "Cập nhật kịch bản"
              : "Lưu lịch Kịch bản / Video"}
          </Button>
        </Stack>
      </Drawer>

      {/* Detail Modal with Copy actions */}
      <Dialog
        open={Boolean(detailRow)}
        onClose={() => setDetailRow(null)}
        maxWidth="md"
        fullWidth
        PaperProps={{ sx: { borderRadius: 2.5, backgroundImage: "none" } }}
      >
        {detailRow && (() => {
          const prod = productMap.get(Number(detailRow.product_id));
          const st = STATUS_META[detailRow.status] || { label: detailRow.status, color: "default" };
          const thumb = detailRow.thumbnail_url || prod?.thumbnail_url || "";
          const audioSrc = rowAudioMap[detailRow.id];

          return (
            <>
              <DialogTitle sx={{ pb: 1.5 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                  <Stack direction="row" spacing={1.5} alignItems="center">
                    {thumb && (
                      <Avatar src={thumb} variant="rounded" sx={{ width: 48, height: 48 }} />
                    )}
                    <Box>
                      <Typography variant="subtitle1" fontWeight={700}>
                        #{detailRow.id} — {prod ? prod.title : `Sản phẩm #${detailRow.product_id}`}
                      </Typography>
                      <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.25 }}>
                        <Chip size="small" label={st.label} color={st.color} variant="outlined" sx={{ height: 20, fontSize: "0.68rem" }} />
                        <Typography variant="caption" color="text.secondary">
                          {formatScheduleDateTime(detailRow.scheduled_at)}
                        </Typography>
                      </Stack>
                    </Box>
                  </Stack>
                  <IconButton size="small" onClick={() => setDetailRow(null)}>
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </Stack>
              </DialogTitle>

              <Divider />

              <DialogContent sx={{ pt: 2.25 }}>
                <Stack spacing={2}>
                  {detailImages.length > 0 && (
                    <Box>
                      <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ display: "block", mb: 0.75 }}>
                        Bộ ảnh cảnh quay ({detailImages.length})
                      </Typography>
                      <Stack direction="row" spacing={1.25} sx={{ overflowX: "auto", pb: 0.5 }}>
                        {detailImages.map((img, idx) => (
                          <Box
                            key={`${img.image_url}-${idx}`}
                            sx={{
                              position: "relative",
                              width: 96,
                              height: 128,
                              borderRadius: 1.5,
                              overflow: "hidden",
                              flexShrink: 0,
                              border: "1px solid",
                              borderColor: "divider",
                            }}
                          >
                            <Box
                              component="img"
                              src={img.image_url}
                              alt={img.scene_label || `Cảnh ${idx + 1}`}
                              sx={{ width: "100%", height: "100%", objectFit: "cover" }}
                            />
                            <Box
                              sx={{
                                position: "absolute",
                                bottom: 0,
                                left: 0,
                                right: 0,
                                px: 0.5,
                                py: 0.25,
                                bgcolor: "rgba(0,0,0,0.65)",
                                color: "#fff",
                                fontSize: "0.65rem",
                                textAlign: "center",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {idx === 0 ? "Bìa · " : ""}{img.scene_label || `Cảnh ${idx + 1}`}
                            </Box>
                          </Box>
                        ))}
                      </Stack>
                    </Box>
                  )}

                  {audioSrc && (
                    <Box sx={{ p: 1.25, borderRadius: 1.5, border: "1px solid", borderColor: "divider", bgcolor: "background.default" }}>
                      <audio controls src={audioSrc} style={{ width: "100%", height: 34 }} />
                    </Box>
                  )}

                  {[
                    { label: "Caption", value: detailRow.title_caption },
                    { label: "Hook (3s đầu)", value: detailRow.hook_text },
                    { label: "Script Body", value: detailRow.script_body },
                    { label: "CTA", value: detailRow.cta_text },
                    { label: "Hashtags", value: detailRow.hashtags_used },
                    { label: "Ghi chú cảnh quay", value: detailRow.script_notes },
                  ]
                    .filter((b) => Boolean(b.value))
                    .map((block) => (
                      <Box key={block.label}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.5 }}>
                          <Typography variant="caption" fontWeight={700} color="text.secondary">
                            {block.label}
                          </Typography>
                          <Button
                            size="small"
                            startIcon={<ContentCopyIcon sx={{ fontSize: 13 }} />}
                            onClick={() => handleCopyText(block.label, block.value)}
                            sx={{ fontSize: "0.72rem", py: 0.15 }}
                          >
                            Sao chép
                          </Button>
                        </Stack>
                        <Box
                          sx={{
                            p: 1.5,
                            borderRadius: 1.5,
                            border: "1px solid",
                            borderColor: "divider",
                            bgcolor: "background.default",
                            fontSize: "0.83rem",
                            lineHeight: 1.55,
                            whiteSpace: "pre-wrap",
                          }}
                        >
                          {block.value}
                        </Box>
                      </Box>
                    ))}
                </Stack>
              </DialogContent>

              <Divider />

              <DialogActions sx={{ px: 3, py: 1.5, justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
                <Stack direction="row" spacing={1}>
                  <Button
                    color="inherit"
                    startIcon={<ContentCopyIcon fontSize="small" />}
                    onClick={() => handleCopyFullScript(detailRow)}
                  >
                    Sao chép toàn bộ
                  </Button>
                  <Button
                    color="secondary"
                    startIcon={
                      rowVoiceLoadingId === detailRow.id ? (
                        <CircularProgress size={14} color="inherit" />
                      ) : (
                        <RecordVoiceOverIcon fontSize="small" />
                      )
                    }
                    disabled={rowVoiceLoadingId === detailRow.id}
                    onClick={() => handleGenerateRowVoice(detailRow)}
                  >
                    Tạo thoại
                  </Button>
                </Stack>

                <Stack direction="row" spacing={1}>
                  <Button color="inherit" onClick={() => setDetailRow(null)}>
                    Đóng
                  </Button>
                  <Button
                    variant="contained"
                    startIcon={<EditOutlinedIcon fontSize="small" />}
                    onClick={() => {
                      const r = detailRow;
                      setDetailRow(null);
                      handleOpenEditDrawer(r);
                    }}
                  >
                    Chỉnh sửa
                  </Button>
                </Stack>
              </DialogActions>
            </>
          );
        })()}
      </Dialog>
    </Stack>
  );
}
