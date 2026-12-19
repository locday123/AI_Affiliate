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
  LinearProgress,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Stack,
  Switch,
  Tab,
  Tabs,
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
import RefreshIcon from "@mui/icons-material/Refresh";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";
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

const calcFluxSchnellNeurons = (steps = 4) => {
  const s = Math.min(Math.max(Math.round(Number(steps || 4)), 1), 4);
  return Math.round((19.2 + 4 * s * 9.6) * 10) / 10;
};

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
  audio_url: "",
  audio_public_id: "",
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
  const [imageBatchCount, setImageBatchCount] = useState(1);
  const [imageSteps, setImageSteps] = useState(4);
  const [imageAccountMode, setImageAccountMode] = useState("auto");
  const [cfAccounts, setCfAccounts] = useState([]);
  const [cfModalOpen, setCfModalOpen] = useState(false);
  const [cfSaving, setCfSaving] = useState(false);
  const [cfForm, setCfForm] = useState({
    label: "",
    account_id: "",
    api_token: "",
    priority: 10,
  });
  const [aiUsage, setAiUsage] = useState(null);
  const [cfUsage, setCfUsage] = useState(null);
  const [loadingAiUsage, setLoadingAiUsage] = useState(false);
  const [hasSecondaryCf, setHasSecondaryCf] = useState(true);
  const [imageGenProgress, setImageGenProgress] = useState("");
  const [videoImages, setVideoImages] = useState([]);
  const [loadingVideoImages, setLoadingVideoImages] = useState(false);
  const [selectedVideoImgIdx, setSelectedVideoImgIdx] = useState(0);
  const [newImageUrlInput, setNewImageUrlInput] = useState("");
  const [uploadingVideoImage, setUploadingVideoImage] = useState(false);
  const [detailImages, setDetailImages] = useState([]);
  const [drawerTab, setDrawerTab] = useState(0); // 0 = Cấu hình & Kịch bản, 1 = Ảnh cảnh quay
  const [lightboxIdx, setLightboxIdx] = useState(null);

  const [rowAudioMap, setRowAudioMap] = useState({});
  const [rowVoiceLoadingId, setRowVoiceLoadingId] = useState(null);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e) => {
      if (e.key === "Escape") setLightboxIdx(null);
      if (e.key === "ArrowLeft") {
        setLightboxIdx((cur) =>
          cur === null || videoImages.length === 0
            ? null
            : (cur - 1 + videoImages.length) % videoImages.length
        );
      }
      if (e.key === "ArrowRight") {
        setLightboxIdx((cur) =>
          cur === null || videoImages.length === 0
            ? null
            : (cur + 1) % videoImages.length
        );
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxIdx, videoImages.length]);

  const loadAiUsage = async (forceCheckHealth = false) => {
    setLoadingAiUsage(true);
    try {
      let secondaryEnabled = hasSecondaryCf;
      if (forceCheckHealth) {
        try {
          const h = await aiApi.health();
          if (typeof h?.data?.has_cf_ai_rest_token === "boolean") {
            secondaryEnabled = h.data.has_cf_ai_rest_token;
            setHasSecondaryCf(secondaryEnabled);
          }
        } catch (_) {}
      }
      const [cfRes, d1Res, accRes] = await Promise.allSettled([
        aiApi.getCfUsage(),
        d1Api.getAiUsageToday(secondaryEnabled),
        d1Api.listCfAccounts(),
      ]);
      if (cfRes.status === "fulfilled" && cfRes.value?.data) {
        setCfUsage(cfRes.value.data);
      }
      if (d1Res.status === "fulfilled" && d1Res.value?.data) {
        setAiUsage(d1Res.value.data);
      }
      if (accRes.status === "fulfilled" && Array.isArray(accRes.value?.data)) {
        setCfAccounts(accRes.value.data);
      }
    } catch (_) {
      // Bỏ qua lỗi tạm để không chặn giao diện studio
    } finally {
      setLoadingAiUsage(false);
    }
  };

  useEffect(() => {
    if (drawerOpen && drawerTab === 1) {
      loadAiUsage(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawerOpen, drawerTab]);

  const handleAddCfAccount = async () => {
    if (!cfForm.label.trim() || !cfForm.account_id.trim() || !cfForm.api_token.trim()) {
      notify("Vui lòng nhập đủ Tên gợi nhớ, Account ID và API Token", "warning");
      return;
    }
    setCfSaving(true);
    try {
      await d1Api.createCfAccount({
        label: cfForm.label.trim(),
        account_id: cfForm.account_id.trim(),
        api_token: cfForm.api_token.trim(),
        priority: Number(cfForm.priority || 10),
        is_active: 1,
      });
      setCfForm({ label: "", account_id: "", api_token: "", priority: 10 });
      notify("Đã lưu tài khoản Cloudflare (token đã mã hóa AES-GCM)!", "success");
      await loadAiUsage(true);
    } catch (err) {
      notify(err.message || "Lỗi thêm tài khoản Cloudflare", "error");
    } finally {
      setCfSaving(false);
    }
  };

  const handleToggleCfAccount = async (acc) => {
    try {
      await d1Api.updateCfAccount(acc.id, {
        is_active: Number(acc.is_active) === 1 ? 0 : 1,
      });
      await loadAiUsage(true);
    } catch (err) {
      notify(err.message || "Lỗi cập nhật trạng thái tài khoản", "error");
    }
  };

  const handleDeleteCfAccount = async (acc) => {
    try {
      await d1Api.deleteCfAccount(acc.id);
      if (imageAccountMode === `d1_${acc.id}`) {
        setImageAccountMode("auto");
      }
      notify(`Đã xóa tài khoản "${acc.label}"`, "info");
      await loadAiUsage(true);
    } catch (err) {
      notify(err.message || "Lỗi xóa tài khoản", "error");
    }
  };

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
    setDrawerTab(0);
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
      audio_url: row.audio_url || "",
      audio_public_id: row.audio_public_id || "",
    });
    setFormAudioUrl(rowAudioMap[row.id] || row.audio_url || "");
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
    setDrawerTab(0);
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
      const rawAudioUrl = res?.data?.audio_data_url || "";
      if (!rawAudioUrl) {
        throw new Error("Không nhận được dữ liệu audio từ ElevenLabs.");
      }

      let finalAudioUrl = rawAudioUrl;
      let finalPublicId = "";
      let savedCloud = false;

      try {
        const upRes = await d1Api.uploadAudioFromUrl(rawAudioUrl, "ai-affiliate/audios");
        if (upRes?.data?.url) {
          finalAudioUrl = upRes.data.url;
          finalPublicId = upRes.data.public_id || "";
          savedCloud = true;
        }
      } catch (uploadErr) {
        notify(
          `Đã tạo audio nhưng chưa lưu được lên Cloudinary (${uploadErr.message}).`,
          "warning"
        );
      }

      setFormAudioUrl(finalAudioUrl);
      if (savedCloud) {
        setForm((prev) => ({
          ...prev,
          audio_url: finalAudioUrl,
          audio_public_id: finalPublicId,
        }));
      }
      if (editingId && finalAudioUrl) {
        setRowAudioMap((prev) => ({ ...prev, [editingId]: finalAudioUrl }));
        if (savedCloud) {
          await d1Api
            .update("videos", editingId, {
              audio_url: finalAudioUrl,
              audio_public_id: finalPublicId || null,
            })
            .catch(() => {});
        }
      }

      notify(
        savedCloud
          ? `Đã tạo thoại ElevenLabs (${res?.data?.character_count || 0} ký tự) & lưu Cloudinary!`
          : `Đã tạo thoại ElevenLabs tạm (${res?.data?.character_count || 0} ký tự)!`,
        savedCloud ? "success" : "warning"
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
      const rawAudioUrl = res?.data?.audio_data_url || "";
      if (!rawAudioUrl) {
        throw new Error("Không nhận được dữ liệu audio từ ElevenLabs.");
      }

      let finalAudioUrl = rawAudioUrl;
      let finalPublicId = "";
      let savedCloud = false;

      try {
        const upRes = await d1Api.uploadAudioFromUrl(rawAudioUrl, "ai-affiliate/audios");
        if (upRes?.data?.url) {
          finalAudioUrl = upRes.data.url;
          finalPublicId = upRes.data.public_id || "";
          savedCloud = true;
          await d1Api.update("videos", row.id, {
            audio_url: finalAudioUrl,
            audio_public_id: finalPublicId || null,
          });
        }
      } catch (uploadErr) {
        notify(
          `Đã tạo audio nhưng chưa lưu được lên Cloudinary (${uploadErr.message}).`,
          "warning"
        );
      }

      setRowAudioMap((prev) => ({ ...prev, [row.id]: finalAudioUrl }));
      notify(
        savedCloud
          ? `Đã tạo thoại & lưu MP3 lên Cloudinary cho kịch bản #${row.id}!`
          : `Đã tạo thoại tạm cho kịch bản #${row.id}!`,
        savedCloud ? "success" : "warning"
      );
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

    const total = Math.min(Math.max(Number(imageBatchCount || 1), 1), 4);
    const angleHints = [
      "hero product shot, clean studio lighting",
      "close-up detail angle, crisp textures, shallow depth of field",
      "minimalist lifestyle flat-lay angle, soft natural daylight",
      "dynamic three-quarter commercial angle, subtle warm shadows",
    ];

    setGeneratingImage(true);
    let successCount = 0;
    let lastError = "";

    try {
      for (let i = 0; i < total; i++) {
        setImageGenProgress(total > 1 ? `${i + 1}/${total}` : "");
        const baseExtra = imageCustomPrompt.trim();
        const variedPrompt =
          total > 1
            ? [baseExtra, `Shot variation ${i + 1}: ${angleHints[i % angleHints.length]}`]
                .filter(Boolean)
                .join(". ")
            : baseExtra;

        try {
          const res = await aiApi.generateImage({
            product: prod,
            reference_image_url: selectedRefImageUrl || prod.thumbnail_url || "",
            prompt: chosenPrompt,
            custom_prompt: variedPrompt,
            aspect_ratio: imageAspectRatio,
            steps: imageSteps,
            account_mode: imageAccountMode,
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

          // Ghi log tài khoản phụ bị hết quota (nếu Worker vừa fallback sang binding chính)
          if (Array.isArray(generated?.exhausted_accounts)) {
            for (const acc of generated.exhausted_accounts) {
              try {
                await d1Api.logAiUsage({
                  account_label: acc,
                  model_id: generated?.model || "@cf/black-forest-labs/flux-1-schnell",
                  steps: generated?.steps || imageSteps,
                  neurons: 0,
                  status: "quota_exceeded",
                  video_id: editingId || null,
                  has_secondary: hasSecondaryCf,
                });
              } catch (_) {}
            }
          }

          // Ghi log số Neurons đã dùng cho lần tạo ảnh thành công
          try {
            const logRes = await d1Api.logAiUsage({
              account_label: generated?.account_label || generated?.provider || "main_binding",
              model_id: generated?.model || "@cf/black-forest-labs/flux-1-schnell",
              steps: generated?.steps || imageSteps,
              neurons: generated?.neurons_used || calcFluxSchnellNeurons(imageSteps),
              status: "success",
              video_id: editingId || null,
              has_secondary: hasSecondaryCf,
            });
            if (logRes?.data) setAiUsage(logRes.data);
          } catch (_) {}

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
              `Ảnh ${i + 1}/${total} tạo xong nhưng chưa lưu được lên Cloudinary (${uploadErr.message}).`,
              "warning"
            );
          }

          setVideoImages((prev) => {
            if (prev.some((it) => it.image_url === finalUrl)) return prev;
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
          successCount += 1;
        } catch (err) {
          lastError = err.message || "Lỗi gọi AI tạo ảnh";
          if (err?.error_code === 4006 && Array.isArray(err?.exhausted_accounts)) {
            for (const acc of err.exhausted_accounts) {
              try {
                const logRes = await d1Api.logAiUsage({
                  account_label: acc,
                  model_id: "@cf/black-forest-labs/flux-1-schnell",
                  steps: imageSteps,
                  neurons: 0,
                  status: "quota_exceeded",
                  video_id: editingId || null,
                  has_secondary: hasSecondaryCf,
                });
                if (logRes?.data) setAiUsage(logRes.data);
              } catch (_) {}
            }
          }
        }
      }

      if (successCount > 0) {
        notify(
          total > 1
            ? `Đã tạo thành công ${successCount}/${total} ảnh cảnh quay!`
            : "Đã tạo ảnh kịch bản bằng AI!",
          successCount === total ? "success" : "warning"
        );
      } else {
        notify(lastError || "Không tạo được ảnh nào", "error");
      }
    } finally {
      setGeneratingImage(false);
      setImageGenProgress("");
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
      audio_url: form.audio_url ? form.audio_url.trim() : null,
      audio_public_id: form.audio_public_id ? form.audio_public_id.trim() : null,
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
            const audioSrc = rowAudioMap[row.id] || row.audio_url || "";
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

      {/* Slide-over Studio Drawer — Mẫu 2 (2 Tabs) */}
      <Drawer
        anchor="right"
        open={drawerOpen}
        onClose={() => !submitting && setDrawerOpen(false)}
        PaperProps={{
          sx: {
            width: { xs: "100vw", md: "92vw", lg: 1240 },
            maxWidth: "100vw",
            backgroundImage: "none",
            display: "flex",
            flexDirection: "column",
          },
        }}
      >
        {/* Drawer Header with 2-Tab Switcher */}
        <Box
          sx={{
            px: { xs: 1.5, sm: 3 },
            pt: { xs: "calc(12px + env(safe-area-inset-top))", md: 1.75 },
            pb: 1.5,
            borderBottom: "1px solid",
            borderColor: "divider",
          }}
        >
          <Stack
            direction={{ xs: "column", md: "row" }}
            justifyContent="space-between"
            alignItems={{ xs: "stretch", md: "center" }}
            spacing={1.25}
          >
            <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="subtitle1" fontWeight={700}>
                  {editingId ? `Chỉnh sửa Kịch bản #${editingId}` : "Tạo Kịch bản / Video mới"}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: { xs: "none", sm: "block" } }}>
                  Chuyển giữa 2 tab để soạn kịch bản và quản lý bộ ảnh cảnh quay rộng rãi.
                </Typography>
              </Box>
              <IconButton
                size="small"
                onClick={() => setDrawerOpen(false)}
                disabled={submitting}
                aria-label="Đóng"
                sx={{ display: { xs: "inline-flex", md: "none" }, border: 1, borderColor: "divider" }}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </Stack>

            <Tabs
              value={drawerTab}
              onChange={(_, val) => setDrawerTab(val)}
              variant="fullWidth"
              sx={{
                minHeight: 38,
                width: { xs: "100%", md: "auto" },
                bgcolor: "background.default",
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
                p: 0.5,
                "& .MuiTabs-indicator": { display: "none" },
                "& .MuiTab-root": {
                  minHeight: 30,
                  py: 0.5,
                  px: { xs: 1, sm: 2 },
                  borderRadius: 1.5,
                  fontSize: { xs: "0.73rem", sm: "0.78rem" },
                  fontWeight: 600,
                  textTransform: "none",
                  whiteSpace: "nowrap",
                  "&.Mui-selected": {
                    bgcolor: "primary.main",
                    color: "primary.contrastText",
                  },
                },
              }}
            >
              <Tab label="1. Cấu hình & Kịch bản" />
              <Tab label={`2. Ảnh cảnh quay (${videoImages.length})`} />
            </Tabs>

            <IconButton
              size="small"
              onClick={() => setDrawerOpen(false)}
              disabled={submitting}
              sx={{ display: { xs: "none", md: "inline-flex" } }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
        </Box>

        {/* Drawer Body */}
        <Box
          component="form"
          id="video-studio-form"
          onSubmit={handleSubmit}
          sx={{ flex: 1, overflowY: "auto", p: { xs: 2, sm: 3 }, bgcolor: "background.default" }}
        >
          {/* TAB 1: CONFIG & SCRIPT */}
          {drawerTab === 0 && (
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", lg: "1fr 1.25fr" },
                gap: 2.5,
                alignItems: "start",
              }}
            >
              <Paper variant="outlined" sx={{ p: 2.25, borderRadius: 2 }}>
                <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 2 }}>
                  Cấu hình &amp; Ngữ cảnh AI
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

                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                      gap: 1.5,
                    }}
                  >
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
                  </Box>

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

              <Paper variant="outlined" sx={{ p: 2.25, borderRadius: 2 }}>
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  justifyContent="space-between"
                  alignItems={{ xs: "flex-start", sm: "center" }}
                  spacing={1}
                  sx={{ mb: 2 }}
                >
                  <Box>
                    <Typography variant="subtitle2" fontWeight={700}>
                      Kịch bản thoại &amp; Ghi chú
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {formatCharCount(
                        (form.hook_text || "").length +
                          (form.script_body || "").length +
                          (form.cta_text || "").length
                      )}
                    </Typography>
                  </Box>

                  <Stack direction="row" spacing={1}>
                    <Button
                      size="small"
                      variant="outlined"
                      color="secondary"
                      startIcon={
                        generatingScript ? (
                          <CircularProgress size={14} color="inherit" />
                        ) : (
                          <AutoAwesomeIcon fontSize="small" />
                        )
                      }
                      disabled={!form.product_id || generatingScript}
                      onClick={handleAiGenerateScript}
                      sx={{ whiteSpace: "nowrap" }}
                    >
                      {generatingScript ? "Đang viết..." : "AI viết kịch bản"}
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={
                        generatingFormVoice ? (
                          <CircularProgress size={14} color="inherit" />
                        ) : (
                          <RecordVoiceOverIcon fontSize="small" />
                        )
                      }
                      disabled={generatingFormVoice}
                      onClick={handleGenerateFormVoice}
                      sx={{ whiteSpace: "nowrap" }}
                    >
                      {generatingFormVoice ? "Đang tạo..." : "Tạo thoại"}
                    </Button>
                  </Stack>
                </Stack>

                <Stack spacing={1.75}>
                  <TextField
                    size="small"
                    label="Hook (3s đầu)"
                    value={form.hook_text}
                    onChange={(e) => setForm((prev) => ({ ...prev, hook_text: e.target.value }))}
                    multiline
                    minRows={2}
                    maxRows={5}
                    fullWidth
                  />

                  <TextField
                    size="small"
                    label="Script Body"
                    value={form.script_body}
                    onChange={(e) => setForm((prev) => ({ ...prev, script_body: e.target.value }))}
                    multiline
                    minRows={7}
                    maxRows={16}
                    fullWidth
                  />

                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                      gap: 1.5,
                    }}
                  >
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
                      label="Ghi chú cảnh quay (không gửi TTS)"
                      value={form.script_notes}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, script_notes: e.target.value }))
                      }
                      multiline
                      minRows={2}
                      maxRows={5}
                      fullWidth
                    />
                  </Box>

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
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block", mb: 0.5 }}
                      >
                        Bản nghe thử ElevenLabs:
                      </Typography>
                      <audio controls src={formAudioUrl} style={{ width: "100%", height: 34 }} />
                    </Box>
                  )}
                </Stack>
              </Paper>
            </Box>
          )}

          {/* TAB 2: STORYBOARD / MULTI-IMAGE STUDIO */}
          {drawerTab === 1 && (
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", lg: "320px 1fr" },
                gap: 2.5,
                alignItems: "start",
              }}
            >
              {/* Left Sidebar: AI Generator & Upload Controls */}
              <Paper variant="outlined" sx={{ p: 2.25, borderRadius: 2 }}>
                <Stack spacing={1.75}>
                  <Box>
                    <Typography variant="subtitle2" fontWeight={700}>
                      Tạo ảnh AI &amp; Thêm cảnh
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Cloudflare Workers AI · {(
                        cfAccounts.filter((a) => Number(a.is_active) === 1).length * 10000
                      ).toLocaleString("vi-VN")} Neurons/ngày
                    </Typography>
                  </Box>

                  {/* Quota Tracker Card */}
                  <Paper
                    variant="outlined"
                    sx={{
                      p: 1.25,
                      borderRadius: 1.5,
                      bgcolor: "rgba(255,255,255,0.02)",
                    }}
                  >
                    <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.5}>
                      <Stack direction="row" spacing={0.75} alignItems="center">
                        <Typography variant="caption" fontWeight={700}>
                          Quota hôm nay
                        </Typography>
                        <Chip
                          size="small"
                          label={cfUsage?.any_ok ? "Cloudflare API" : "D1 tự đếm"}
                          color={cfUsage?.any_ok ? "info" : "default"}
                          variant="outlined"
                          sx={{ height: 17, fontSize: 9.5 }}
                        />
                      </Stack>
                      <Stack direction="row" spacing={0.5} alignItems="center">
                        <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10 }}>
                          Reset 07:00
                        </Typography>
                        <Tooltip title="Quản lý danh sách tài khoản Cloudflare">
                          <IconButton
                            size="small"
                            onClick={() => setCfModalOpen(true)}
                            sx={{ p: 0.25 }}
                          >
                            <SettingsOutlinedIcon sx={{ fontSize: 14 }} />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Làm mới quota">
                          <span>
                            <IconButton
                              size="small"
                              onClick={() => loadAiUsage(true)}
                              disabled={loadingAiUsage}
                              sx={{ p: 0.25 }}
                            >
                              {loadingAiUsage ? (
                                <CircularProgress size={12} />
                              ) : (
                                <RefreshIcon sx={{ fontSize: 14 }} />
                              )}
                            </IconButton>
                          </span>
                        </Tooltip>
                      </Stack>
                    </Stack>

                    {(() => {
                      const pickAccount = (label, fallbackName) => {
                        const cfAcc = cfUsage?.accounts?.[label];
                        const d1Acc = aiUsage?.accounts?.[label];
                        const rawName = (d1Acc?.display_name || "").trim();
                        const isBareId = /^d1_\d+$/i.test(rawName);
                        if (cfAcc?.ok) {
                          return {
                            account_label: label,
                            display_name: fallbackName || cfAcc.display_name,
                            used_neurons: Number(cfAcc.used_neurons || 0),
                            remaining_neurons: Number(cfAcc.remaining_neurons ?? 10000),
                            daily_limit: Number(cfAcc.daily_limit || 10000),
                            count_label: `${cfAcc.requests_count || 0} req`,
                            exhausted: Boolean(cfAcc.exhausted || d1Acc?.exhausted),
                            source: "CF",
                            error: null,
                          };
                        }
                        if (d1Acc) {
                          return {
                            account_label: label,
                            display_name: fallbackName || (isBareId ? label.toUpperCase() : rawName),
                            used_neurons: Number(d1Acc.used_neurons || 0),
                            remaining_neurons: Number(d1Acc.remaining_neurons ?? 10000),
                            daily_limit: Number(d1Acc.daily_limit || 10000),
                            count_label: `${d1Acc.images_count || 0} ảnh`,
                            exhausted: Boolean(d1Acc.exhausted),
                            source: "D1",
                            error: cfAcc?.error || null,
                          };
                        }
                        return {
                          account_label: label,
                          display_name: fallbackName || label.toUpperCase(),
                          used_neurons: 0,
                          remaining_neurons: 10000,
                          daily_limit: 10000,
                          count_label: "0 ảnh",
                          exhausted: false,
                          source: "D1",
                          error: cfAcc?.error || null,
                        };
                      };

                      const activeD1Accounts = cfAccounts.filter((a) => Number(a.is_active) === 1);
                      const dynamicLabels = activeD1Accounts.map((a) => [`d1_${a.id}`, a.label]);
                      const mergedAccounts = dynamicLabels
                        .map(([lbl, name]) => pickAccount(lbl, name))
                        .filter(Boolean);

                      const totalLimit = activeD1Accounts.length * 10000;
                      const totalUsed = Math.round(mergedAccounts.reduce((acc, a) => acc + a.used_neurons, 0) * 10) / 10;
                      const totalRemaining = Math.round(mergedAccounts.reduce((acc, a) => acc + (a.exhausted ? 0 : a.remaining_neurons), 0) * 10) / 10;
                      const pct = Math.min(100, Math.round((totalUsed / Math.max(totalLimit, 1)) * 100));

                      return (
                        <Stack spacing={0.75}>
                          <Stack direction="row" justifyContent="space-between" alignItems="baseline">
                            <Typography variant="caption" color="text.secondary">
                              Đã dùng{" "}
                              <Box component="span" sx={{ color: "text.primary", fontWeight: 700 }}>
                                {totalUsed.toLocaleString("vi-VN")}
                              </Box>
                              /{totalLimit.toLocaleString("vi-VN")}
                            </Typography>
                            <Typography variant="caption" color={totalRemaining <= 500 ? "error.main" : "success.main"} fontWeight={700}>
                              Còn {totalRemaining.toLocaleString("vi-VN")}
                            </Typography>
                          </Stack>
                          <LinearProgress
                            variant="determinate"
                            value={pct}
                            color={pct >= 90 ? "error" : pct >= 65 ? "warning" : "primary"}
                            sx={{ height: 6, borderRadius: 3 }}
                          />
                          {mergedAccounts.length > 0 ? (
                            <Stack spacing={0.5} pt={0.25}>
                              {mergedAccounts.map((acc) => (
                                <Box key={acc.account_label}>
                                  <Stack
                                    direction="row"
                                    justifyContent="space-between"
                                    alignItems="center"
                                  >
                                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: 11 }}>
                                      {acc.display_name} [{acc.source}]: {acc.used_neurons.toLocaleString("vi-VN")} ({acc.count_label})
                                    </Typography>
                                    <Chip
                                      size="small"
                                      label={acc.exhausted ? "Hết quota" : "Còn"}
                                      color={acc.exhausted ? "error" : "success"}
                                      variant="outlined"
                                      sx={{ height: 18, fontSize: 10 }}
                                    />
                                  </Stack>
                                  {acc.error && (
                                    <Typography variant="caption" color="warning.main" sx={{ fontSize: 10, display: "block" }}>
                                      CF API: {acc.error}
                                    </Typography>
                                  )}
                                </Box>
                              ))}
                            </Stack>
                          ) : (
                            <Typography variant="caption" color="text.secondary" sx={{ fontSize: 11 }}>
                              Chưa có tài khoản Cloudflare nào đang bật. Bấm ⚙ để thêm.
                            </Typography>
                          )}
                        </Stack>
                      );
                    })()}
                  </Paper>

                  <Box>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ display: "block", mb: 0.75 }}
                    >
                      Ảnh gốc sản phẩm tham chiếu{loadingProductImages ? " (đang tải...)" : ""}:
                    </Typography>
                    {!form.product_id ? (
                      <Typography variant="caption" color="text.secondary">
                        Chọn sản phẩm ở Tab 1 để tải ảnh mẫu.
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
                                width: 52,
                                height: 52,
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

                  <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1.25 }}>
                    <FormControl size="small" fullWidth>
                      <InputLabel id="drawer-img-ratio-label">Tỉ lệ ảnh</InputLabel>
                      <Select
                        labelId="drawer-img-ratio-label"
                        label="Tỉ lệ ảnh"
                        value={imageAspectRatio}
                        onChange={(e) => setImageAspectRatio(e.target.value)}
                      >
                        <MenuItem value="9:16">9:16 (Dọc)</MenuItem>
                        <MenuItem value="1:1">1:1 (Vuông)</MenuItem>
                        <MenuItem value="4:5">4:5 (Feed)</MenuItem>
                        <MenuItem value="16:9">16:9 (Ngang)</MenuItem>
                      </Select>
                    </FormControl>

                    <FormControl size="small" fullWidth>
                      <InputLabel id="drawer-img-batch-label">Số lượng</InputLabel>
                      <Select
                        labelId="drawer-img-batch-label"
                        label="Số lượng"
                        value={imageBatchCount}
                        disabled={generatingImage}
                        onChange={(e) => setImageBatchCount(Number(e.target.value))}
                      >
                        <MenuItem value={1}>1 ảnh</MenuItem>
                        <MenuItem value={2}>2 ảnh</MenuItem>
                        <MenuItem value={3}>3 ảnh</MenuItem>
                        <MenuItem value={4}>4 ảnh</MenuItem>
                      </Select>
                    </FormControl>
                  </Box>

                  <FormControl size="small" fullWidth>
                    <InputLabel id="drawer-img-account-label">Tài khoản chạy AI</InputLabel>
                    <Select
                      labelId="drawer-img-account-label"
                      label="Tài khoản chạy AI"
                      value={imageAccountMode}
                      disabled={generatingImage}
                      onChange={(e) => setImageAccountMode(e.target.value)}
                    >
                      <MenuItem value="auto">Tự động</MenuItem>
                      {cfAccounts
                        .filter((a) => Number(a.is_active) === 1)
                        .map((a) => (
                          <MenuItem key={`d1_${a.id}`} value={`d1_${a.id}`}>
                            {a.label} ({a.token_hint})
                          </MenuItem>
                        ))}

                    </Select>
                  </FormControl>

                  <FormControl size="small" fullWidth>
                    <InputLabel id="drawer-img-steps-label">Chất lượng (steps)</InputLabel>
                    <Select
                      labelId="drawer-img-steps-label"
                      label="Chất lượng (steps)"
                      value={imageSteps}
                      disabled={generatingImage}
                      onChange={(e) => setImageSteps(Number(e.target.value))}
                    >
                      <MenuItem value={4}>Steps 4 — Nét nhất (~172.8 / ảnh)</MenuItem>
                      <MenuItem value={3}>Steps 3 — Cân bằng (~134.4 / ảnh)</MenuItem>
                      <MenuItem value={2}>Steps 2 — Tiết kiệm (~96 / ảnh)</MenuItem>
                      <MenuItem value={1}>Steps 1 — Nháp nhanh (~57.6 / ảnh)</MenuItem>
                    </Select>
                  </FormControl>
                  <Typography variant="caption" color="text.secondary" sx={{ mt: -1, fontSize: 11 }}>
                    Ước tính đợt này: ~{(calcFluxSchnellNeurons(imageSteps) * imageBatchCount).toLocaleString("vi-VN")} Neurons ({imageBatchCount} ảnh × {calcFluxSchnellNeurons(imageSteps)})
                  </Typography>

                  <TextField
                    size="small"
                    label="Mô tả bối cảnh thêm (tùy chọn)"
                    placeholder="VD: Bàn gỗ tối giản, ánh sáng studio dịu..."
                    value={imageCustomPrompt}
                    onChange={(e) => setImageCustomPrompt(e.target.value)}
                    multiline
                    minRows={2}
                    fullWidth
                  />

                  <Button
                    variant="contained"
                    color="secondary"
                    fullWidth
                    startIcon={
                      generatingImage ? (
                        <CircularProgress size={16} color="inherit" />
                      ) : (
                        <AutoAwesomeIcon fontSize="small" />
                      )
                    }
                    disabled={!form.product_id || generatingImage}
                    onClick={handleAiGenerateImage}
                    sx={{ py: 1, whiteSpace: "nowrap" }}
                  >
                    {generatingImage
                      ? `Đang tạo ${imageGenProgress || "..."}`
                      : `Tạo ${imageBatchCount} ảnh AI ngay`}
                  </Button>

                  <Divider />

                  <Button
                    component="label"
                    variant="outlined"
                    fullWidth
                    startIcon={
                      uploadingVideoImage ? (
                        <CircularProgress size={15} color="inherit" />
                      ) : (
                        <UploadFileOutlinedIcon fontSize="small" />
                      )
                    }
                    disabled={uploadingVideoImage}
                    sx={{ whiteSpace: "nowrap" }}
                  >
                    {uploadingVideoImage ? "Đang tải lên..." : "Tải nhiều ảnh từ máy"}
                    <input
                      type="file"
                      hidden
                      multiple
                      accept="image/*"
                      onChange={handleUploadVideoImages}
                    />
                  </Button>

                  <Stack direction="row" spacing={1}>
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
                      variant="outlined"
                      onClick={handleAddImageUrl}
                      disabled={!newImageUrlInput.trim()}
                      sx={{ whiteSpace: "nowrap", flexShrink: 0 }}
                    >
                      Thêm
                    </Button>
                  </Stack>
                </Stack>
              </Paper>

              {/* Right Storyboard Grid */}
              <Paper variant="outlined" sx={{ p: 2.25, borderRadius: 2 }}>
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  sx={{ mb: 2 }}
                >
                  <Box>
                    <Typography variant="subtitle2" fontWeight={700}>
                      Danh sách cảnh quay ({videoImages.length} ảnh)
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Bấm vào ảnh để phóng to · Dùng ← → đổi thứ tự · ★ Đặt làm ảnh bìa
                    </Typography>
                  </Box>
                  {videoImages.length > 0 && (
                    <Button
                      size="small"
                      color="inherit"
                      onClick={() => {
                        setVideoImages([]);
                        setSelectedVideoImgIdx(0);
                        setForm((f) => ({ ...f, thumbnail_url: "" }));
                      }}
                    >
                      Xóa tất cả
                    </Button>
                  )}
                </Stack>

                {loadingVideoImages ? (
                  <Box sx={{ py: 8, textAlign: "center" }}>
                    <CircularProgress size={28} />
                  </Box>
                ) : videoImages.length === 0 ? (
                  <Box
                    sx={{
                      py: 8,
                      px: 2,
                      textAlign: "center",
                      border: "1px dashed",
                      borderColor: "divider",
                      borderRadius: 2,
                      bgcolor: "background.default",
                    }}
                  >
                    <ImageOutlinedIcon sx={{ fontSize: 40, opacity: 0.4, mb: 1 }} />
                    <Typography variant="body2" color="text.secondary">
                      Chưa có ảnh cảnh quay nào.
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Chọn sản phẩm và bấm &ldquo;Tạo ảnh AI&rdquo; ở cột trái hoặc tải ảnh từ máy.
                    </Typography>
                  </Box>
                ) : (
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(175px, 1fr))",
                      gap: 1.75,
                    }}
                  >
                    {videoImages.map((img, idx) => (
                      <Box
                        key={`${img.image_url}-${idx}`}
                        sx={{
                          border: "1px solid",
                          borderColor: "divider",
                          borderRadius: 2,
                          overflow: "hidden",
                          bgcolor: "background.default",
                          display: "flex",
                          flexDirection: "column",
                          transition: "border-color 0.15s ease",
                          "&:hover": { borderColor: "primary.main" },
                        }}
                      >
                        <Box
                          onClick={() => setLightboxIdx(idx)}
                          sx={{
                            position: "relative",
                            aspectRatio: "9 / 12",
                            cursor: "zoom-in",
                            overflow: "hidden",
                            bgcolor: "#090d14",
                          }}
                        >
                          <Box
                            component="img"
                            src={img.image_url}
                            alt={img.scene_label || `Cảnh ${idx + 1}`}
                            sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                          />
                          <Chip
                            size="small"
                            label={idx === 0 ? "★ Bìa" : `#${idx + 1}`}
                            color={idx === 0 ? "warning" : "default"}
                            sx={{
                              position: "absolute",
                              top: 8,
                              left: 8,
                              height: 21,
                              fontSize: "0.68rem",
                              fontWeight: 700,
                              bgcolor: idx === 0 ? undefined : "rgba(0,0,0,0.72)",
                              color: idx === 0 ? undefined : "#fff",
                            }}
                          />
                        </Box>

                        <Box sx={{ p: 1, display: "flex", flexDirection: "column", gap: 0.75 }}>
                          <TextField
                            size="small"
                            variant="standard"
                            value={img.scene_label || ""}
                            placeholder={`Cảnh ${idx + 1}`}
                            onChange={(e) => handleUpdateSceneLabel(idx, e.target.value)}
                            InputProps={{
                              disableUnderline: true,
                              sx: { fontSize: "0.78rem", fontWeight: 600, px: 0.5 },
                            }}
                          />

                          <Stack direction="row" justifyContent="space-between" alignItems="center">
                            <Stack direction="row" spacing={0.25}>
                              <Tooltip title="Đưa sang trái">
                                <span>
                                  <IconButton
                                    size="small"
                                    disabled={idx === 0}
                                    onClick={() => handleMoveVideoImage(idx, -1)}
                                  >
                                    <ArrowBackIcon sx={{ fontSize: 15 }} />
                                  </IconButton>
                                </span>
                              </Tooltip>
                              <Tooltip title="Đưa sang phải">
                                <span>
                                  <IconButton
                                    size="small"
                                    disabled={idx >= videoImages.length - 1}
                                    onClick={() => handleMoveVideoImage(idx, 1)}
                                  >
                                    <ArrowForwardIcon sx={{ fontSize: 15 }} />
                                  </IconButton>
                                </span>
                              </Tooltip>
                              {idx > 0 && (
                                <Tooltip title="Đặt làm ảnh bìa">
                                  <IconButton
                                    size="small"
                                    color="warning"
                                    onClick={() => handleSetCoverVideoImage(idx)}
                                  >
                                    <StarOutlineIcon sx={{ fontSize: 16 }} />
                                  </IconButton>
                                </Tooltip>
                              )}
                            </Stack>

                            <Tooltip title="Xóa cảnh">
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => handleRemoveVideoImage(idx)}
                              >
                                <DeleteOutlineIcon sx={{ fontSize: 16 }} />
                              </IconButton>
                            </Tooltip>
                          </Stack>
                        </Box>
                      </Box>
                    ))}
                  </Box>
                )}
              </Paper>
            </Box>
          )}
        </Box>

        {/* Sticky Drawer Footer */}
        <Stack
          direction={{ xs: "column", sm: "row" }}
          justifyContent="space-between"
          alignItems={{ xs: "stretch", sm: "center" }}
          spacing={1}
          sx={{
            px: { xs: 1.5, sm: 3 },
            pt: 1.5,
            pb: { xs: "calc(12px + env(safe-area-inset-bottom))", sm: 1.75 },
            borderTop: "1px solid",
            borderColor: "divider",
          }}
        >
          <Typography variant="caption" color="text.secondary" noWrap>
            {videoImages.length > 0
              ? `${videoImages.length} cảnh quay · Ảnh #1 (${
                  videoImages[0].scene_label || "Cảnh 1"
                }) làm ảnh bìa`
              : "Chưa có ảnh cảnh quay nào"}
          </Typography>
          <Stack direction="row" spacing={1} justifyContent={{ xs: "flex-end", sm: "flex-start" }}>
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
        </Stack>
      </Drawer>

      {/* Lightbox Preview Modal for Storyboard Images */}
      <Dialog
        open={lightboxIdx !== null && Boolean(videoImages[lightboxIdx])}
        onClose={() => setLightboxIdx(null)}
        maxWidth="sm"
        fullWidth
        PaperProps={{ sx: { borderRadius: 2.5, backgroundImage: "none" } }}
      >
        {lightboxIdx !== null && videoImages[lightboxIdx] && (
          <>
            <DialogTitle sx={{ py: 1.5 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="subtitle2" fontWeight={700}>
                  {videoImages[lightboxIdx].scene_label || `Cảnh ${lightboxIdx + 1}`}
                </Typography>
                <IconButton size="small" onClick={() => setLightboxIdx(null)}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Stack>
            </DialogTitle>
            <Divider />
            <DialogContent sx={{ p: 2, textAlign: "center", bgcolor: "#090d14" }}>
              <Box
                component="img"
                src={videoImages[lightboxIdx].image_url}
                alt={videoImages[lightboxIdx].scene_label || "Cảnh quay"}
                sx={{
                  maxWidth: "100%",
                  maxHeight: "68vh",
                  borderRadius: 1.5,
                  objectFit: "contain",
                }}
              />
            </DialogContent>
            <Divider />
            <DialogActions sx={{ px: 2.5, py: 1.25, justifyContent: "space-between" }}>
              <Button
                size="small"
                startIcon={<ArrowBackIcon fontSize="small" />}
                disabled={videoImages.length <= 1}
                onClick={() =>
                  setLightboxIdx((lightboxIdx - 1 + videoImages.length) % videoImages.length)
                }
              >
                Trước
              </Button>
              <Typography variant="caption" color="text.secondary">
                {lightboxIdx + 1} / {videoImages.length}
              </Typography>
              <Button
                size="small"
                endIcon={<ArrowForwardIcon fontSize="small" />}
                disabled={videoImages.length <= 1}
                onClick={() => setLightboxIdx((lightboxIdx + 1) % videoImages.length)}
              >
                Sau
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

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
          const audioSrc = rowAudioMap[detailRow.id] || detailRow.audio_url || "";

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

      {/* DIALOG QUẢN LÝ NHIỀU TÀI KHOẢN CLOUDFLARE (D1 + MÃ HÓA AES-GCM) */}
      <Dialog
        open={cfModalOpen}
        onClose={() => setCfModalOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", pb: 1 }}>
          <Typography variant="subtitle1" fontWeight={700}>
            Quản lý tài khoản Cloudflare (D1)
          </Typography>
          <IconButton size="small" onClick={() => setCfModalOpen(false)}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography variant="caption" color="text.secondary">
              Token được mã hóa <strong>AES-GCM</strong> bằng secret <code>CF_TOKEN_ENCRYPTION_KEY</code> trước khi lưu vào D1 và không bao giờ trả bản rõ về trình duyệt.
            </Typography>

            <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2 }}>
              <Typography variant="caption" fontWeight={700} sx={{ display: "block", mb: 1.25 }}>
                Thêm tài khoản mới
              </Typography>
              <Stack spacing={1.25}>
                <Box sx={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 1 }}>
                  <TextField
                    size="small"
                    label="Tên gợi nhớ"
                    placeholder="VD: TK Phụ 2"
                    value={cfForm.label}
                    onChange={(e) => setCfForm((p) => ({ ...p, label: e.target.value }))}
                    fullWidth
                  />
                  <TextField
                    size="small"
                    type="number"
                    label="Ưu tiên"
                    value={cfForm.priority}
                    onChange={(e) => setCfForm((p) => ({ ...p, priority: e.target.value }))}
                    fullWidth
                  />
                </Box>
                <TextField
                  size="small"
                  label="Account ID (32 ký tự)"
                  value={cfForm.account_id}
                  onChange={(e) => setCfForm((p) => ({ ...p, account_id: e.target.value }))}
                  fullWidth
                />
                <TextField
                  size="small"
                  type="password"
                  label="API Token (Workers AI + Account Analytics: Read)"
                  value={cfForm.api_token}
                  onChange={(e) => setCfForm((p) => ({ ...p, api_token: e.target.value }))}
                  fullWidth
                />
                <Button
                  variant="contained"
                  size="small"
                  startIcon={cfSaving ? <CircularProgress size={14} color="inherit" /> : <AddIcon />}
                  disabled={cfSaving}
                  onClick={handleAddCfAccount}
                  sx={{ alignSelf: "flex-end" }}
                >
                  {cfSaving ? "Đang lưu..." : "Thêm tài khoản"}
                </Button>
              </Stack>
            </Paper>

            <Divider />

            <Stack spacing={1}>
              <Typography variant="caption" fontWeight={700}>
                Danh sách đã lưu ({cfAccounts.length})
              </Typography>
              {cfAccounts.length === 0 ? (
                <Typography variant="caption" color="text.secondary">
                  Chưa có tài khoản nào trong D1. Hãy thêm tài khoản ở form bên trên để bắt đầu tạo ảnh AI.
                </Typography>
              ) : (
                cfAccounts.map((acc) => (
                  <Paper
                    key={acc.id}
                    variant="outlined"
                    sx={{ p: 1.25, borderRadius: 1.5, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Stack direction="row" spacing={0.75} alignItems="center">
                        <Typography variant="body2" fontWeight={700} noWrap>
                          {acc.label}
                        </Typography>
                        <Chip size="small" label={`Ưu tiên ${acc.priority}`} sx={{ height: 18, fontSize: 10 }} />
                      </Stack>
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block" }} noWrap>
                        ID: {acc.account_id.slice(0, 6)}...{acc.account_id.slice(-6)} · Token: {acc.token_hint}
                      </Typography>
                    </Box>
                    <Stack direction="row" spacing={0.5} alignItems="center" flexShrink={0}>
                      <Switch
                        size="small"
                        checked={Number(acc.is_active) === 1}
                        onChange={() => handleToggleCfAccount(acc)}
                      />
                      <Tooltip title="Xóa tài khoản">
                        <IconButton size="small" color="error" onClick={() => handleDeleteCfAccount(acc)}>
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </Paper>
                ))
              )}
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCfModalOpen(false)}>Đóng</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
