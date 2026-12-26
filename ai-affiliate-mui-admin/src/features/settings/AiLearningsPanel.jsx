import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import CloseIcon from "@mui/icons-material/Close";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import HighlightOffIcon from "@mui/icons-material/HighlightOff";
import RefreshIcon from "@mui/icons-material/Refresh";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import WarningAmberOutlinedIcon from "@mui/icons-material/WarningAmberOutlined";
import MergeTypeIcon from "@mui/icons-material/MergeType";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import RestoreIcon from "@mui/icons-material/Restore";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import { aiApi } from "../../services/aiApi.js";
import { d1Api } from "../../services/d1Api.js";
import RuleCoachChat from "./RuleCoachChat.jsx";

const SCOPE_LABELS = {
  global: "Chung",
  script: "Kịch bản AI",
  enrich: "Tavily Enrich",
  voice: "Giọng nói / TTS",
  image: "AI Image",
};

const STATUS_META = {
  pending: { label: "Chờ duyệt", color: "warning" },
  active: { label: "Đang áp dụng", color: "success" },
  rejected: { label: "Đã bỏ", color: "default" },
};

function formatVnDateTime(raw) {
  if (!raw) return "—";
  const iso = String(raw).includes("T") ? String(raw) : `${String(raw).replace(" ", "T")}Z`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function parseRuleHistory(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function AiLearningsPanel({ active, onNotify }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [reflecting, setReflecting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [contextNote, setContextNote] = useState("");
  const [form, setForm] = useState({ scope: "global", rule_text: "", note: "" });
  const [detailItem, setDetailItem] = useState(null);
  const [checkingConflicts, setCheckingConflicts] = useState(false);
  const [conflicts, setConflicts] = useState([]);
  const [conflictSummary, setConflictSummary] = useState("");
  const [editingDetail, setEditingDetail] = useState(false);
  const [editDraft, setEditDraft] = useState({ scope: "global", rule_text: "", note: "" });
  const [savingEdit, setSavingEdit] = useState(false);
  const [compileOpen, setCompileOpen] = useState(false);
  const [compileScope, setCompileScope] = useState("script");
  const [compilePromptKey, setCompilePromptKey] = useState("script_hook_cta");
  const [compileName, setCompileName] = useState("");
  const [compilePreview, setCompilePreview] = useState("");
  const [compileMeta, setCompileMeta] = useState(null);
  const [compiling, setCompiling] = useState(false);
  const [savingCompiled, setSavingCompiled] = useState(false);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await d1Api.listAiLearnings();
      setItems(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setError(err?.message || "Không tải được danh sách quy tắc tự học.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (active) loadItems();
  }, [active, loadItems]);

  const handleReflect = async () => {
    setReflecting(true);
    setError("");
    try {
      const res = await aiApi.reflectLearnings({ context: contextNote.trim() });
      const createdCount = Number(res?.data?.created_count || 0);
      const updatedCount = Number(res?.data?.updated_count || 0);
      const skippedCount = Number(res?.data?.skipped_count || 0);
      setContextNote("");
      const parts = [];
      if (createdCount > 0) parts.push(`thêm mới ${createdCount}`);
      if (updatedCount > 0) parts.push(`gộp cập nhật ${updatedCount}`);
      if (skippedCount > 0) parts.push(`bỏ qua trùng ${skippedCount}`);
      onNotify?.(
        parts.length > 0
          ? `AI tự học xong: ${parts.join(" · ")}.`
          : "AI không phát hiện quy tắc mới nào cần thêm.",
        createdCount > 0 || updatedCount > 0 ? "success" : "info"
      );
      await loadItems();
    } catch (err) {
      setError(err?.message || "AI tự rút kinh nghiệm thất bại.");
    } finally {
      setReflecting(false);
    }
  };

  const handleAddManual = async () => {
    if (!form.rule_text.trim()) {
      setError("Vui lòng nhập nội dung quy tắc.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await d1Api.createAiLearning({
        scope: form.scope,
        rule_text: form.rule_text.trim(),
        note: form.note.trim(),
        source: "manual",
        status: "active",
      });
      setForm({ scope: form.scope, rule_text: "", note: "" });
      onNotify?.(
        res?.data?.merged
          ? "Quy tắc trùng nội dung — đã cập nhật gộp vào dòng cũ!"
          : "Đã thêm quy tắc mới vào bộ nhớ D1!",
        "success"
      );
      await loadItems();
    } catch (err) {
      setError(err?.message || "Thêm quy tắc thất bại.");
    } finally {
      setSaving(false);
    }
  };

  const handleSetStatus = async (item, status) => {
    try {
      await d1Api.updateAiLearning(item.id, { status });
      if (detailItem?.id === item.id) {
        setDetailItem((prev) => (prev ? { ...prev, status } : null));
      }
      await loadItems();
    } catch (err) {
      setError(err?.message || "Cập nhật trạng thái thất bại.");
    }
  };

  const handleDelete = async (item) => {
    try {
      await d1Api.deleteAiLearning(item.id);
      if (detailItem?.id === item.id) setDetailItem(null);
      await loadItems();
    } catch (err) {
      setError(err?.message || "Xóa quy tắc thất bại.");
    }
  };


  const handleCheckConflicts = async () => {
    setCheckingConflicts(true);
    setError("");
    try {
      const res = await aiApi.checkLearningConflicts();
      const list = Array.isArray(res?.data?.conflicts) ? res.data.conflicts : [];
      setConflicts(list);
      setConflictSummary(String(res?.data?.summary || ""));
      onNotify?.(
        list.length > 0
          ? `Phát hiện ${list.length} cặp quy tắc mâu thuẫn!`
          : "Không phát hiện mâu thuẫn nào giữa các quy tắc!",
        list.length > 0 ? "warning" : "success"
      );
    } catch (err) {
      setError(err?.message || "Quét mâu thuẫn quy tắc thất bại.");
    } finally {
      setCheckingConflicts(false);
    }
  };

  const handleResolveConflict = async (conflict, mode) => {
    const [ruleA, ruleB] = conflict.rules || [];
    if (!ruleA || !ruleB) return;
    setError("");
    try {
      if (mode === "merge") {
        const mergedText = String(conflict.merged_text || ruleA.rule_text).trim();
        await d1Api.updateAiLearning(ruleA.id, {
          scope: conflict.merged_scope || ruleA.scope,
          rule_text: mergedText,
          note: `Gộp xử lý mâu thuẫn với #${ruleB.id}`,
        });
        await d1Api.updateAiLearning(ruleB.id, { status: "rejected", note: `Đã gộp vào #${ruleA.id}` });
        onNotify?.(`Đã gộp #${ruleA.id} & #${ruleB.id} thành 1 quy tắc duy nhất!`, "success");
      } else if (mode === "keep_first") {
        await d1Api.updateAiLearning(ruleB.id, { status: "rejected", note: `Bỏ do mâu thuẫn với #${ruleA.id}` });
        onNotify?.(`Đã giữ #${ruleA.id} và bỏ qua #${ruleB.id}.`, "info");
      } else if (mode === "keep_second") {
        await d1Api.updateAiLearning(ruleA.id, { status: "rejected", note: `Bỏ do mâu thuẫn với #${ruleB.id}` });
        onNotify?.(`Đã giữ #${ruleB.id} và bỏ qua #${ruleA.id}.`, "info");
      }
      setConflicts((prev) =>
        prev.filter((c) => !(c.rule_ids[0] === ruleA.id && c.rule_ids[1] === ruleB.id))
      );
      await loadItems();
    } catch (err) {
      setError(err?.message || "Xử lý mâu thuẫn thất bại.");
    }
  };

  const openDetailItem = (item) => {
    setDetailItem(item);
    setEditingDetail(false);
    setEditDraft({
      scope: item.scope || "global",
      rule_text: String(item.rule_text || ""),
      note: String(item.note || ""),
    });
  };

  const handleSaveDetailEdit = async () => {
    if (!detailItem) return;
    if (!editDraft.rule_text.trim()) {
      setError("Nội dung quy tắc không được để trống.");
      return;
    }
    setSavingEdit(true);
    setError("");
    try {
      const res = await d1Api.updateAiLearning(detailItem.id, {
        scope: editDraft.scope,
        rule_text: editDraft.rule_text.trim(),
        note: editDraft.note.trim() || "Sửa tay trực tiếp",
      });
      if (res?.data) {
        setDetailItem(res.data);
      } else {
        setDetailItem((prev) =>
          prev
            ? {
                ...prev,
                scope: editDraft.scope,
                rule_text: editDraft.rule_text.trim(),
                note: editDraft.note.trim(),
              }
            : null
        );
      }
      setEditingDetail(false);
      onNotify?.(`Đã lưu chỉnh sửa quy tắc #${detailItem.id}!`, "success");
      await loadItems();
    } catch (err) {
      setError(err?.message || "Lưu chỉnh sửa thất bại.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleRollbackHistory = async (prevText) => {
    if (!detailItem || !prevText) return;
    setSavingEdit(true);
    setError("");
    try {
      const res = await d1Api.updateAiLearning(detailItem.id, {
        rule_text: String(prevText).trim(),
        note: "Khôi phục từ lịch sử cập nhật",
      });
      if (res?.data) setDetailItem(res.data);
      setEditingDetail(false);
      onNotify?.(`Đã khôi phục quy tắc #${detailItem.id} về bản cũ!`, "success");
      await loadItems();
    } catch (err) {
      setError(err?.message || "Khôi phục quy tắc thất bại.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleOpenCompile = () => {
    setCompileScope("script");
    setCompilePromptKey("script_hook_cta");
    setCompileName("");
    setCompilePreview("");
    setCompileMeta(null);
    setCompileOpen(true);
  };

  const handleChangeCompileScope = (nextScope) => {
    setCompileScope(nextScope);
    setCompilePromptKey(nextScope === "enrich" ? "product_enrich" : "script_hook_cta");
    setCompileName("");
    setCompilePreview("");
    setCompileMeta(null);
  };

  const handleGenerateCompiled = async () => {
    setCompiling(true);
    setError("");
    try {
      const res = await aiApi.compileLearningsPrompt({
        scope: compileScope,
        prompt_key: compilePromptKey.trim() || (compileScope === "enrich" ? "product_enrich" : "script_hook_cta"),
        save: false,
      });
      const d = res?.data || {};
      setCompilePreview(String(d.compiled_system_prompt || ""));
      setCompileMeta(d);
      if (d.base_name && !compileName) {
        setCompileName(`${d.base_name} (AI Compiled)`);
      }
      onNotify?.(`Đã biên dịch ${d.compiled_rules_count || 0} quy tắc active vào bản xem trước!`, "success");
    } catch (err) {
      setError(err?.message || "Biên dịch sang Prompts thất bại.");
    } finally {
      setCompiling(false);
    }
  };

  const handleSaveCompiled = async () => {
    if (!compilePreview.trim()) return;
    setSavingCompiled(true);
    setError("");
    try {
      const res = await aiApi.compileLearningsPrompt({
        scope: compileScope,
        prompt_key: compilePromptKey.trim() || (compileScope === "enrich" ? "product_enrich" : "script_hook_cta"),
        name: compileName.trim(),
        model_name: compileMeta?.base_model_name || "",
        user_template: compileMeta?.base_user_template || "",
        compiled_system_prompt: compilePreview.trim(),
        save: true,
      });
      const savedVer = res?.data?.prompt?.version;
      onNotify?.(
        `Đã lưu prompt "${compilePromptKey}"${savedVer ? ` (v${savedVer})` : ""} vào tab Prompts!`,
        "success"
      );
      setCompileOpen(false);
    } catch (err) {
      setError(err?.message || "Lưu prompt mới vào D1 thất bại.");
    } finally {
      setSavingCompiled(false);
    }
  };

  const detailHistory = detailItem ? parseRuleHistory(detailItem.history_json) : [];

  return (
    <Stack spacing={2}>
      <Typography variant="caption" color="text.secondary">
        Living Prompt: AI tự cộng dồn quy tắc dạng gạch đầu dòng (không cắt ý cũ). Bấm vào quy tắc để xem
        chi tiết, sửa tay hoặc khôi phục bản cũ. Có thể biên dịch toàn bộ quy tắc active thẳng sang tab Prompts.
      </Typography>

      {error && (
        <Alert severity="error" variant="outlined">
          {error}
        </Alert>
      )}

      {/* Chat Trợ lý Quy tắc đa lượt */}
      <RuleCoachChat onApplied={loadItems} onNotify={onNotify} />

      {/* Nút AI tự rút kinh nghiệm */}
      <Box
        sx={{
          p: 1.5,
          border: 1,
          borderColor: "divider",
          borderRadius: 2,
          bgcolor: "background.default",
        }}
      >
        <Stack spacing={1.25}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="caption" fontWeight={700}>
              AI TỰ PHÂN TÍCH & ĐỀ XUẤT QUY TẮC
            </Typography>
            <Tooltip title="Tải lại danh sách">
              <span>
                <IconButton size="small" onClick={loadItems} disabled={loading}>
                  <RefreshIcon sx={{ fontSize: 16 }} />
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
          <TextField
            size="small"
            fullWidth
            multiline
            minRows={2}
            value={contextNote}
            onChange={(e) => setContextNote(e.target.value)}
            placeholder="Ghi chú thêm cho AI (tùy chọn): VD: Đừng lấy review_count từ bài báo, chỉ lấy từ trang bán hàng..."
          />
          <Stack direction="row" spacing={1} justifyContent="flex-end" flexWrap="wrap">
            <Button
              size="small"
              variant="outlined"
              color="info"
              startIcon={<DescriptionOutlinedIcon fontSize="small" />}
              onClick={handleOpenCompile}
              disabled={reflecting || checkingConflicts}
            >
              Biên dịch sang Prompts
            </Button>
            <Button
              size="small"
              variant="outlined"
              color="warning"
              startIcon={
                checkingConflicts ? (
                  <CircularProgress size={14} color="inherit" />
                ) : (
                  <WarningAmberOutlinedIcon fontSize="small" />
                )
              }
              onClick={handleCheckConflicts}
              disabled={checkingConflicts || reflecting}
            >
              {checkingConflicts ? "Đang quét..." : "Quét mâu thuẫn"}
            </Button>
            <Button
              size="small"
              variant="contained"
              color="secondary"
              startIcon={
                reflecting ? <CircularProgress size={14} color="inherit" /> : <AutoAwesomeIcon fontSize="small" />
              }
              onClick={handleReflect}
              disabled={reflecting || checkingConflicts}
            >
              {reflecting ? "Đang phân tích..." : "AI tự rút kinh nghiệm"}
            </Button>
          </Stack>
        </Stack>
      </Box>


      {/* Kết quả quét mâu thuẫn */}
      {(conflictSummary || conflicts.length > 0) && (
        <Box
          sx={{
            p: 1.5,
            border: 1,
            borderColor: conflicts.length > 0 ? "warning.main" : "success.main",
            borderRadius: 2,
            bgcolor: "background.default",
          }}
        >
          <Stack direction="row" justifyContent="space-between" alignItems="center" mb={conflicts.length > 0 ? 1 : 0}>
            <Typography variant="caption" fontWeight={700} color={conflicts.length > 0 ? "warning.main" : "success.main"}>
              {conflicts.length > 0
                ? `CẢNH BÁO MÂU THUẪN (${conflicts.length})`
                : "KẾT QUẢ QUÉT MÂU THUẪN"}
            </Typography>
            <Button size="small" color="inherit" onClick={() => { setConflicts([]); setConflictSummary(""); }} sx={{ minWidth: 0, py: 0, fontSize: "0.68rem" }}>
              Đóng
            </Button>
          </Stack>
          {conflictSummary && (
            <Typography variant="caption" color="text.secondary" display="block" mb={conflicts.length > 0 ? 1 : 0}>
              {conflictSummary}
            </Typography>
          )}
          <Stack spacing={1}>
            {conflicts.map((c, idx) => {
              const [a, b] = c.rules || [];
              if (!a || !b) return null;
              return (
                <Box key={`${a.id}-${b.id}-${idx}`} sx={{ p: 1.25, border: 1, borderColor: "divider", borderRadius: 1.5 }}>
                  <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" mb={0.5}>
                    <Chip
                      size="small"
                      color={c.severity === "high" ? "error" : "warning"}
                      label={c.severity === "high" ? "Mâu thuẫn cao" : "Cần gộp"}
                      sx={{ height: 19, fontSize: "0.64rem" }}
                    />
                    <Typography variant="caption" fontWeight={700}>
                      #{a.id} ↔ #{b.id}
                    </Typography>
                  </Stack>
                  <Typography variant="caption" color="text.secondary" display="block">
                    • <strong>#{a.id}</strong>{" "}
                    <Chip
                      size="small"
                      variant="outlined"
                      label={SCOPE_LABELS[a.scope] || a.scope}
                      sx={{ height: 17, fontSize: "0.6rem", mr: 0.5 }}
                    />
                    {a.rule_text}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" display="block" mb={0.5} mt={0.25}>
                    • <strong>#{b.id}</strong>{" "}
                    <Chip
                      size="small"
                      variant="outlined"
                      label={SCOPE_LABELS[b.scope] || b.scope}
                      sx={{ height: 17, fontSize: "0.6rem", mr: 0.5 }}
                    />
                    {b.rule_text}
                  </Typography>
                  {c.reason && (
                    <Typography variant="caption" color="warning.main" display="block" mb={0.5}>
                      Lý do: {c.reason}
                    </Typography>
                  )}
                  {c.merged_text && (
                    <Typography variant="caption" color="success.main" display="block" mb={0.75}>
                      Đề xuất gộp: {c.merged_text}
                    </Typography>
                  )}
                  <Stack direction="row" spacing={0.75} flexWrap="wrap">
                    {c.merged_text && (
                      <Button
                        size="small"
                        variant="contained"
                        color="success"
                        startIcon={<MergeTypeIcon sx={{ fontSize: 15 }} />}
                        onClick={() => handleResolveConflict(c, "merge")}
                        sx={{ fontSize: "0.68rem", py: 0.25 }}
                      >
                        Gộp thành 1
                      </Button>
                    )}
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => handleResolveConflict(c, "keep_first")}
                      sx={{ fontSize: "0.68rem", py: 0.25 }}
                    >
                      Giữ #{a.id}
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => handleResolveConflict(c, "keep_second")}
                      sx={{ fontSize: "0.68rem", py: 0.25 }}
                    >
                      Giữ #{b.id}
                    </Button>
                    <Button
                      size="small"
                      color="inherit"
                      onClick={() => setConflicts((prev) => prev.filter((_, i) => i !== idx))}
                      sx={{ fontSize: "0.68rem", py: 0.25 }}
                    >
                      Bỏ qua
                    </Button>
                  </Stack>
                </Box>
              );
            })}
          </Stack>
        </Box>
      )}

      {/* Danh sách quy tắc */}
      {loading ? (
        <Stack alignItems="center" py={2}>
          <CircularProgress size={22} />
        </Stack>
      ) : items.length === 0 ? (
        <Box
          sx={{
            p: 2,
            border: 1,
            borderStyle: "dashed",
            borderColor: "divider",
            borderRadius: 2,
            textAlign: "center",
          }}
        >
          <Typography variant="caption" color="text.secondary">
            Chưa có quy tắc nào. Bấm "AI tự rút kinh nghiệm" hoặc tự thêm bên dưới.
          </Typography>
        </Box>
      ) : (
        <Stack spacing={1} sx={{ maxHeight: 300, overflowY: "auto", pr: 0.5 }}>
          {items.map((item) => {
            const meta = STATUS_META[item.status] || STATUS_META.pending;
            const updCount = Number(item.update_count || 0);
            return (
              <Box
                key={item.id}
                sx={{
                  p: 1.5,
                  border: 1,
                  borderColor: "divider",
                  borderRadius: 2,
                  opacity: item.status === "rejected" ? 0.55 : 1,
                }}
              >
                <Stack direction="row" spacing={1} justifyContent="space-between" alignItems="flex-start">
                  <Box
                    minWidth={0}
                    flex={1}
                    onClick={() => openDetailItem(item)}
                    sx={{ cursor: "pointer" }}
                  >
                    <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" mb={0.5}>
                      <Chip
                        size="small"
                        variant="outlined"
                        label={`#${item.id}`}
                        sx={{ height: 20, fontSize: "0.64rem" }}
                      />
                      <Chip size="small" label={meta.label} color={meta.color} sx={{ height: 20, fontSize: "0.66rem" }} />
                      <Chip
                        size="small"
                        variant="outlined"
                        label={SCOPE_LABELS[item.scope] || item.scope}
                        sx={{ height: 20, fontSize: "0.66rem" }}
                      />
                      <Chip
                        size="small"
                        variant="outlined"
                        color={updCount > 0 ? "info" : "default"}
                        label={updCount > 0 ? `Cập nhật ${updCount} lần` : "Mới tạo"}
                        sx={{ height: 20, fontSize: "0.64rem" }}
                      />
                    </Stack>
                    <Typography variant="body2" fontWeight={500} sx={{ whiteSpace: "pre-line", lineHeight: 1.55 }}>
                      {item.rule_text}
                    </Typography>
                    {item.note && (
                      <Typography variant="caption" color="text.secondary" display="block" mt={0.25} noWrap>
                        {item.note}
                      </Typography>
                    )}
                  </Box>

                  <Stack direction="row" spacing={0.25} alignItems="center">
                    <Tooltip title="Xem chi tiết & lịch sử cập nhật">
                      <IconButton size="small" onClick={() => openDetailItem(item)}>
                        <VisibilityOutlinedIcon sx={{ fontSize: 17 }} />
                      </IconButton>
                    </Tooltip>
                    {item.status !== "active" && (
                      <Tooltip title="Duyệt & áp dụng">
                        <IconButton size="small" color="success" onClick={() => handleSetStatus(item, "active")}>
                          <CheckCircleOutlineIcon sx={{ fontSize: 18 }} />
                        </IconButton>
                      </Tooltip>
                    )}
                    {item.status !== "rejected" && (
                      <Tooltip title="Bỏ qua">
                        <IconButton size="small" color="warning" onClick={() => handleSetStatus(item, "rejected")}>
                          <HighlightOffIcon sx={{ fontSize: 18 }} />
                        </IconButton>
                      </Tooltip>
                    )}
                    <Tooltip title="Xóa">
                      <IconButton size="small" color="error" onClick={() => handleDelete(item)}>
                        <DeleteOutlineIcon sx={{ fontSize: 17 }} />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                </Stack>
              </Box>
            );
          })}
        </Stack>
      )}

      {/* Thêm quy tắc thủ công */}
      <Box
        sx={{
          p: 1.5,
          border: 1,
          borderColor: "divider",
          borderRadius: 2,
          bgcolor: "background.default",
        }}
      >
        <Typography variant="caption" fontWeight={700} display="block" mb={1}>
          THÊM QUY TẮC THỦ CÔNG
        </Typography>
        <Stack spacing={1.25}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
            <TextField
              select
              label="Áp dụng cho"
              size="small"
              value={form.scope}
              onChange={(e) => setForm((f) => ({ ...f, scope: e.target.value }))}
              sx={{ width: { xs: "100%", sm: 160 } }}
            >
              <MenuItem value="global">Chung (Global)</MenuItem>
              <MenuItem value="script">Kịch bản AI</MenuItem>
              <MenuItem value="enrich">Tavily Enrich</MenuItem>
              <MenuItem value="voice">Giọng nói / TTS</MenuItem>
              <MenuItem value="image">AI Image</MenuItem>
            </TextField>
            <TextField
              label="Quy tắc (hỗ trợ nhiều dòng)"
              size="small"
              fullWidth
              multiline
              minRows={2}
              maxRows={6}
              value={form.rule_text}
              onChange={(e) => setForm((f) => ({ ...f, rule_text: e.target.value }))}
              placeholder={"### Tiêu đề nhóm\n- BẮT BUỘC: ...\n- TRÁNH: ..."}
            />
          </Stack>
          <Stack direction="row" justifyContent="flex-end">
            <Button
              size="small"
              variant="contained"
              startIcon={saving ? <CircularProgress size={14} color="inherit" /> : <AddIcon fontSize="small" />}
              onClick={handleAddManual}
              disabled={saving}
            >
              Thêm quy tắc
            </Button>
          </Stack>
        </Stack>
      </Box>

      {/* Dialog xem chi tiết quy tắc & lịch sử cập nhật */}
      <Dialog
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        fullWidth
        maxWidth="sm"
        PaperProps={{ sx: { borderRadius: 2.5 } }}
      >
        {detailItem && (
          <>
            <DialogTitle sx={{ pb: 1 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="subtitle1" fontWeight={700}>
                  Chi tiết quy tắc #{detailItem.id}
                </Typography>
                <IconButton size="small" onClick={() => setDetailItem(null)}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Stack>
            </DialogTitle>
            <Divider />
            <DialogContent sx={{ pt: 2 }}>
              <Stack spacing={1.5}>
                <Stack direction="row" spacing={0.75} flexWrap="wrap">
                  <Chip
                    size="small"
                    label={(STATUS_META[detailItem.status] || STATUS_META.pending).label}
                    color={(STATUS_META[detailItem.status] || STATUS_META.pending).color}
                  />
                  <Chip
                    size="small"
                    variant="outlined"
                    label={SCOPE_LABELS[detailItem.scope] || detailItem.scope}
                  />
                  <Chip
                    size="small"
                    variant="outlined"
                    label={detailItem.source === "auto" ? "AI đề xuất" : "Thủ công"}
                  />
                  <Chip
                    size="small"
                    color="info"
                    variant="outlined"
                    label={`Độ tin cậy: ${detailItem.confidence || "medium"}`}
                  />
                  <Chip
                    size="small"
                    color={Number(detailItem.update_count || 0) > 0 ? "info" : "default"}
                    label={`Số lần cập nhật: ${Number(detailItem.update_count || 0)}`}
                  />
                </Stack>

                <Box sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: 2, bgcolor: "background.default" }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" mb={0.75}>
                    <Typography variant="caption" color="text.secondary">
                      Nội dung quy tắc hiện tại (Living Prompt)
                    </Typography>
                    {!editingDetail && (
                      <Button
                        size="small"
                        startIcon={<EditOutlinedIcon sx={{ fontSize: 15 }} />}
                        onClick={() => {
                          setEditDraft({
                            scope: detailItem.scope || "global",
                            rule_text: String(detailItem.rule_text || ""),
                            note: String(detailItem.note || ""),
                          });
                          setEditingDetail(true);
                        }}
                        sx={{ fontSize: "0.7rem", py: 0.15 }}
                      >
                        Sửa tay
                      </Button>
                    )}
                  </Stack>
                  {editingDetail ? (
                    <Stack spacing={1.25}>
                      <TextField
                        select
                        size="small"
                        label="Phạm vi"
                        value={editDraft.scope}
                        onChange={(e) => setEditDraft((d) => ({ ...d, scope: e.target.value }))}
                        sx={{ maxWidth: 200 }}
                      >
                        <MenuItem value="global">Chung (Global)</MenuItem>
                        <MenuItem value="script">Kịch bản AI</MenuItem>
                        <MenuItem value="enrich">Tavily Enrich</MenuItem>
                        <MenuItem value="voice">Giọng nói / TTS</MenuItem>
                        <MenuItem value="image">AI Image</MenuItem>
                      </TextField>
                      <TextField
                        size="small"
                        fullWidth
                        multiline
                        minRows={4}
                        maxRows={14}
                        label="Nội dung quy tắc (Markdown / nhiều dòng)"
                        value={editDraft.rule_text}
                        onChange={(e) => setEditDraft((d) => ({ ...d, rule_text: e.target.value }))}
                      />
                      <TextField
                        size="small"
                        fullWidth
                        label="Ghi chú lý do sửa"
                        value={editDraft.note}
                        onChange={(e) => setEditDraft((d) => ({ ...d, note: e.target.value }))}
                      />
                      <Stack direction="row" spacing={1} justifyContent="flex-end">
                        <Button size="small" color="inherit" onClick={() => setEditingDetail(false)} disabled={savingEdit}>
                          Hủy
                        </Button>
                        <Button
                          size="small"
                          variant="contained"
                          startIcon={savingEdit ? <CircularProgress size={14} color="inherit" /> : <SaveOutlinedIcon sx={{ fontSize: 15 }} />}
                          onClick={handleSaveDetailEdit}
                          disabled={savingEdit}
                        >
                          Lưu thay đổi
                        </Button>
                      </Stack>
                    </Stack>
                  ) : (
                    <Typography variant="body2" fontWeight={500} sx={{ whiteSpace: "pre-line", lineHeight: 1.6 }}>
                      {detailItem.rule_text}
                    </Typography>
                  )}
                </Box>

                {detailItem.note && (
                  <Box>
                    <Typography variant="caption" color="text.secondary" display="block">
                      Lý do / Ghi chú
                    </Typography>
                    <Typography variant="body2">{detailItem.note}</Typography>
                  </Box>
                )}

                <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                  <Typography variant="caption" color="text.secondary">
                    Tạo lúc: <strong>{formatVnDateTime(detailItem.created_at)}</strong>
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Cập nhật cuối: <strong>{formatVnDateTime(detailItem.updated_at)}</strong>
                  </Typography>
                </Stack>

                <Divider />

                <Box>
                  <Typography variant="caption" fontWeight={700} display="block" mb={1}>
                    LỊCH SỬ CẬP NHẬT ({detailHistory.length})
                  </Typography>
                  {detailHistory.length === 0 ? (
                    <Typography variant="caption" color="text.secondary">
                      Chưa có lần cập nhật/gộp nào kể từ khi tạo mới.
                    </Typography>
                  ) : (
                    <Stack spacing={1} sx={{ maxHeight: 200, overflowY: "auto", pr: 0.5 }}>
                      {detailHistory.map((h, idx) => (
                        <Box
                          key={`${h.at || idx}-${idx}`}
                          sx={{ p: 1.25, border: 1, borderColor: "divider", borderRadius: 1.5 }}
                        >
                          <Typography variant="caption" color="text.secondary" display="block">
                            {formatVnDateTime(h.at)}
                            {h.note ? ` · ${h.note}` : ""}
                          </Typography>
                          {h.prev_text && (
                            <Typography variant="caption" color="error.main" display="block" sx={{ textDecoration: "line-through", mt: 0.25, whiteSpace: "pre-line" }}>
                              {h.prev_text}
                            </Typography>
                          )}
                          {h.next_text && (
                            <Typography variant="caption" color="success.main" display="block" mt={0.25} sx={{ whiteSpace: "pre-line" }}>
                              {h.next_text}
                            </Typography>
                          )}
                          {h.prev_text && (
                            <Stack direction="row" justifyContent="flex-end" mt={0.5}>
                              <Button
                                size="small"
                                color="info"
                                startIcon={<RestoreIcon sx={{ fontSize: 14 }} />}
                                onClick={() => handleRollbackHistory(h.prev_text)}
                                disabled={savingEdit}
                                sx={{ fontSize: "0.66rem", py: 0.1 }}
                              >
                                Khôi phục bản này
                              </Button>
                            </Stack>
                          )}
                        </Box>
                      ))}
                    </Stack>
                  )}
                </Box>
              </Stack>
            </DialogContent>
            <Divider />
            <DialogActions sx={{ px: 2.5, py: 1.25 }}>
              <Button onClick={() => setDetailItem(null)} color="inherit">
                Đóng
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* Dialog biên dịch toàn bộ AI Learnings active sang bảng Prompts (Hướng B) */}
      <Dialog
        open={compileOpen}
        onClose={() => !compiling && !savingCompiled && setCompileOpen(false)}
        fullWidth
        maxWidth="md"
        PaperProps={{ sx: { borderRadius: 2.5 } }}
      >
        <DialogTitle sx={{ pb: 1 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="subtitle1" fontWeight={700}>
              Biên dịch AI Learnings sang Prompt chính
            </Typography>
            <IconButton size="small" onClick={() => setCompileOpen(false)} disabled={compiling || savingCompiled}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
        </DialogTitle>
        <Divider />
        <DialogContent sx={{ pt: 2 }}>
          <Stack spacing={1.5}>
            <Typography variant="caption" color="text.secondary">
              Hệ thống sẽ lấy System Prompt gốc đang active trong D1 và hợp nhất 100% ý từ các quy tắc tự học đang áp dụng (active) cùng phạm vi + global thành 1 bản Prompt hoàn chỉnh để bạn xem trước, chỉnh sửa rồi lưu thành phiên bản mới trong tab Prompts.
            </Typography>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
              <TextField
                select
                size="small"
                label="Phạm vi biên dịch"
                value={compileScope}
                onChange={(e) => handleChangeCompileScope(e.target.value)}
                sx={{ width: { xs: "100%", sm: 200 } }}
              >
                <MenuItem value="script">Kịch bản AI (script)</MenuItem>
                <MenuItem value="enrich">Tavily Enrich (enrich)</MenuItem>
              </TextField>
              <TextField
                size="small"
                label="Prompt Key đích"
                value={compilePromptKey}
                onChange={(e) => setCompilePromptKey(e.target.value)}
                sx={{ width: { xs: "100%", sm: 200 } }}
              />
              <TextField
                size="small"
                fullWidth
                label="Tên phiên bản mới (tùy chọn)"
                value={compileName}
                onChange={(e) => setCompileName(e.target.value)}
                placeholder="VD: Kịch bản Review 30s (AI Compiled)"
              />
            </Stack>

            <Stack direction="row" justifyContent="flex-end">
              <Button
                size="small"
                variant="contained"
                color="secondary"
                startIcon={compiling ? <CircularProgress size={14} color="inherit" /> : <AutoAwesomeIcon fontSize="small" />}
                onClick={handleGenerateCompiled}
                disabled={compiling || savingCompiled}
              >
                {compiling ? "Đang biên dịch..." : compilePreview ? "Biên dịch lại (AI)" : "Tạo bản biên dịch (AI)"}
              </Button>
            </Stack>

            {compileMeta && (
              <Alert severity="info" variant="outlined" sx={{ py: 0.5 }}>
                Đã hợp nhất <strong>{compileMeta.compiled_rules_count || 0}</strong> quy tắc active
                {compileMeta.base_version ? ` với ${compileMeta.prompt_key} (v${compileMeta.base_version})` : ""}.
                {compileMeta.summary ? ` ${compileMeta.summary}` : ""}
              </Alert>
            )}

            {compilePreview && (
              <TextField
                label="Nội dung System Prompt đã biên dịch (có thể chỉnh sửa trước khi lưu)"
                fullWidth
                multiline
                minRows={10}
                maxRows={20}
                value={compilePreview}
                onChange={(e) => setCompilePreview(e.target.value)}
                InputProps={{ sx: { fontFamily: "monospace", fontSize: "0.8rem", lineHeight: 1.55 } }}
              />
            )}
          </Stack>
        </DialogContent>
        <Divider />
        <DialogActions sx={{ px: 2.5, py: 1.25 }}>
          <Button onClick={() => setCompileOpen(false)} color="inherit" disabled={compiling || savingCompiled}>
            Đóng
          </Button>
          {compilePreview && (
            <Button
              variant="contained"
              color="success"
              startIcon={savingCompiled ? <CircularProgress size={14} color="inherit" /> : <SaveOutlinedIcon fontSize="small" />}
              onClick={handleSaveCompiled}
              disabled={savingCompiled || compiling}
            >
              {savingCompiled ? "Đang lưu..." : "Lưu version mới vào Prompts"}
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
