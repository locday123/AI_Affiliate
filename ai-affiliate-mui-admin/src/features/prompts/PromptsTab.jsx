import React, { useMemo, useRef, useState } from "react";
import DraggableDialogPaper from "../../components/DraggableDialogPaper.jsx";
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import LibraryAddOutlinedIcon from "@mui/icons-material/LibraryAddOutlined";
import SearchIcon from "@mui/icons-material/Search";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";

const SCRIPT_MODELS = [
  "google/gemini-4-hydrogen",
  "google/gemini-4-hydrogen",
];

const IMAGE_MODELS = [
  "@cf/black-forest-labs/flux-1-schnell",
  "@cf/black-forest-labs/flux-2-dev",
];

const SCRIPT_KEYS = [
  { value: "script_hook_cta", label: "script_hook_cta (Kịch bản tổng quát)" },
  { value: "pain_point_hook", label: "pain_point_hook (Đánh nỗi đau)" },
  { value: "comparison_review", label: "comparison_review (So sánh & đánh giá)" },
  { value: "flash_sale_cta", label: "flash_sale_cta (Chốt deal / CTA)" },
];

const IMAGE_KEYS = [
  { value: "image_product_studio", label: "image_product_studio (Studio sản phẩm)" },
  { value: "image_lifestyle", label: "image_lifestyle (Lifestyle cầm tay)" },
  { value: "image_thumbnail_cover", label: "image_thumbnail_cover (Ảnh bìa video)" },
  { value: "image_custom", label: "image_custom (Tùy chỉnh khác)" },
];

const SCRIPT_VARS = [
  "{{title}}",
  "{{category}}",
  "{{price}}",
  "{{highlights}}",
  "{{hashtags}}",
];

const IMAGE_VARS = [
  "{{title}}",
  "{{category}}",
  "{{highlights}}",
  "{{hook}}",
  "{{script_body}}",
];

const DEFAULT_SCRIPT_SYSTEM =
  "Bạn là chuyên gia viết kịch bản video ngắn TikTok / Shopee Video tại Việt Nam, giọng văn tự nhiên, đời thường, không sáo rỗng, tập trung chuyển đổi cao.";
const DEFAULT_SCRIPT_TEMPLATE =
  "Sản phẩm: {{title}}\nNgành hàng: {{category}}\nGiá bán: {{price}} VND\nĐiểm nổi bật: {{highlights}}\nHashtags: {{hashtags}}\nHãy viết kịch bản ngắn 25-35s với hook 3s đầu cuốn hút, lợi ích rõ ràng và CTA tự nhiên.";

const DEFAULT_IMAGE_SYSTEM =
  "Commercial product photography, clean minimal aesthetic, soft directional studio lighting, crisp textures, true-to-life product fidelity matching reference images.";
const DEFAULT_IMAGE_TEMPLATE =
  "Place {{title}} ({{category}}) on a warm minimalist surface with natural morning light. Highlight: {{highlights}}. Vertical 9:16 composition suitable for TikTok affiliate cover.";

function isEnrichPrompt(row) {
  const key = String(row?.prompt_key || "").toLowerCase();
  return key.includes("enrich") || key.includes("tavily");
}

function isImagePrompt(row) {
  const key = String(row?.prompt_key || "").toLowerCase();
  const model = String(row?.model_name || "").toLowerCase();
  return (
    key.startsWith("image") ||
    key.includes("photo") ||
    key.includes("thumbnail") ||
    model.includes("marketing-studio") ||
    model.includes("higgsfield") ||
    model.includes("flux") ||
    model.includes("soul") ||
    model.includes("image")
  );
}

function formatCharCount(n) {
  return `${Number(n || 0).toLocaleString("vi-VN")} ký tự`;
}

