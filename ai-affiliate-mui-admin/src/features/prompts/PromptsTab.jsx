import React, { useState } from "react";
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import SaveIcon from "@mui/icons-material/Save";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";

const EMPTY_PROMPT = {
  id: null,
  prompt_key: "script_hook_cta",
  name: "",
  model_name: "gemini-2.5-flash",
  version: 1,
  is_active: 1,
  system_prompt: "",
  user_template: "",
};

/**
 * Module quản lý bảng prompts để AI đọc trực tiếp từ D1
 */
export default function PromptsTab({ items, onSave, onDelete }) {
  const [form, setForm] = useState(EMPTY_PROMPT);

  const handleEdit = (row) => {
    setForm({
      id: row.id,
      prompt_key: row.prompt_key,
      name: row.name,
      model_name: row.model_name || "gemini-2.5-flash",
      version: row.version || 1,
      is_active: Number(row.is_active) === 1 ? 1 : 0,
      system_prompt: row.system_prompt || "",
      user_template: row.user_template || "",
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await onSave({
      id: form.id,
      payload: {
        prompt_key: form.prompt_key.trim(),
        name: form.name.trim(),
        model_name: form.model_name.trim(),
        version: Number(form.version || 1),
        is_active: Number(form.is_active),
        system_prompt: form.system_prompt,
        user_template: form.user_template,
      },
    });
    setForm(EMPTY_PROMPT);
  };

  return (
    <Stack spacing={3}>
      <Card variant="outlined" sx={{ borderRadius: 3 }}>
        <CardContent sx={{ p: 3 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2.5 }}>
            <Typography variant="subtitle1">
              {form.id ? `Chỉnh sửa Prompt #${form.id}` : "Tạo Prompt AI mới"}
            </Typography>
            {form.id && (
              <Button size="small" onClick={() => setForm(EMPTY_PROMPT)}>
                Hủy sửa
              </Button>
            )}
          </Stack>

          <Box component="form" onSubmit={handleSubmit}>
            <Grid container spacing={2.5}>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
                  label="Prompt Key"
                  value={form.prompt_key}
                  onChange={(e) => setForm({ ...form, prompt_key: e.target.value })}
                  required
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                <TextField
                  label="Tên gợi nhớ"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4, md: 2 }}>
                <TextField
                  label="Model AI"
                  value={form.model_name}
                  onChange={(e) => setForm({ ...form, model_name: e.target.value })}
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 6, sm: 4, md: 1.5 }}>
                <TextField
                  label="Version"
                  type="number"
                  value={form.version}
                  onChange={(e) => setForm({ ...form, version: e.target.value })}
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 6, sm: 4, md: 1.5 }}>
                <TextField
                  select
                  label="Trạng thái"
                  value={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: Number(e.target.value) })}
                  fullWidth
                >
                  <MenuItem value={1}>Bật (1)</MenuItem>
                  <MenuItem value={0}>Tắt (0)</MenuItem>
                </TextField>
              </Grid>
              <Grid size={{ xs: 12 }}>
                <TextField
                  label="System Prompt"
                  value={form.system_prompt}
                  onChange={(e) => setForm({ ...form, system_prompt: e.target.value })}
                  multiline
                  rows={2}
                  required
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 12 }}>
                <TextField
                  label="User Template (Biến: {{title}}, {{price}}, {{highlights}}, {{hashtags}})"
                  value={form.user_template}
                  onChange={(e) => setForm({ ...form, user_template: e.target.value })}
                  multiline
                  rows={3}
                  required
                  fullWidth
                />
              </Grid>
            </Grid>

            <Box sx={{ mt: 2.5, display: "flex", justifyContent: "flex-end" }}>
              <Button type="submit" variant="contained" startIcon={<SaveIcon />} sx={{ px: 2.5, py: 1 }}>
                {form.id ? "Cập nhật Prompt" : "Lưu Prompt"}
              </Button>
            </Box>
          </Box>
        </CardContent>
      </Card>

      <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 3 }}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>ID</TableCell>
              <TableCell>Key</TableCell>
              <TableCell>Tên Prompt</TableCell>
              <TableCell>Model</TableCell>
              <TableCell>Ver</TableCell>
              <TableCell>Trạng thái</TableCell>
              <TableCell align="right">Thao tác</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} align="center" sx={{ py: 5, color: "text.secondary" }}>
                  Chưa có prompt nào
                </TableCell>
              </TableRow>
            ) : (
              items.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell sx={{ color: "text.secondary" }}>#{row.id}</TableCell>
                  <TableCell sx={{ fontFamily: "monospace" }}>{row.prompt_key}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{row.name}</TableCell>
                  <TableCell>{row.model_name}</TableCell>
                  <TableCell>v{row.version}</TableCell>
                  <TableCell>
                    <Chip
                      label={Number(row.is_active) === 1 ? "Đang bật" : "Đang tắt"}
                      size="small"
                      color={Number(row.is_active) === 1 ? "success" : "default"}
                    />
                  </TableCell>
                  <TableCell align="right">
                    <IconButton size="small" color="primary" onClick={() => handleEdit(row)}>
                      <EditOutlinedIcon fontSize="small" />
                    </IconButton>
                    <IconButton size="small" color="error" onClick={() => onDelete(row.id)}>
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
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
