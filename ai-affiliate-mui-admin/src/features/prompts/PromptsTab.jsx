import React, { useState } from "react";
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  FormControlLabel,
  IconButton,
  MenuItem,
  Paper,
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
  Collapse,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import CloseIcon from "@mui/icons-material/Close";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";

const DEFAULT_MODEL = "google/gemini-3.1-flash-lite";

const INITIAL_FORM = {
  name: "",
  prompt_key: "script_hook_cta",
  model_name: DEFAULT_MODEL,
  version: 2,
  system_prompt:
    "Bạn là chuyên gia viết kịch bản video ngắn TikTok / Shopee Video tại Việt Nam, giọng văn tự nhiên, đời thường, không sáo rỗng, tập trung chuyển đổi cao.",
  user_template:
    "Sản phẩm: {{title}}\nNgành hàng: {{category}}\nGiá bán: {{price}} VND\nĐiểm nổi bật: {{highlights}}\nHashtags: {{hashtags}}\nHãy viết kịch bản ngắn 25-35s với hook 3s đầu cuốn hút, lợi ích rõ ràng và CTA tự nhiên.",
  is_active: true,
};

export default function PromptsTab({ items = [], onCreate, onUpdate, onDelete }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [editingId, setEditingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [expandedPromptIds, setExpandedPromptIds] = useState({});

  const toggleExpandPrompt = (id) => {
    setExpandedPromptIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const getNextVersionForKey = (key, list = items) => {
    const targetKey = String(key || "script_hook_cta").trim();
    const matching = (Array.isArray(list) ? list : []).filter(
      (r) => String(r.prompt_key || "").trim() === targetKey
    );
    const maxVer = matching.reduce((acc, r) => Math.max(acc, Number(r.version || 0)), 0);
    return maxVer > 0 ? maxVer + 1 : 1;
  };


  const handleEdit = (row) => {
    setEditingId(row.id);
    setForm({
      name: row.name || "",
      prompt_key: row.prompt_key || "script_hook_cta",
      model_name: row.model_name || DEFAULT_MODEL,
      version: Number(row.version || 1),
      system_prompt: row.system_prompt || "",
      user_template: row.user_template || "",
      is_active: Number(row.is_active ?? 1) === 1,
    });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setForm(INITIAL_FORM);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.system_prompt.trim() || !form.user_template.trim()) {
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        prompt_key: form.prompt_key.trim() || "script_hook_cta",
        model_name: form.model_name.trim() || DEFAULT_MODEL,
        version: Number(form.version || 1),
        system_prompt: form.system_prompt.trim(),
        user_template: form.user_template.trim(),
        is_active: form.is_active ? 1 : 0,
      };

      if (editingId && typeof onUpdate === "function") {
        await onUpdate(editingId, payload);
        setEditingId(null);
        setForm(INITIAL_FORM);
      } else if (typeof onCreate === "function") {
        await onCreate(payload);
        setForm({
          ...INITIAL_FORM,
          version: getNextVersionForKey(payload.prompt_key) + 1,
        });
      }
    } finally {
      setSubmitting(false);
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
            spacing={1}
            sx={{ mb: 2 }}
          >
            <Box>
              <Typography variant="subtitle1">
                {editingId ? `Chỉnh sửa Prompt #${editingId}` : "Thêm Prompt mới cho AI"}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Hỗ trợ biến tự động: <code>{"{{title}}"}</code>, <code>{"{{category}}"}</code>,{" "}
                <code>{"{{price}}"}</code>, <code>{"{{highlights}}"}</code>, <code>{"{{hashtags}}"}</code>.
                Tại tab <strong>Kịch bản &amp; Video</strong>, bạn có thể chọn nhiều Prompt cùng lúc để AI đọc và tổng hợp.
              </Typography>
            </Box>

            <FormControlLabel
              control={
                <Switch
                  checked={Boolean(form.is_active)}
                  onChange={(e) => setForm((prev) => ({ ...prev, is_active: e.target.checked }))}
                />
              }
              label={form.is_active ? "Đang bật (Active)" : "Tạm tắt"}
            />
          </Stack>

          <Box component="form" onSubmit={handleSubmit}>
            <Stack spacing={2}>
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "1fr",
                    sm: "repeat(2, 1fr)",
                    md: "1.8fr 1.1fr 1.4fr 0.7fr",
                  },
                  gap: 2,
                }}
              >
                <TextField name="prompt_t_n_prompt_1"
                  size="small"
                  label="Tên Prompt *"
                  placeholder="VD: Hook đánh mạnh nỗi đau + So sánh giá"
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  required
                  fullWidth
                />

                <TextField name="prompt_nh_m_key_2"
                  select
                  size="small"
                  label="Nhóm / Key"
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
                  <MenuItem value="script_hook_cta">script_hook_cta (Kịch bản tổng quát)</MenuItem>
                  <MenuItem value="pain_point_hook">pain_point_hook (Đánh nỗi đau)</MenuItem>
                  <MenuItem value="comparison_review">comparison_review (So sánh &amp; đánh giá)</MenuItem>
                  <MenuItem value="flash_sale_cta">flash_sale_cta (Chốt deal / CTA)</MenuItem>
                </TextField>

                <TextField
                  size="small"
                  label="Model AI"
                  value={form.model_name}
                  onChange={(e) => setForm((prev) => ({ ...prev, model_name: e.target.value }))}
                  fullWidth
                />

                <TextField name="prompt_phi_n_b_n_3"
                  size="small"
                  type="number"
                  label="Phiên bản"
                  inputProps={{ min: 1 }}
                  value={form.version}
                  onChange={(e) => setForm((prev) => ({ ...prev, version: e.target.value }))}
                  fullWidth
                />
              </Box>

              {[
                {
                  id: "prompt-system-prompt",
                  name: "prompt_system_prompt_vai_tr_gi__4",
                  label: "System Prompt (Vai trò, giọng văn & quy tắc cốt lõi cho AI) *",
                  field: "system_prompt",
                  value: form.system_prompt,
                  minRows: 3,
                },
                {
                  id: "prompt-user-template",
                  name: "prompt_user_template_h_ng_d_n_c_5",
                  label: "User Template (Hướng dẫn chi tiết & cách khai thác thông tin sản phẩm) *",
                  field: "user_template",
                  value: form.user_template,
                  minRows: 4,
                },
              ].map((item) => (
                <Box
                  key={item.field}
                  sx={{
                    position: "relative",
                    border: "1px solid",
                    borderColor: "divider",
                    borderRadius: 1,
                    px: 1.75,
                    py: 1.35,
                    backgroundColor: "background.paper",
                    "& textarea": {
                      resize: "none !important",
                    },
                    "&:focus-within": {
                      borderColor: "primary.main",
                      boxShadow: (theme) => `0 0 0 1px ${theme.palette.primary.main}`,
                    },
                  }}
                >
                  <Typography
                    component="label"
                    htmlFor={item.id}
                    variant="caption"
                    color="text.secondary"
                    sx={{
                      position: "absolute",
                      top: -9,
                      left: 10,
                      px: 0.75,
                      backgroundColor: "background.paper",
                      lineHeight: 1.2,
                      fontWeight: 500,
                    }}
                  >
                    {item.label}
                  </Typography>
                  <TextareaAutosize
                    id={item.id}
                    name={item.name}
                    minRows={item.minRows}
                    required
                    value={item.value}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, [item.field]: e.target.value }))
                    }
                    className="no-native-resize-textarea"
                    style={{
                      width: "100%",
                      border: "none",
                      outline: "none",
                      background: "transparent",
                      color: "inherit",
                      fontFamily: "inherit",
                      fontSize: "1rem",
                      lineHeight: 1.4375,
                      resize: "none",
                      display: "block",
                    }}
                  />
                </Box>
              ))}

              <Stack direction="row" spacing={1.5} justifyContent="flex-end">
                {editingId && (
                  <Button
                    type="button"
                    variant="outlined"
                    startIcon={<CloseIcon fontSize="small" />}
                    onClick={handleCancelEdit}
                  >
                    Hủy sửa
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="contained"
                  startIcon={<AddIcon fontSize="small" />}
                  disabled={submitting}
                  sx={{ px: 2.5, py: 1 }}
                >
                  {submitting
                    ? "Đang lưu..."
                    : editingId
                    ? "Cập nhật Prompt"
                    : "Lưu Prompt"}
                </Button>
              </Stack>
            </Stack>
          </Box>
        </CardContent>
      </Card>

      <TableContainer component={Paper} variant="outlined">
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>ID</TableCell>
              <TableCell>Tên &amp; Key</TableCell>
              <TableCell>Model / Ver</TableCell>
              <TableCell>System Prompt &amp; Template</TableCell>
              <TableCell>Trạng thái</TableCell>
              <TableCell align="right">Thao tác</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 5, color: "text.secondary" }}>
                  Chưa có prompt nào trong D1
                </TableCell>
              </TableRow>
            ) : (
              items.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell sx={{ color: "text.secondary" }}>#{row.id}</TableCell>
                  <TableCell>
                    <Typography variant="body2" fontWeight={600}>
                      {row.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      key: <code>{row.prompt_key}</code>
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption" sx={{ display: "block" }}>
                      {row.model_name || DEFAULT_MODEL}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      v{row.version ?? 1}
                    </Typography>
                  </TableCell>
                  <TableCell sx={{ maxWidth: 520, py: 1.5 }}>
                    {(() => {
                      const isExpanded = Boolean(expandedPromptIds[row.id]);
                      const sysText = row.system_prompt || "";
                      const tplText = row.user_template || "";
                      const isLong = sysText.length + tplText.length > 260;

                      return (
                        <Box>
                          <Box
                            sx={{
                              p: 1,
                              borderRadius: 1,
                              backgroundColor: "action.hover",
                              border: "1px solid",
                              borderColor: "divider",
                            }}
                          >
                            <Typography
                              variant="caption"
                              color="primary.main"
                              fontWeight={600}
                              sx={{ display: "block", mb: 0.25 }}
                            >
                              System Prompt ({sysText.length} ký tự)
                            </Typography>
                            <Typography
                              variant="caption"
                              color="text.primary"
                              sx={{
                                display: "-webkit-box",
                                WebkitLineClamp: isExpanded ? "unset" : 3,
                                WebkitBoxOrient: "vertical",
                                overflow: isExpanded ? "visible" : "hidden",
                                whiteSpace: "pre-line",
                                lineHeight: 1.5,
                              }}
                            >
                              {sysText}
                            </Typography>
                          </Box>

                          <Box
                            sx={{
                              mt: 1,
                              p: 1,
                              borderRadius: 1,
                              backgroundColor: "background.default",
                              border: "1px solid",
                              borderColor: "divider",
                            }}
                          >
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              fontWeight={600}
                              sx={{ display: "block", mb: 0.25 }}
                            >
                              User Template ({tplText.length} ký tự)
                            </Typography>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{
                                display: "-webkit-box",
                                WebkitLineClamp: isExpanded ? "unset" : 2,
                                WebkitBoxOrient: "vertical",
                                overflow: isExpanded ? "visible" : "hidden",
                                whiteSpace: "pre-line",
                                lineHeight: 1.5,
                              }}
                            >
                              {tplText}
                            </Typography>
                          </Box>

                          {isLong && (
                            <Button
                              type="button"
                              size="small"
                              variant="text"
                              onClick={() => toggleExpandPrompt(row.id)}
                              startIcon={
                                isExpanded ? (
                                  <ExpandLessIcon fontSize="small" />
                                ) : (
                                  <ExpandMoreIcon fontSize="small" />
                                )
                              }
                              sx={{ mt: 0.5, px: 0.75, py: 0.25, fontSize: "0.75rem", textTransform: "none" }}
                            >
                              {isExpanded ? "Thu gọn nội dung" : "Xem đầy đủ nội dung"}
                            </Button>
                          )}
                        </Box>
                      );
                    })()}
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={Number(row.is_active ?? 1) === 1 ? "Active" : "Tắt"}
                      color={Number(row.is_active ?? 1) === 1 ? "success" : "default"}
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Tooltip title="Sửa prompt">
                      <IconButton size="small" color="primary" onClick={() => handleEdit(row)}>
                        <EditOutlinedIcon fontSize="small" />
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
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  );
}
