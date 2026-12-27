import React, { useMemo, useState } from "react";
import DraggableDialogPaper from "../../components/DraggableDialogPaper.jsx";
import {
  Box,
  Button,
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
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import SearchIcon from "@mui/icons-material/Search";

const INITIAL_FORM = {
  tag: "",
  category: "niche",
  niche: "",
  growth_score: 8.5,
};

const GROUPS = [
  { key: "trend", label: "Xu hướng (trend)", color: "warning" },
  { key: "niche", label: "Ngách sản phẩm (niche)", color: "primary" },
  { key: "conversion", label: "Chuyển đổi bán hàng (conversion)", color: "success" },
];

export default function HashtagsTab({ items = [], onCreate, onUpdate, onDelete, onNotify }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState("all");
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState(INITIAL_FORM);
  const [updating, setUpdating] = useState(false);

  const safeItems = Array.isArray(items) ? items : [];

  const notify = (msg, severity = "success") => {
    if (typeof onNotify === "function") onNotify(msg, severity);
  };

  const handleCopy = (text, label) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    notify(label || `Đã sao chép: ${text}`, "success");
  };

  const stats = useMemo(() => {
    return {
      total: safeItems.length,
      trend: safeItems.filter((h) => h.category === "trend").length,
      niche: safeItems.filter((h) => h.category === "niche").length,
      conversion: safeItems.filter((h) => h.category === "conversion").length,
    };
  }, [safeItems]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return safeItems.filter((h) => {
      const okQ =
        !q ||
        String(h.tag || "").toLowerCase().includes(q) ||
        String(h.niche || "").toLowerCase().includes(q);
      const okC = filterCat === "all" || h.category === filterCat;
      return okQ && okC;
    });
  }, [safeItems, search, filterCat]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    let tag = form.tag.trim();
    if (!tag) return;
    if (!tag.startsWith("#")) tag = `#${tag}`;
    setSaving(true);
    try {
      await onCreate({
        tag,
        category: form.category,
        niche: form.niche.trim() || null,
        growth_score: Number(form.growth_score || 0),
        is_active: 1,
      });
      setForm(INITIAL_FORM);
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (row) => {
    setEditing(row);
    setEditForm({
      tag: row.tag || "",
      category: row.category || "niche",
      niche: row.niche || "",
      growth_score: row.growth_score ?? 0,
    });
  };

  const handleSaveEdit = async () => {
    if (!editing || !onUpdate) return;
    let tag = editForm.tag.trim();
    if (!tag) return;
    if (!tag.startsWith("#")) tag = `#${tag}`;
    setUpdating(true);
    try {
      await onUpdate(editing.id, {
        tag,
        category: editForm.category,
        niche: editForm.niche.trim() || null,
        growth_score: Number(editForm.growth_score || 0),
      });
      setEditing(null);
    } finally {
      setUpdating(false);
    }
  };

  const allFilteredText = filtered.map((h) => h.tag).join(" ");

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
          { label: "Tổng Hashtag", value: stats.total, color: "text.primary" },
          { label: "Xu hướng (trend)", value: stats.trend, color: "warning.main" },
          { label: "Ngách (niche)", value: stats.niche, color: "primary.main" },
          { label: "Chuyển đổi", value: stats.conversion, color: "success.main" },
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

      {/* Quick-Add 1-Row Form */}
      <Paper
        component="form"
        onSubmit={handleSubmit}
        variant="outlined"
        sx={{ p: 1.75, borderRadius: 2 }}
      >
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: {
              xs: "1fr",
              sm: "1fr 1fr",
              md: "1.5fr 1fr 1.2fr 0.7fr auto",
            },
            gap: 1.25,
            alignItems: "center",
          }}
        >
          <TextField
            size="small"
            label="Hashtag mới"
            value={form.tag}
            onChange={(e) => setForm({ ...form, tag: e.target.value })}
            placeholder="#reviewcongnghe"
            required
            fullWidth
          />
          <TextField
            size="small"
            select
            label="Phân loại"
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            fullWidth
          >
            <MenuItem value="trend">trend (Xu hướng)</MenuItem>
            <MenuItem value="niche">niche (Ngách)</MenuItem>
            <MenuItem value="conversion">conversion (Chuyển đổi)</MenuItem>
          </TextField>
          <TextField
            size="small"
            label="Ngách"
            value={form.niche}
            onChange={(e) => setForm({ ...form, niche: e.target.value })}
            placeholder="Gia dụng, Công nghệ..."
            fullWidth
          />
          <TextField
            size="small"
            label="Điểm"
            type="number"
            inputProps={{ step: "0.1" }}
            value={form.growth_score}
            onChange={(e) => setForm({ ...form, growth_score: e.target.value })}
            fullWidth
          />
          <Button
            type="submit"
            variant="contained"
            startIcon={<AddIcon />}
            disabled={saving}
            sx={{ height: 40, px: 2.25, whiteSpace: "nowrap", width: { xs: "100%", md: "auto" }, gridColumn: { xs: "1 / -1", md: "auto" } }}
          >
            {saving ? "Đang lưu..." : "Lưu"}
          </Button>
        </Box>
      </Paper>

      {/* Search & Filter Toolbar */}
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={1.25}
        justifyContent="space-between"
        alignItems={{ xs: "stretch", md: "center" }}
      >
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25} alignItems={{ sm: "center" }}>
          <TextField
            size="small"
            placeholder="Tìm #hashtag hoặc ngách..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ minWidth: { sm: 250 } }}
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
              ["trend", "trend"],
              ["niche", "niche"],
              ["conversion", "conversion"],
            ].map(([val, label]) => (
              <Chip
                key={val}
                label={label}
                size="small"
                color={filterCat === val ? "primary" : "default"}
                variant={filterCat === val ? "filled" : "outlined"}
                onClick={() => setFilterCat(val)}
              />
            ))}
          </Stack>
        </Stack>

        <Button
          size="small"
          variant="outlined"
          startIcon={<ContentCopyIcon fontSize="small" />}
          disabled={filtered.length === 0}
          onClick={() =>
            handleCopy(allFilteredText, `Đã sao chép ${filtered.length} hashtag đang lọc!`)
          }
          sx={{ whiteSpace: "nowrap", alignSelf: { xs: "flex-start", md: "auto" } }}
        >
          Copy tất cả ({filtered.length})
        </Button>
      </Stack>

      {/* Chip Cloud by Category */}
      <Stack spacing={1.5}>
        {GROUPS.filter((g) => filterCat === "all" || filterCat === g.key).map((group) => {
          const list = filtered.filter((h) => h.category === group.key);
          const groupText = list.map((h) => h.tag).join(" ");
          return (
            <Paper key={group.key} variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                spacing={1}
                mb={1.5}
              >
                <Stack direction="row" spacing={1} alignItems="center">
                  <Typography variant="subtitle2" fontWeight={700}>
                    {group.label}
                  </Typography>
                  <Chip
                    size="small"
                    label={list.length}
                    color={group.color}
                    variant="outlined"
                    sx={{ height: 20, fontSize: 11, fontWeight: 700 }}
                  />
                </Stack>
                <Button
                  size="small"
                  color="inherit"
                  startIcon={<ContentCopyIcon sx={{ fontSize: 14 }} />}
                  disabled={list.length === 0}
                  onClick={() =>
                    handleCopy(groupText, `Đã copy ${list.length} hashtag nhóm ${group.key}!`)
                  }
                  sx={{ fontSize: 12, whiteSpace: "nowrap" }}
                >
                  Copy cả nhóm
                </Button>
              </Stack>

              {list.length === 0 ? (
                <Typography variant="caption" color="text.secondary">
                  Chưa có hashtag nào trong nhóm này.
                </Typography>
              ) : (
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                  {list.map((h) => (
                    <Box
                      key={h.id}
                      sx={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 0.75,
                        px: 1.25,
                        py: 0.6,
                        borderRadius: 999,
                        border: "1px solid",
                        borderColor: "divider",
                        bgcolor: "background.default",
                        transition: "border-color 0.15s",
                        "&:hover": { borderColor: "primary.main" },
                      }}
                    >
                      <Tooltip title="Bấm để copy">
                        <Typography
                          variant="body2"
                          fontWeight={600}
                          color="primary.main"
                          onClick={() => handleCopy(h.tag, `Đã copy ${h.tag}`)}
                          sx={{ cursor: "pointer", fontSize: 13 }}
                        >
                          {h.tag}
                        </Typography>
                      </Tooltip>
                      {h.niche && (
                        <Typography variant="caption" color="text.secondary" sx={{ fontSize: 11 }}>
                          {h.niche}
                        </Typography>
                      )}
                      <Typography
                        variant="caption"
                        fontWeight={700}
                        color="success.main"
                        sx={{ fontSize: 11 }}
                      >
                        {h.growth_score ?? 0}
                      </Typography>
                      {onUpdate && (
                        <Tooltip title="Sửa hashtag">
                          <IconButton
                            size="small"
                            onClick={() => openEdit(h)}
                            sx={{ p: 0.25, color: "text.secondary" }}
                          >
                            <EditOutlinedIcon sx={{ fontSize: 14 }} />
                          </IconButton>
                        </Tooltip>
                      )}
                      <Tooltip title="Xóa hashtag">
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => onDelete(h.id)}
                          sx={{ p: 0.25 }}
                        >
                          <CloseIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  ))}
                </Box>
              )}
            </Paper>
          );
        })}
      </Stack>

      {/* Edit Hashtag Dialog */}
      <Dialog PaperComponent={DraggableDialogPaper} open={Boolean(editing)} onClose={() => setEditing(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Typography variant="subtitle1" fontWeight={700}>
            Sửa Hashtag #{editing?.id}
          </Typography>
          <IconButton size="small" onClick={() => setEditing(null)}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} pt={0.5}>
            <TextField
              size="small"
              label="Hashtag"
              value={editForm.tag}
              onChange={(e) => setEditForm({ ...editForm, tag: e.target.value })}
              fullWidth
            />
            <TextField
              size="small"
              select
              label="Phân loại"
              value={editForm.category}
              onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
              fullWidth
            >
              <MenuItem value="trend">trend (Xu hướng)</MenuItem>
              <MenuItem value="niche">niche (Ngách)</MenuItem>
              <MenuItem value="conversion">conversion (Chuyển đổi)</MenuItem>
            </TextField>
            <TextField
              size="small"
              label="Ngách"
              value={editForm.niche}
              onChange={(e) => setEditForm({ ...editForm, niche: e.target.value })}
              fullWidth
            />
            <TextField
              size="small"
              type="number"
              inputProps={{ step: "0.1" }}
              label="Điểm tăng trưởng"
              value={editForm.growth_score}
              onChange={(e) => setEditForm({ ...editForm, growth_score: e.target.value })}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setEditing(null)}>
            Hủy
          </Button>
          <Button variant="contained" disabled={updating} onClick={handleSaveEdit}>
            {updating ? "Đang lưu..." : "Cập nhật"}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
