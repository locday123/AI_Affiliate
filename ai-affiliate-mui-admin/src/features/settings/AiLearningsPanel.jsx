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
import { aiApi } from "../../services/aiApi.js";
import { d1Api } from "../../services/d1Api.js";

const SCOPE_LABELS = {
  global: "Chung",
  script: "Kịch bản AI",
  enrich: "Tavily Enrich",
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

  const detailHistory = detailItem ? parseRuleHistory(detailItem.history_json) : [];

  return (
    <Stack spacing={2}>
      <Typography variant="caption" color="text.secondary">
        AI tự rút quy tắc từ dữ liệu thật trong D1 và tự gộp nếu trùng ý. Bấm biểu tượng con mắt để xem
        chi tiết, số lần cập nhật và lịch sử chỉnh sửa của từng quy tắc.
      </Typography>

      {error && (
        <Alert severity="error" variant="outlined">
          {error}
        </Alert>
      )}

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
          <Stack direction="row" justifyContent="flex-end">
            <Button
              size="small"
              variant="contained"
              color="secondary"
              startIcon={
                reflecting ? <CircularProgress size={14} color="inherit" /> : <AutoAwesomeIcon fontSize="small" />
              }
              onClick={handleReflect}
              disabled={reflecting}
            >
              {reflecting ? "Đang phân tích..." : "AI tự rút kinh nghiệm"}
            </Button>
          </Stack>
        </Stack>
      </Box>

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
                    onClick={() => setDetailItem(item)}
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
                    <Typography variant="body2" fontWeight={500}>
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
                      <IconButton size="small" onClick={() => setDetailItem(item)}>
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
            </TextField>
            <TextField
              label="Quy tắc"
              size="small"
              fullWidth
              value={form.rule_text}
              onChange={(e) => setForm((f) => ({ ...f, rule_text: e.target.value }))}
              placeholder="VD: Luôn nêu điểm mạnh thực tế thay vì đọc thông số khô khan."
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
                  <Typography variant="caption" color="text.secondary" display="block" mb={0.5}>
                    Nội dung quy tắc hiện tại
                  </Typography>
                  <Typography variant="body2" fontWeight={600}>
                    {detailItem.rule_text}
                  </Typography>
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
                            <Typography variant="caption" color="error.main" display="block" sx={{ textDecoration: "line-through", mt: 0.25 }}>
                              {h.prev_text}
                            </Typography>
                          )}
                          {h.next_text && (
                            <Typography variant="caption" color="success.main" display="block" mt={0.25}>
                              {h.next_text}
                            </Typography>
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
    </Stack>
  );
}
