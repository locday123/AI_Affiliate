import React, { useEffect, useMemo, useState } from "react";
import {
  Avatar,
  Box,
  CircularProgress,
  Button,
  Card,
  CardContent,
  Chip,
  FormControlLabel,
  IconButton,
  Checkbox,
  FormControl,
  InputLabel,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  TextareaAutosize,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import SaveIcon from "@mui/icons-material/Save";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import RecordVoiceOverIcon from "@mui/icons-material/RecordVoiceOver";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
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
  model_name: "",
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
  auto24hConfig,
  onSaveAuto24hConfig,
  onFetchProductHashtags,
  onCreate,
  onDelete,
  onRunDueNow,
  onNotify,
}) {
  const [form, setForm] = useState(INITIAL_FORM);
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
  const [rowAudioMap, setRowAudioMap] = useState({});
  const [rowVoiceLoadingId, setRowVoiceLoadingId] = useState(null);
  const [expandedRowIds, setExpandedRowIds] = useState({});

  const toggleExpandRow = (id) => {
    setExpandedRowIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const formatCompactText = (val) => String(val || "").replace(/\s+/g, " ").trim();
  const formatCharCount = (n) => `${Number(n || 0).toLocaleString("vi-VN")} ký tự`;
  const handleCopyScriptPart = async (label, val) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      notify(`Đã sao chép ${label}`, "success");
    } catch (_) {
      // ignore clipboard errors
    }
  };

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
      prompt_id: auto24hConfig.prompt_id ? String(auto24hConfig.prompt_id) : "",
      model_name: auto24hConfig.model_name || "",
    });
  }, [auto24hConfig]);

  const productMap = useMemo(() => {
    const map = new Map();
    products.forEach((p) => {
      map.set(Number(p.id), p);
    });
    return map;
  }, [products]);

  const activePrompts = useMemo(() => {
    return (Array.isArray(prompts) ? prompts : []).filter(
      (pr) => Number(pr.is_active ?? 1) === 1
    );
  }, [prompts]);

  const promptById = useMemo(() => {
    const map = new Map();
    (Array.isArray(prompts) ? prompts : []).forEach((pr) => {
      map.set(Number(pr.id), pr);
    });
    return map;
  }, [prompts]);

  const notify = (msg, severity = "success") => {
    if (typeof onNotify === "function") {
      onNotify(msg, severity);
    }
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
    if (!productIdValue) {
      setProductImages([]);
      setSelectedRefImageUrl("");
      return;
    }

    // Tự tải bộ ảnh sản phẩm để chọn làm ảnh tham chiếu cho AI tạo ảnh kịch bản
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
      .catch(() => {
        // Giữ thumbnail_url làm fallback nếu không lấy được gallery
      })
      .finally(() => setLoadingProductImages(false));

    if (!onFetchProductHashtags) return;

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

    if (!selectedRefImageUrl && !chosenPrompt && !imageCustomPrompt.trim() && !form.hook_text.trim()) {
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

      // Lưu ảnh kết quả lên Cloudinary để có link bền vững khi lưu kịch bản vào D1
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

      setForm((prev) => ({ ...prev, thumbnail_url: finalUrl }));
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.product_id) return;

    const normalizedStatus =
      form.scheduled_at && form.status === "draft" ? "scheduled" : form.status;

    const firstPromptId =
      selectedPromptIds.length > 0 ? Number(selectedPromptIds[0]) : null;

    await onCreate({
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
      thumbnail_url: form.thumbnail_url.trim() || null,
    });
    setForm(INITIAL_FORM);
    setFormAudioUrl("");
    setProductImages([]);
    setSelectedRefImageUrl("");
    setImageCustomPrompt("");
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
        prompt_id: cfgForm.prompt_id ? Number(cfgForm.prompt_id) : null,
        model_name: String(cfgForm.model_name || "").trim(),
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
              <TextField name="video_s_l_ng_ng_y_1"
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

              <TextField name="video_danh_s_ch_khung_gi_hh_mm_2"
                size="small"
                label="Danh sách khung giờ (HH:mm, cách nhau dấu phẩy)"
                value={cfgForm.slots_text}
                onChange={(e) =>
                  setCfgForm((prev) => ({ ...prev, slots_text: e.target.value }))
                }
                fullWidth
              />

              <TextField name="video_gi_n_c_ch_t_i_thi_u_ph_t_3"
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

              <TextField
                select
                size="small"
                label="Prompt AI mặc định"
                value={cfgForm.prompt_id}
                onChange={(e) =>
                  setCfgForm((prev) => ({
                    ...prev,
                    prompt_id: e.target.value,
                  }))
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

        

              <Stack direction="row" spacing={1} alignItems="center">
                <Button
                  type="submit"
                  variant="contained"
                  startIcon={<SaveIcon fontSize="small" />}
                  disabled={savingConfig}
                  sx={{ height: 40, px: 2, whiteSpace: "nowrap" }}
                >
                  {savingConfig ? "Đang lưu..." : "Lưu cấu hình"}
                </Button>
              </Stack>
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
                Lên lịch Kịch bản / Video &amp; Tạo thoại AI
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Bố cục Studio 2 cột: bên trái cấu hình sản phẩm, lịch chạy &amp; prompt AI; bên phải soạn nhịp kịch bản &amp; ghi chú đạo diễn.
              </Typography>
            </Box>

            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Button
                type="button"
                size="small"
                variant="outlined"
                color="secondary"
                startIcon={<AutoAwesomeIcon fontSize="small" />}
                disabled={!form.product_id || generatingScript}
                onClick={handleAiGenerateScript}
              >
                {generatingScript ? "AI đang viết..." : "AI viết kịch bản"}
              </Button>

              <Button
                type="button"
                size="small"
                variant="outlined"
                startIcon={<RecordVoiceOverIcon fontSize="small" />}
                disabled={generatingFormVoice}
                onClick={handleGenerateFormVoice}
              >
                {generatingFormVoice ? "Đang tạo thoại..." : "Tạo thoại ElevenLabs"}
              </Button>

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
          </Stack>

          <Box component="form" onSubmit={handleSubmit}>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", lg: "1fr 1.15fr" },
                gap: 2.5,
                alignItems: "start",
              }}
            >
              {/* Cột trái: Ngữ cảnh sản phẩm, lịch chạy, caption/hashtags & prompt AI */}
              <Paper
                variant="outlined"
                sx={{
                  p: 2,
                  borderRadius: 1.5,
                  backgroundColor: "background.default",
                }}
              >
                <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 2 }}>
                  Cấu hình &amp; Ngữ cảnh AI
                </Typography>

                <Stack spacing={2}>
                  <TextField
                    name="video_s_n_ph_m_4"
                    select
                    size="small"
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

                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                      gap: 2,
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
                            e.target.value && prev.status === "draft"
                              ? "scheduled"
                              : prev.status,
                        }))
                      }
                      InputLabelProps={{ shrink: true }}
                      fullWidth
                    />

                    <TextField
                      name="video_tr_ng_th_i_5"
                      select
                      size="small"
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

                  <TextField
                    size="small"
                    label="Tiêu đề / Caption"
                    value={form.title_caption}
                    onChange={(e) => setForm({ ...form, title_caption: e.target.value })}
                    fullWidth
                  />

                  <TextField
                    name="video_hashtags_s_d_ng_t_i_n_t__6"
                    size="small"
                    label="Hashtags sử dụng (tự điền từ sản phẩm nếu có)"
                    placeholder="#xuhuong #demoaffiliate..."
                    value={form.hashtags_used}
                    onChange={(e) => setForm({ ...form, hashtags_used: e.target.value })}
                    fullWidth
                  />

                  <FormControl fullWidth size="small">
                    <InputLabel id="multi-prompt-select-label" htmlFor="multi-prompt-select">
                      Chọn Prompt cho AI đọc (có thể chọn nhiều Prompt)
                    </InputLabel>
                    <Select
                      id="multi-prompt-select"
                      name="video_ch_n_prompt_cho_ai_c_c_t_7"
                      labelId="multi-prompt-select-label"
                      multiple
                      label="Chọn Prompt cho AI đọc (có thể chọn nhiều Prompt)"
                      value={selectedPromptIds}
                      onChange={(e) =>
                        setSelectedPromptIds(
                          (Array.isArray(e.target.value) ? e.target.value : []).map((v) =>
                            Number(v)
                          )
                        )
                      }
                      renderValue={(selected) => {
                        const list = Array.isArray(selected) ? selected : [];
                        if (list.length === 0) {
                          return (
                            <Typography variant="body2" color="text.secondary">
                              Mặc định (chưa chọn Prompt riêng — AI dùng hướng dẫn chuẩn)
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
                          Chưa có Prompt active nào (hãy thêm ở menu Prompts)
                        </MenuItem>
                      ) : (
                        activePrompts.map((pr) => {
                          const idNum = Number(pr.id);
                          const checked = selectedPromptIds.includes(idNum);
                          return (
                            <MenuItem key={pr.id} value={idNum}>
                              <Checkbox size="small" checked={checked} />
                              <ListItemText
                                primary={pr.name}
                                secondary={`${pr.prompt_key || "script_hook_cta"} · ${
                                  pr.model_name || "google/gemini-3.1-flash-lite"
                                }`}
                              />
                            </MenuItem>
                          );
                        })
                      )}
                    </Select>
                  </FormControl>
                </Stack>
              </Paper>

              {/* Cột phải: Nhịp kịch bản (Hook / Script Body / CTA) & Ghi chú */}
              <Paper
                variant="outlined"
                sx={{
                  p: 2,
                  borderRadius: 1.5,
                  backgroundColor: "background.default",
                }}
              >
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  sx={{ mb: 2 }}
                >
                  <Typography variant="subtitle2" fontWeight={700}>
                    Kịch bản thoại &amp; Ghi chú
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Tổng thoại:{" "}
                    {formatCharCount(
                      (form.hook_text || "").length +
                        (form.script_body || "").length +
                        (form.cta_text || "").length
                    )}
                  </Typography>
                </Stack>

                <Stack spacing={2}>
                  {[
                    {
                      name: "video_hook_3s_u_8",
                      label: "Hook (3s đầu)",
                      field: "hook_text",
                      value: form.hook_text,
                      minRows: 2,
                    },
                    {
                      name: "video_script_body_9",
                      label: "Script Body",
                      field: "script_body",
                      value: form.script_body,
                      minRows: 4,
                    },
                    {
                      name: "video_cta_10",
                      label: "CTA",
                      field: "cta_text",
                      value: form.cta_text,
                      minRows: 2,
                    },
                  ].map((item) => (
                    <TextField
                      key={item.field}
                      id={item.name}
                      name={item.name}
                      label={item.label}
                      value={item.value}
                      onChange={(e) => setForm({ ...form, [item.field]: e.target.value })}
                      multiline
                      minRows={item.minRows}
                      maxRows={10}
                      fullWidth
                      sx={{
                        "& .MuiInputBase-root": {
                          alignItems: "flex-start",
                        },
                        "& textarea": {
                          resize: "none !important",
                        },
                      }}
                    />
                  ))}

                  <TextField
                    name="video_note_extra_11"
                    label="Ghi chú kịch bản / Cảnh quay / Nhịp đọc (tùy chọn — không gửi TTS)"
                    placeholder="Ví dụ: Cảnh quay cận cảnh sản phẩm, nhịp nói chậm rãi ở đoạn giải đáp băn khoăn..."
                    value={form.script_notes || ""}
                    onChange={(e) => setForm({ ...form, script_notes: e.target.value })}
                    multiline
                    minRows={2}
                    maxRows={8}
                    fullWidth
                    sx={{
                      "& .MuiInputBase-root": {
                        alignItems: "flex-start",
                      },
                      "& textarea": {
                        resize: "none !important",
                      },
                    }}
                  />
                </Stack>
              </Paper>
            </Box>

            {formAudioUrl && (
              <Paper variant="outlined" sx={{ p: 1.5, mt: 2 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.75 }}>
                  Bản nghe thử thoại ElevenLabs:
                </Typography>
                <audio controls src={formAudioUrl} style={{ width: "100%", height: 36 }} />
              </Paper>
            )}

            <Paper variant="outlined" sx={{ p: 2, mt: 2, borderRadius: 2 }}>
              <Stack
                direction={{ xs: "column", sm: "row" }}
                spacing={1.5}
                justifyContent="space-between"
                alignItems={{ xs: "flex-start", sm: "center" }}
                sx={{ mb: 1.5 }}
              >
                <Box>
                  <Typography variant="subtitle2" fontWeight={700}>
                    Hình ảnh kịch bản (AI tạo từ ảnh sản phẩm)
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Chọn ảnh gốc từ sản phẩm + chọn Prompt tùy chỉnh ở mục Prompts để AI tạo ảnh bìa/minh họa mới và lưu lên Cloudinary.
                  </Typography>
                </Box>
                <Button
                  variant="contained"
                  color="secondary"
                  size="small"
                  startIcon={
                    generatingImage ? <CircularProgress size={16} color="inherit" /> : <AutoAwesomeIcon />
                  }
                  disabled={!form.product_id || generatingImage}
                  onClick={handleAiGenerateImage}
                  sx={{ whiteSpace: "nowrap", flexShrink: 0 }}
                >
                  {generatingImage ? "Đang tạo ảnh AI..." : "AI tạo ảnh"}
                </Button>
              </Stack>

              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", md: "1.15fr 0.85fr" },
                  gap: 2,
                }}
              >
                <Stack spacing={1.25}>
                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.75 }}>
                      1. Chọn ảnh tham chiếu từ sản phẩm
                      {loadingProductImages ? " (đang tải...)" : ""}:
                    </Typography>
                    {!form.product_id ? (
                      <Typography variant="caption" color="text.secondary">
                        Hãy chọn sản phẩm ở trên để tải bộ ảnh gốc.
                      </Typography>
                    ) : productImages.length === 0 ? (
                      <Typography variant="caption" color="warning.main">
                        Sản phẩm này chưa có ảnh. Hãy thêm ảnh bên tab Sản phẩm hoặc dán URL thủ công bên dưới.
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
                                position: "relative",
                                width: 64,
                                height: 64,
                                borderRadius: 1.5,
                                overflow: "hidden",
                                flexShrink: 0,
                                cursor: "pointer",
                                border: active ? "2px solid" : "1px solid",
                                borderColor: active ? "primary.main" : "divider",
                                opacity: active ? 1 : 0.72,
                                transition: "all 0.15s ease",
                                "&:hover": { opacity: 1 },
                              }}
                            >
                              <Avatar src={url} variant="square" sx={{ width: "100%", height: "100%" }}>
                                <ImageOutlinedIcon fontSize="small" />
                              </Avatar>
                              {active && (
                                <Chip
                                  label="Gốc"
                                  size="small"
                                  color="primary"
                                  sx={{
                                    position: "absolute",
                                    bottom: 2,
                                    left: 2,
                                    height: 16,
                                    fontSize: "0.58rem",
                                    "& .MuiChip-label": { px: 0.5 },
                                  }}
                                />
                              )}
                            </Box>
                          );
                        })}
                      </Stack>
                    )}
                  </Box>

                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
                    <FormControl size="small" fullWidth>
                      <InputLabel id="video-image-prompt-label">2. Prompt tạo ảnh (từ tab Prompts)</InputLabel>
                      <Select
                        labelId="video-image-prompt-label"
                        label="2. Prompt tạo ảnh (từ tab Prompts)"
                        value={imagePromptId}
                        onChange={(e) => setImagePromptId(e.target.value)}
                      >
                        <MenuItem value="">
                          <em>Dùng prompt mặc định tự động</em>
                        </MenuItem>
                        {(Array.isArray(prompts) ? prompts : []).map((pr) => (
                          <MenuItem key={pr.id} value={String(pr.id)}>
                            {pr.name} ({pr.prompt_key})
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    <FormControl size="small" sx={{ minWidth: { xs: "100%", sm: 130 } }}>
                      <InputLabel id="video-image-ratio-label">Tỉ lệ ảnh</InputLabel>
                      <Select
                        labelId="video-image-ratio-label"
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
                  </Stack>

                  <TextField
                    size="small"
                    fullWidth
                    label="Mô tả thêm bối cảnh / yêu cầu ảnh (tùy chọn)"
                    placeholder="Ví dụ: Đặt trên bàn gỗ tối giản, ánh sáng nắng sớm, phong cách studio sang trọng..."
                    value={imageCustomPrompt}
                    onChange={(e) => setImageCustomPrompt(e.target.value)}
                    multiline
                    minRows={2}
                  />

                  <TextField
                    size="small"
                    fullWidth
                    label="URL ảnh kịch bản (thumbnail_url)"
                    placeholder="Tự điền sau khi AI tạo ảnh hoặc dán link ảnh thủ công"
                    value={form.thumbnail_url}
                    onChange={(e) => setForm({ ...form, thumbnail_url: e.target.value })}
                  />
                </Stack>

                <Box
                  sx={{
                    border: "1px dashed",
                    borderColor: "divider",
                    borderRadius: 2,
                    p: 1.5,
                    minHeight: 200,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 1,
                    bgcolor: "action.hover",
                  }}
                >
                  {form.thumbnail_url ? (
                    <>
                      <Box
                        component="img"
                        src={form.thumbnail_url}
                        alt="Ảnh kịch bản AI"
                        sx={{
                          maxWidth: "100%",
                          maxHeight: 240,
                          borderRadius: 1.5,
                          objectFit: "contain",
                        }}
                      />
                      <Button
                        size="small"
                        color="inherit"
                        onClick={() => setForm((prev) => ({ ...prev, thumbnail_url: "" }))}
                      >
                        Xóa ảnh kịch bản
                      </Button>
                    </>
                  ) : (
                    <>
                      <ImageOutlinedIcon sx={{ fontSize: 40, opacity: 0.45 }} />
                      <Typography variant="caption" color="text.secondary" align="center">
                        Ảnh do AI tạo sẽ hiển thị xem trước tại đây và tự lưu vào kịch bản.
                      </Typography>
                    </>
                  )}
                </Box>
              </Box>
            </Paper>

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
              <TableCell width={64}>ID</TableCell>
              <TableCell>Sản phẩm &amp; Lịch chạy</TableCell>
              <TableCell>Tóm tắt Caption, Hook &amp; Kịch bản</TableCell>
              <TableCell width={150}>Trạng thái</TableCell>
              <TableCell align="right" width={110}>Thao tác</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} align="center" sx={{ py: 5, color: "text.secondary" }}>
                  Chưa có kịch bản/video nào
                </TableCell>
              </TableRow>
            ) : (
              items.map((row) => {
                const matchedProduct = productMap.get(Number(row.product_id));
                const audioSrc = rowAudioMap[row.id];
                const isExpanded = Boolean(expandedRowIds[row.id]);
                const capText = row.title_caption || "";
                const hookText = row.hook_text || "";
                const bodyText = row.script_body || "";
                const ctaText = row.cta_text || "";
                const notesText = row.script_notes || "";
                const tagsText = row.hashtags_used || "";

                return (
                  <React.Fragment key={row.id}>
                    <TableRow
                      hover
                      onClick={() => toggleExpandRow(row.id)}
                      sx={{ cursor: "pointer" }}
                    >
                      <TableCell sx={{ color: "text.secondary", verticalAlign: "top", pt: 1.75 }}>
                        #{row.id}
                      </TableCell>
                      <TableCell sx={{ verticalAlign: "top", pt: 1.5, minWidth: 230 }}>
                        <Stack direction="row" spacing={1.25} alignItems="flex-start">
                          {row.thumbnail_url && (
                            <Avatar
                              src={row.thumbnail_url}
                              alt={`Video #${row.id}`}
                              variant="rounded"
                              sx={{ width: 44, height: 44, flexShrink: 0 }}
                            >
                              <ImageOutlinedIcon fontSize="small" />
                            </Avatar>
                          )}
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" fontWeight={600}>
                              {matchedProduct
                                ? `#${matchedProduct.id} — ${matchedProduct.title}`
                                : `SP #${row.product_id}`}
                            </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                          Lịch: {formatScheduleDateTime(row.scheduled_at)}
                        </Typography>
                        {row.video_url && (
                          <Typography
                            variant="caption"
                            color="secondary.main"
                            sx={{ display: "block", wordBreak: "break-all", mt: 0.25 }}
                          >
                            {row.video_url}
                          </Typography>
                        )}
                          </Box>
                        </Stack>
                      </TableCell>
                      <TableCell sx={{ verticalAlign: "top", pt: 1.5 }}>
                        <Stack spacing={0.55}>
                          {(row.status === "generating" ||
                            (!hookText && !bodyText) ||
                            String(capText || "").startsWith("[AI đang tạo")) && (
                            <Typography variant="caption" color="warning.main" fontWeight={700}>
                              ⏳ AI đang tạo nội dung...
                            </Typography>
                          )}
                          <Typography
                            variant="body2"
                            fontWeight={600}
                            sx={{
                              lineHeight: 1.4,
                              display: "-webkit-box",
                              WebkitLineClamp: 1,
                              WebkitBoxOrient: "vertical",
                              overflow: "hidden",
                            }}
                          >
                            {formatCompactText(capText) || "(Chưa có caption)"}
                          </Typography>
                          {hookText && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{
                                lineHeight: 1.4,
                                display: "-webkit-box",
                                WebkitLineClamp: 1,
                                WebkitBoxOrient: "vertical",
                                overflow: "hidden",
                              }}
                            >
                              <Box component="span" sx={{ color: "secondary.main", fontWeight: 600 }}>
                                Hook ({formatCharCount(hookText.length)}):{" "}
                              </Box>
                              {formatCompactText(hookText)}
                            </Typography>
                          )}
                          {bodyText && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{
                                lineHeight: 1.4,
                                display: "-webkit-box",
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: "vertical",
                                overflow: "hidden",
                              }}
                            >
                              <Box component="span" sx={{ color: "primary.main", fontWeight: 600 }}>
                                Body ({formatCharCount(bodyText.length)}):{" "}
                              </Box>
                              {formatCompactText(bodyText)}
                            </Typography>
                          )}
                          {tagsText && (
                            <Typography
                              variant="caption"
                              color="primary.main"
                              sx={{
                                fontWeight: 500,
                                display: "-webkit-box",
                                WebkitLineClamp: 1,
                                WebkitBoxOrient: "vertical",
                                overflow: "hidden",
                              }}
                            >
                              {formatCompactText(tagsText)}
                            </Typography>
                          )}
                          <Box>
                            <Button
                              type="button"
                              size="small"
                              variant="text"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpandRow(row.id);
                              }}
                              startIcon={
                                isExpanded ? (
                                  <ExpandLessIcon fontSize="small" />
                                ) : (
                                  <ExpandMoreIcon fontSize="small" />
                                )
                              }
                              sx={{
                                px: 0.5,
                                py: 0.15,
                                minWidth: 0,
                                fontSize: "0.75rem",
                                textTransform: "none",
                              }}
                            >
                              {isExpanded ? "Thu gọn 2 cột" : "Mở 2 cột chi tiết"}
                            </Button>
                          </Box>
                          {audioSrc && (
                            <Box sx={{ pt: 0.5 }} onClick={(e) => e.stopPropagation()}>
                              <audio controls src={audioSrc} style={{ width: "100%", maxWidth: 320, height: 32 }} />
                            </Box>
                          )}
                        </Stack>
                      </TableCell>
                      <TableCell sx={{ verticalAlign: "top", pt: 1.75 }}>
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
                      <TableCell
                        align="right"
                        onClick={(e) => e.stopPropagation()}
                        sx={{ whiteSpace: "nowrap", verticalAlign: "top", pt: 1.5 }}
                      >
                        <Tooltip title="Tạo thoại ElevenLabs cho kịch bản này">
                          <span>
                            <IconButton
                              size="small"
                              color="primary"
                              disabled={rowVoiceLoadingId === row.id}
                              onClick={() => handleGenerateRowVoice(row)}
                            >
                              <RecordVoiceOverIcon fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                        <IconButton size="small" color="error" onClick={() => onDelete(row.id)}>
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </TableCell>
                    </TableRow>

                    {isExpanded && (
                      <TableRow sx={{ backgroundColor: "action.hover" }}>
                        <TableCell colSpan={5} sx={{ p: 2 }}>
                          <Box
                            sx={{
                              display: "grid",
                              gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
                              gap: 2,
                            }}
                          >
                            <Paper
                              variant="outlined"
                              sx={{ p: 1.5, backgroundColor: "background.paper" }}
                            >
                              <Stack
                                direction="row"
                                justifyContent="space-between"
                                alignItems="center"
                                sx={{ mb: 1 }}
                              >
                                <Typography variant="caption" color="secondary.main" fontWeight={700}>
                                  Hook &amp; Script Body ({formatCharCount(hookText.length + bodyText.length)})
                                </Typography>
                                <Button
                                  type="button"
                                  size="small"
                                  startIcon={<ContentCopyIcon sx={{ fontSize: 13 }} />}
                                  onClick={() =>
                                    handleCopyScriptPart(
                                      "Hook & Script Body",
                                      [hookText, bodyText].filter(Boolean).join("\n\n")
                                    )
                                  }
                                  sx={{ textTransform: "none", fontSize: "0.72rem", py: 0.1 }}
                                >
                                  Copy
                                </Button>
                              </Stack>
                              <Stack spacing={1.25}>
                                <Box>
                                  <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: "block" }}>
                                    Hook (3s đầu):
                                  </Typography>
                                  <Typography variant="caption" color="text.primary" sx={{ whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                                    {hookText || "(Trống)"}
                                  </Typography>
                                </Box>
                                <Box>
                                  <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: "block" }}>
                                    Script Body:
                                  </Typography>
                                  <Typography variant="caption" color="text.primary" sx={{ whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                                    {bodyText || "(Trống)"}
                                  </Typography>
                                </Box>
                              </Stack>
                            </Paper>

                            <Paper
                              variant="outlined"
                              sx={{ p: 1.5, backgroundColor: "background.paper" }}
                            >
                              <Stack
                                direction="row"
                                justifyContent="space-between"
                                alignItems="center"
                                sx={{ mb: 1 }}
                              >
                                <Typography variant="caption" color="success.main" fontWeight={700}>
                                  CTA, Caption &amp; Ghi chú ({formatCharCount(ctaText.length + capText.length + notesText.length)})
                                </Typography>
                                <Button
                                  type="button"
                                  size="small"
                                  startIcon={<ContentCopyIcon sx={{ fontSize: 13 }} />}
                                  onClick={() =>
                                    handleCopyScriptPart(
                                      "CTA & Caption",
                                      [ctaText, capText, tagsText].filter(Boolean).join("\n\n")
                                    )
                                  }
                                  sx={{ textTransform: "none", fontSize: "0.72rem", py: 0.1 }}
                                >
                                  Copy
                                </Button>
                              </Stack>
                              <Stack spacing={1}>
                                <Box>
                                  <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: "block" }}>
                                    CTA:
                                  </Typography>
                                  <Typography variant="caption" color="text.primary" sx={{ whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                                    {ctaText || "(Trống)"}
                                  </Typography>
                                </Box>
                                <Box>
                                  <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: "block" }}>
                                    Caption &amp; Hashtags:
                                  </Typography>
                                  <Typography variant="caption" color="text.primary" sx={{ whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                                    {[capText, tagsText].filter(Boolean).join("\n") || "(Trống)"}
                                  </Typography>
                                </Box>
                                {notesText && (
                                  <Box>
                                    <Typography variant="caption" color="info.main" fontWeight={600} sx={{ display: "block" }}>
                                      Ghi chú kịch bản / Cảnh quay:
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary" sx={{ fontStyle: "italic", whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                                      {notesText}
                                    </Typography>
                                  </Box>
                                )}
                              </Stack>
                            </Paper>
                          </Box>
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  );
}