export default function PromptsTab({
  items = [],
  onCreate,
  onUpdate,
  onDelete,
  onNotify,
}) {
  const muiTheme = useTheme();
  const isMobile = useMediaQuery(muiTheme.breakpoints.down("sm"));
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all"); // all | script | image
  const [statusFilter, setStatusFilter] = useState("all"); // all | active | inactive

  // Modal Tạo / Sửa / Nhân bản
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [isCloneMode, setIsCloneMode] = useState(false);
  const [promptType, setPromptType] = useState("script"); // script | image
  const [editorTab, setEditorTab] = useState("system"); // system | template
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: "",
    prompt_key: "script_hook_cta",
    model_name: SCRIPT_MODELS[0],
    version: 1,
    system_prompt: DEFAULT_SCRIPT_SYSTEM,
    user_template: DEFAULT_SCRIPT_TEMPLATE,
    is_active: true,
  });

  // Modal Xem chi tiết
  const [viewingPrompt, setViewingPrompt] = useState(null);

  const sysRef = useRef(null);
  const tplRef = useRef(null);

  const notify = (msg, severity = "success") => {
    if (typeof onNotify === "function") onNotify(msg, severity);
  };

  const getNextVersionForKey = (key) => {
    const targetKey = String(key || "").trim();
    const maxVer = (Array.isArray(items) ? items : [])
      .filter((r) => String(r.prompt_key || "").trim() === targetKey)
      .reduce((acc, r) => Math.max(acc, Number(r.version || 0)), 0);
    return maxVer > 0 ? maxVer + 1 : 1;
  };

  const stats = useMemo(() => {
    const list = Array.isArray(items) ? items : [];
    const active = list.filter((r) => Number(r.is_active ?? 1) === 1).length;
    const imageCount = list.filter((r) => isImagePrompt(r)).length;
    const scriptCount = list.length - imageCount;
    return {
      total: list.length,
      active,
      script: scriptCount,
      image: imageCount,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (Array.isArray(items) ? items : []).filter((row) => {
      const imgType = isImagePrompt(row);
      if (typeFilter === "image" && !imgType) return false;
      if (typeFilter === "script" && imgType) return false;

      const active = Number(row.is_active ?? 1) === 1;
      if (statusFilter === "active" && !active) return false;
      if (statusFilter === "inactive" && active) return false;

      if (!q) return true;
      const hay = [
        row.name,
        row.prompt_key,
        row.model_name,
        row.system_prompt,
        row.user_template,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [items, searchQuery, typeFilter, statusFilter]);

  const handleOpenCreate = (defaultType = "script") => {
    const isImg = defaultType === "image";
    const key = isImg ? IMAGE_KEYS[0].value : SCRIPT_KEYS[0].value;
    setEditingId(null);
    setIsCloneMode(false);
    setPromptType(defaultType);
    setEditorTab("system");
    setForm({
      name: "",
      prompt_key: key,
      model_name: isImg ? IMAGE_MODELS[0] : SCRIPT_MODELS[0],
      version: getNextVersionForKey(key),
      system_prompt: isImg ? DEFAULT_IMAGE_SYSTEM : DEFAULT_SCRIPT_SYSTEM,
      user_template: isImg ? DEFAULT_IMAGE_TEMPLATE : DEFAULT_SCRIPT_TEMPLATE,
      is_active: true,
    });
    setEditorOpen(true);
  };

  const handleOpenEdit = (row) => {
    const imgType = isImagePrompt(row);
    setEditingId(row.id);
    setIsCloneMode(false);
    setPromptType(imgType ? "image" : "script");
    setEditorTab("system");
    setForm({
      name: row.name || "",
      prompt_key:
        row.prompt_key || (imgType ? IMAGE_KEYS[0].value : SCRIPT_KEYS[0].value),
      model_name:
        row.model_name || (imgType ? IMAGE_MODELS[0] : SCRIPT_MODELS[0]),
      version: Number(row.version || 1),
      system_prompt: row.system_prompt || "",
      user_template: row.user_template || "",
      is_active: Number(row.is_active ?? 1) === 1,
    });
    setEditorOpen(true);
  };

  const handleOpenClone = (row) => {
    const imgType = isImagePrompt(row);
    const key =
      row.prompt_key || (imgType ? IMAGE_KEYS[0].value : SCRIPT_KEYS[0].value);
    setEditingId(null);
    setIsCloneMode(true);
    setPromptType(imgType ? "image" : "script");
    setEditorTab("system");
    setForm({
      name: `${row.name || "Prompt"} (Bản sao)`,
      prompt_key: key,
      model_name:
        row.model_name || (imgType ? IMAGE_MODELS[0] : SCRIPT_MODELS[0]),
      version: getNextVersionForKey(key),
      system_prompt: row.system_prompt || "",
      user_template: row.user_template || "",
      is_active: Number(row.is_active ?? 1) === 1,
    });
    setEditorOpen(true);
  };

  const handleSwitchType = (nextType) => {
    setPromptType(nextType);
    if (editingId) return;
    const isImg = nextType === "image";
    const nextKey = isImg ? IMAGE_KEYS[0].value : SCRIPT_KEYS[0].value;
    setForm((prev) => ({
      ...prev,
      prompt_key: nextKey,
      model_name: isImg ? IMAGE_MODELS[0] : SCRIPT_MODELS[0],
      version: getNextVersionForKey(nextKey),
      system_prompt:
        prev.system_prompt === DEFAULT_SCRIPT_SYSTEM ||
        prev.system_prompt === DEFAULT_IMAGE_SYSTEM ||
        !prev.system_prompt.trim()
          ? isImg
            ? DEFAULT_IMAGE_SYSTEM
            : DEFAULT_SCRIPT_SYSTEM
          : prev.system_prompt,
      user_template:
        prev.user_template === DEFAULT_SCRIPT_TEMPLATE ||
        prev.user_template === DEFAULT_IMAGE_TEMPLATE ||
        !prev.user_template.trim()
          ? isImg
            ? DEFAULT_IMAGE_TEMPLATE
            : DEFAULT_SCRIPT_TEMPLATE
          : prev.user_template,
    }));
  };

  const handleInsertVariable = (variable) => {
    const isSys = editorTab === "system";
    const field = isSys ? "system_prompt" : "user_template";
    const el = isSys ? sysRef.current : tplRef.current;

    if (!el || typeof el.selectionStart !== "number") {
      setForm((prev) => ({
        ...prev,
        [field]: `${prev[field]}${prev[field] && !prev[field].endsWith(" ") ? " " : ""}${variable}`,
      }));
      return;
    }

    const start = el.selectionStart;
    const end = el.selectionEnd;
    setForm((prev) => {
      const val = prev[field] || "";
      const next = val.slice(0, start) + variable + val.slice(end);
      return { ...prev, [field]: next };
    });

    requestAnimationFrame(() => {
      el.focus();
      const pos = start + variable.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleToggleActive = async (row) => {
    if (typeof onUpdate !== "function") return;
    const nextActive = Number(row.is_active ?? 1) === 1 ? 0 : 1;
    try {
      await onUpdate(row.id, {
        name: row.name,
        prompt_key: row.prompt_key,
        model_name: row.model_name,
        version: Number(row.version || 1),
        system_prompt: row.system_prompt,
        user_template: row.user_template,
        is_active: nextActive,
      });
    } catch (err) {
      notify(err.message || "Không thể đổi trạng thái prompt", "error");
    }
  };

  const handleCopyText = async (label, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      notify(`Đã sao chép ${label}`, "success");
    } catch {
      notify("Trình duyệt không cho phép sao chép tự động", "warning");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.system_prompt.trim() || !form.user_template.trim()) {
      notify("Vui lòng nhập đầy đủ Tên, System Prompt và User Template", "warning");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        prompt_key: form.prompt_key.trim() || (promptType === "image" ? IMAGE_KEYS[0].value : SCRIPT_KEYS[0].value),
        model_name: form.model_name.trim() || (promptType === "image" ? IMAGE_MODELS[0] : SCRIPT_MODELS[0]),
        version: Number(form.version || 1),
        system_prompt: form.system_prompt.trim(),
        user_template: form.user_template.trim(),
        is_active: form.is_active ? 1 : 0,
      };

      if (editingId && typeof onUpdate === "function") {
        await onUpdate(editingId, payload);
      } else if (typeof onCreate === "function") {
        await onCreate(payload);
      }
      setEditorOpen(false);
      setEditingId(null);
      setIsCloneMode(false);
    } finally {
      setSubmitting(false);
    }
  };

  const activeKeyOptions = promptType === "image" ? IMAGE_KEYS : SCRIPT_KEYS;
  const activeModelChips = promptType === "image" ? IMAGE_MODELS : SCRIPT_MODELS;
  const activeVars = promptType === "image" ? IMAGE_VARS : SCRIPT_VARS;

  const keyOptionsWithCurrent = activeKeyOptions.some((k) => k.value === form.prompt_key)
    ? activeKeyOptions
    : [{ value: form.prompt_key, label: `${form.prompt_key} (Tùy chỉnh)` }, ...activeKeyOptions];

  return (
    <Stack spacing={2.5}>
      {/* Header */}
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        alignItems={{ xs: "flex-start", sm: "center" }}
        spacing={1.5}
      >
        <Box>
          <Typography variant="h6" fontWeight={700}>
            Thư viện Prompts
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Quản lý tập trung mẫu lệnh cho AI viết kịch bản &amp; tạo ảnh sản phẩm.
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<AddIcon fontSize="small" />}
          onClick={() => handleOpenCreate("script")}
          sx={{ px: 2.25 }}
        >
          Tạo Prompt
        </Button>
      </Stack>

      {/* 4-stat KPI row */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "repeat(2, 1fr)",
            md: "repeat(4, 1fr)",
          },
          gap: 1.5,
        }}
      >
        {[
          { label: "Tổng Prompt", value: stats.total, color: "text.primary" },
          { label: "Đang bật", value: stats.active, color: "success.main" },
          { label: "Kịch bản", value: stats.script, color: "primary.main" },
          { label: "Tạo ảnh AI", value: stats.image, color: "secondary.main" },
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

      {/* Search & Filter bar */}
      <Stack
        direction={{ xs: "column", md: "row" }}
        justifyContent="space-between"
        alignItems={{ xs: "stretch", md: "center" }}
        spacing={1.5}
      >
        <TextField
          size="small"
          placeholder="Tìm theo tên, prompt key, model..."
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

        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
          {[
            { id: "all", label: "Tất cả" },
            { id: "script", label: "Kịch bản" },
            { id: "enrich", label: "Tavily Enrich" },
            { id: "image", label: "Tạo ảnh AI" },
          ].map((pill) => (
            <Chip
              key={pill.id}
              label={pill.label}
              size="small"
              clickable
              color={typeFilter === pill.id ? "primary" : "default"}
              variant={typeFilter === pill.id ? "filled" : "outlined"}
              onClick={() => setTypeFilter(pill.id)}
            />
          ))}

          <Divider orientation="vertical" flexItem sx={{ mx: 0.5, display: { xs: "none", sm: "block" } }} />

          {[
            { id: "all", label: "Mọi trạng thái" },
            { id: "active", label: "Đang bật" },
            { id: "inactive", label: "Tạm tắt" },
          ].map((pill) => (
            <Chip
              key={pill.id}
              label={pill.label}
              size="small"
              clickable
              color={statusFilter === pill.id ? "secondary" : "default"}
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
                ? "Chưa có prompt nào. Hãy tạo prompt đầu tiên cho AI."
                : "Không tìm thấy prompt phù hợp với bộ lọc hiện tại."}
            </Typography>
            {items.length === 0 && (
              <Button variant="outlined" startIcon={<AddIcon />} onClick={() => handleOpenCreate("script")}>
                Tạo Prompt đầu tiên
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
            const imgType = isImagePrompt(row);
            const active = Number(row.is_active ?? 1) === 1;
            const sysPreview = String(row.system_prompt || "").trim();

            return (
              <Card
                key={row.id}
                variant="outlined"
                sx={{
                  borderRadius: 2,
                  display: "flex",
                  flexDirection: "column",
                  opacity: active ? 1 : 0.65,
                  transition: "border-color 0.15s ease, opacity 0.15s ease",
                  "&:hover": {
                    borderColor: "primary.main",
                  },
                }}
              >
                <CardContent sx={{ p: 2, flex: 1, display: "flex", flexDirection: "column", gap: 1.25 }}>
                  {/* Top row: Title + Active Switch */}
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                    <Typography variant="subtitle2" fontWeight={700} sx={{ lineHeight: 1.35 }}>
                      {row.name}
                    </Typography>
                    <Tooltip title={active ? "Tạm tắt prompt" : "Bật prompt"}>
                      <Switch
                        size="small"
                        checked={active}
                        onChange={() => handleToggleActive(row)}
                        sx={{ mt: -0.5, mr: -0.5, flexShrink: 0 }}
                      />
                    </Tooltip>
                  </Stack>

                  {/* Badges */}
                  <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap alignItems="center">
                    <Chip
                      size="small"
                      icon={
                        imgType ? (
                          <ImageOutlinedIcon sx={{ fontSize: "14px !important" }} />
                        ) : (
                          <AutoAwesomeOutlinedIcon sx={{ fontSize: "14px !important" }} />
                        )
                      }
                      label={imgType ? "Tạo ảnh AI" : isEnrichPrompt(row) ? "Tavily Enrich" : "Kịch bản"}
                      color={imgType ? "secondary" : isEnrichPrompt(row) ? "warning" : "primary"}
                      variant="outlined"
                      sx={{ height: 22, fontSize: "0.7rem" }}
                    />
                    <Chip
                      size="small"
                      label={`v${row.version ?? 1}`}
                      variant="outlined"
                      sx={{ height: 22, fontSize: "0.7rem" }}
                    />
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontFamily: "monospace", fontSize: "0.72rem" }}
                    >
                      {row.prompt_key || "script_hook_cta"}
                    </Typography>
                  </Stack>

                  {/* Model */}
                  <Typography variant="caption" color="text.secondary">
                    Model:{" "}
                    <Box
                      component="span"
                      sx={{
                        fontFamily: "monospace",
                        color: "text.primary",
                        fontSize: "0.74rem",
                      }}
                    >
                      {row.model_name || (imgType ? IMAGE_MODELS[0] : SCRIPT_MODELS[0])}
                    </Box>
                  </Typography>

                  {/* System snippet */}
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{
                      lineHeight: 1.5,
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                      flex: 1,
                    }}
                  >
                    {sysPreview || "(Chưa có System Prompt)"}
                  </Typography>

                  <Divider sx={{ mt: 0.5 }} />

                  {/* Footer actions */}
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.7rem" }}>
                      #{row.id} · {formatCharCount((row.system_prompt || "").length + (row.user_template || "").length)}
                    </Typography>
                    <Stack direction="row" spacing={0.5} alignItems="center">
                      <Button
                        size="small"
                        color="inherit"
                        startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 15 }} />}
                        onClick={() => setViewingPrompt(row)}
                        sx={{ minWidth: 0, px: 1, fontSize: "0.74rem" }}
                      >
                        Xem
                      </Button>
                      <Tooltip title="Chỉnh sửa">
                        <IconButton size="small" color="primary" onClick={() => handleOpenEdit(row)}>
                          <EditOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Nhân bản">
                        <IconButton size="small" color="inherit" onClick={() => handleOpenClone(row)}>
                          <LibraryAddOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Xóa prompt">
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

      {/* Centered Create / Edit / Clone Modal */}
      <Dialog PaperComponent={DraggableDialogPaper}
        open={editorOpen}
        onClose={() => !submitting && setEditorOpen(false)}
        maxWidth="md"
        fullWidth
        fullScreen={isMobile}
        PaperProps={{
          sx: { borderRadius: 2.5, backgroundImage: "none" },
        }}
      >
        <Box component="form" onSubmit={handleSubmit}>
          <DialogTitle sx={{ pb: 1.5 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
              <Box>
                <Typography variant="subtitle1" fontWeight={700}>
                  {editingId
                    ? `Chỉnh sửa Prompt #${editingId}`
                    : isCloneMode
                    ? "Nhân bản Prompt"
                    : "Tạo Prompt mới"}
                </Typography>
              </Box>
              <Stack direction="row" spacing={1} alignItems="center">
                <Stack direction="row" spacing={0.5} alignItems="center">
                  <Typography variant="caption" color="text.secondary">
                    {form.is_active ? "Đang bật" : "Tạm tắt"}
                  </Typography>
                  <Switch
                    size="small"
                    checked={Boolean(form.is_active)}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, is_active: e.target.checked }))
                    }
                  />
                </Stack>
                <IconButton
                  size="small"
                  onClick={() => setEditorOpen(false)}
                  disabled={submitting}
                >
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Stack>
            </Stack>
          </DialogTitle>

          <Divider />

          <DialogContent sx={{ pt: 2.5 }}>
            <Stack spacing={2.25}>
              {/* Type toggle */}
              <Stack direction="row" spacing={1} alignItems="center">
                <Button
                  type="button"
                  size="small"
                  variant={promptType === "script" ? "contained" : "outlined"}
                  color={promptType === "script" ? "primary" : "inherit"}
                  startIcon={<AutoAwesomeOutlinedIcon fontSize="small" />}
                  onClick={() => handleSwitchType("script")}
                  sx={{ px: 2 }}
                >
                  Kịch bản
                </Button>
                <Button
                  type="button"
                  size="small"
                  variant={promptType === "image" ? "contained" : "outlined"}
                  color={promptType === "image" ? "secondary" : "inherit"}
                  startIcon={<ImageOutlinedIcon fontSize="small" />}
                  onClick={() => handleSwitchType("image")}
                  sx={{ px: 2 }}
                >
                  Tạo ảnh AI
                </Button>
              </Stack>

              {/* Row 1: Name | Key | Version */}
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "1fr",
                    sm: "1.7fr 1.2fr 0.55fr",
                  },
                  gap: 1.5,
                }}
              >
                <TextField
                  size="small"
                  label="Tên Prompt *"
                  placeholder={
                    promptType === "image"
                      ? "VD: Ảnh sản phẩm Studio bàn gỗ (9:16)"
                      : "VD: Hook đánh nỗi đau + So sánh giá"
                  }
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  required
                  fullWidth
                />

                <TextField
                  select
                  size="small"
                  label="Prompt Key"
                  value={form.prompt_key}
                  onChange={(e) => {
                    const nextKey = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      prompt_key: nextKey,
                      version: editingId ? prev.version : getNextVersionForKey(nextKey),
                    }));
                  }}
                  fullWidth
                >
                  {keyOptionsWithCurrent.map((opt) => (
                    <MenuItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </MenuItem>
                  ))}
                </TextField>

                <TextField
                  size="small"
                  type="number"
                  label="Version"
                  inputProps={{ min: 1 }}
                  value={form.version}
                  onChange={(e) => setForm((prev) => ({ ...prev, version: e.target.value }))}
                  fullWidth
                />
              </Box>

              {/* Model input + quick-pick chips */}
              <Box>
                <TextField
                  size="small"
                  label="Model AI"
                  value={form.model_name}
                  onChange={(e) => setForm((prev) => ({ ...prev, model_name: e.target.value }))}
                  fullWidth
                  inputProps={{ style: { fontFamily: "monospace" } }}
                />
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ alignSelf: "center", mr: 0.5 }}>
                    Chọn nhanh:
                  </Typography>
                  {activeModelChips.map((m) => (
                    <Chip
                      key={m}
                      size="small"
                      label={m}
                      clickable
                      color={form.model_name === m ? (promptType === "image" ? "secondary" : "primary") : "default"}
                      variant={form.model_name === m ? "filled" : "outlined"}
                      onClick={() => setForm((prev) => ({ ...prev, model_name: m }))}
                      sx={{ fontFamily: "monospace", fontSize: "0.7rem", height: 24 }}
                    />
                  ))}
                </Stack>
              </Box>

              {/* Unified tabbed editor */}
              <Box
                sx={{
                  border: "1px solid",
                  borderColor: "divider",
                  borderRadius: 2,
                  overflow: "hidden",
                }}
              >
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  justifyContent="space-between"
                  alignItems={{ xs: "stretch", sm: "center" }}
                  sx={{ px: 1.5, borderBottom: "1px solid", borderColor: "divider", bgcolor: "background.default" }}
                >
                  <Tabs
                    value={editorTab}
                    onChange={(_, val) => setEditorTab(val)}
                    sx={{ minHeight: 40 }}
                  >
                    <Tab
                      value="system"
                      label="System Prompt"
                      sx={{ minHeight: 40, py: 0.75, fontSize: "0.8rem" }}
                    />
                    <Tab
                      value="template"
                      label="User Template"
                      sx={{ minHeight: 40, py: 0.75, fontSize: "0.8rem" }}
                    />
                  </Tabs>
                  <Typography variant="caption" color="text.secondary" sx={{ py: { xs: 0.75, sm: 0 } }}>
                    {formatCharCount(
                      (editorTab === "system" ? form.system_prompt : form.user_template).length
                    )}
                  </Typography>
                </Stack>

                <Box sx={{ p: 1.5, bgcolor: "background.paper" }}>
                  {editorTab === "system" ? (
                    <TextField
                      inputRef={sysRef}
                      multiline
                      minRows={6}
                      maxRows={14}
                      fullWidth
                      placeholder="Nhập vai trò, phong cách, quy tắc cốt lõi cho AI..."
                      value={form.system_prompt}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, system_prompt: e.target.value }))
                      }
                      variant="standard"
                      InputProps={{
                        disableUnderline: true,
                        sx: { fontFamily: "monospace", fontSize: "0.82rem", lineHeight: 1.6 },
                      }}
                    />
                  ) : (
                    <TextField
                      inputRef={tplRef}
                      multiline
                      minRows={6}
                      maxRows={14}
                      fullWidth
                      placeholder="Nhập template dữ liệu đầu vào sử dụng các biến như {{title}}, {{highlights}}..."
                      value={form.user_template}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, user_template: e.target.value }))
                      }
                      variant="standard"
                      InputProps={{
                        disableUnderline: true,
                        sx: { fontFamily: "monospace", fontSize: "0.82rem", lineHeight: 1.6 },
                      }}
                    />
                  )}
                </Box>

                {/* Variable chips bar */}
                <Stack
                  direction="row"
                  spacing={0.75}
                  flexWrap="wrap"
                  useFlexGap
                  alignItems="center"
                  sx={{
                    px: 1.5,
                    py: 1,
                    borderTop: "1px solid",
                    borderColor: "divider",
                    bgcolor: "background.default",
                  }}
                >
                  <Typography variant="caption" color="text.secondary" sx={{ mr: 0.25 }}>
                    Chèn biến:
                  </Typography>
                  {activeVars.map((v) => (
                    <Chip
                      key={v}
                      size="small"
                      label={v}
                      clickable
                      variant="outlined"
                      onClick={() => handleInsertVariable(v)}
                      sx={{ fontFamily: "monospace", fontSize: "0.7rem", height: 22 }}
                    />
                  ))}
                </Stack>
              </Box>
            </Stack>
          </DialogContent>

          <Divider />

          <DialogActions sx={{ px: 3, py: 1.75 }}>
            <Button
              type="button"
              color="inherit"
              onClick={() => setEditorOpen(false)}
              disabled={submitting}
            >
              Hủy
            </Button>
            <Button type="submit" variant="contained" disabled={submitting} sx={{ px: 2.5 }}>
              {submitting
                ? "Đang lưu..."
                : editingId
                ? "Cập nhật Prompt"
                : "Lưu Prompt"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Minimal View Detail Modal */}
      <Dialog PaperComponent={DraggableDialogPaper}
        open={Boolean(viewingPrompt)}
        onClose={() => setViewingPrompt(null)}
        maxWidth="md"
        fullWidth
        fullScreen={isMobile}
        PaperProps={{
          sx: { borderRadius: 2.5, backgroundImage: "none" },
        }}
      >
        {viewingPrompt && (
          <>
            <DialogTitle sx={{ pb: 1.5 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                <Box>
                  <Typography variant="subtitle1" fontWeight={700}>
                    {viewingPrompt.name}
                  </Typography>
                  <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }}>
                    <Chip
                      size="small"
                      label={isImagePrompt(viewingPrompt) ? "Tạo ảnh AI" : "Kịch bản"}
                      color={isImagePrompt(viewingPrompt) ? "secondary" : "primary"}
                      variant="outlined"
                      sx={{ height: 22, fontSize: "0.7rem" }}
                    />
                    <Chip
                      size="small"
                      label={`v${viewingPrompt.version ?? 1}`}
                      variant="outlined"
                      sx={{ height: 22, fontSize: "0.7rem" }}
                    />
                    <Typography variant="caption" color="text.secondary" sx={{ fontFamily: "monospace" }}>
                      {viewingPrompt.prompt_key} · {viewingPrompt.model_name}
                    </Typography>
                  </Stack>
                </Box>
                <IconButton size="small" onClick={() => setViewingPrompt(null)}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Stack>
            </DialogTitle>

            <Divider />

            <DialogContent sx={{ pt: 2.25 }}>
              <Stack spacing={2.5}>
                {[
                  {
                    title: "System Prompt",
                    content: viewingPrompt.system_prompt || "",
                  },
                  {
                    title: "User Template",
                    content: viewingPrompt.user_template || "",
                  },
                ].map((block) => (
                  <Box key={block.title}>
                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      sx={{ mb: 0.75 }}
                    >
                      <Typography variant="caption" fontWeight={700} color="text.secondary">
                        {block.title} ({formatCharCount(block.content.length)})
                      </Typography>
                      <Button
                        size="small"
                        startIcon={<ContentCopyIcon sx={{ fontSize: 13 }} />}
                        onClick={() => handleCopyText(block.title, block.content)}
                        sx={{ fontSize: "0.72rem", py: 0.25 }}
                      >
                        Sao chép
                      </Button>
                    </Stack>
                    <Box
                      sx={{
                        p: 1.75,
                        borderRadius: 1.5,
                        border: "1px solid",
                        borderColor: "divider",
                        bgcolor: "background.default",
                        fontFamily: "monospace",
                        fontSize: "0.8rem",
                        lineHeight: 1.6,
                        whiteSpace: "pre-wrap",
                        maxHeight: 260,
                        overflowY: "auto",
                      }}
                    >
                      {block.content || "(Trống)"}
                    </Box>
                  </Box>
                ))}
              </Stack>
            </DialogContent>

            <Divider />

            <DialogActions sx={{ px: 3, py: 1.5, justifyContent: "space-between" }}>
              <Button
                color="inherit"
                startIcon={<LibraryAddOutlinedIcon fontSize="small" />}
                onClick={() => {
                  const p = viewingPrompt;
                  setViewingPrompt(null);
                  handleOpenClone(p);
                }}
              >
                Nhân bản
              </Button>
              <Stack direction="row" spacing={1}>
                <Button color="inherit" onClick={() => setViewingPrompt(null)}>
                  Đóng
                </Button>
                <Button
                  variant="contained"
                  startIcon={<EditOutlinedIcon fontSize="small" />}
                  onClick={() => {
                    const p = viewingPrompt;
                    setViewingPrompt(null);
                    handleOpenEdit(p);
                  }}
                >
                  Chỉnh sửa
                </Button>
              </Stack>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Stack>
  );
}
