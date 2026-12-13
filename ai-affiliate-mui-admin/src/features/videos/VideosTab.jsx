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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";

const INITIAL_FORM = {
  product_id: "",
  title_caption: "",
  status: "draft",
  hook_text: "",
  script_body: "",
  cta_text: "",
};

/**
 * Module quản lý bảng videos (kịch bản & video) bằng Material-UI
 */
export default function VideosTab({ items, onCreate, onDelete }) {
  const [form, setForm] = useState(INITIAL_FORM);

  const handleSubmit = async (e) => {
    e.preventDefault();
    await onCreate({
      product_id: Number(form.product_id),
      title_caption: form.title_caption.trim() || null,
      status: form.status,
      hook_text: form.hook_text.trim() || null,
      script_body: form.script_body.trim() || null,
      cta_text: form.cta_text.trim() || null,
    });
    setForm(INITIAL_FORM);
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
        <CardContent>
          <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
            Tạo bản nháp Kịch bản / Video
          </Typography>
          <Box component="form" onSubmit={handleSubmit}>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Product ID"
                  type="number"
                  value={form.product_id}
                  onChange={(e) => setForm({ ...form, product_id: e.target.value })}
                  required
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Tiêu đề / Caption"
                  value={form.title_caption}
                  onChange={(e) => setForm({ ...form, title_caption: e.target.value })}
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  select
                  label="Trạng thái"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  fullWidth
                  size="small"
                >
                  <MenuItem value="draft">draft</MenuItem>
                  <MenuItem value="pending_approval">pending_approval</MenuItem>
                  <MenuItem value="scheduled">scheduled</MenuItem>
                  <MenuItem value="published">published</MenuItem>
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <TextField
                  label="Hook (3s đầu)"
                  value={form.hook_text}
                  onChange={(e) => setForm({ ...form, hook_text: e.target.value })}
                  multiline
                  rows={2}
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <TextField
                  label="Script Body"
                  value={form.script_body}
                  onChange={(e) => setForm({ ...form, script_body: e.target.value })}
                  multiline
                  rows={2}
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <TextField
                  label="CTA"
                  value={form.cta_text}
                  onChange={(e) => setForm({ ...form, cta_text: e.target.value })}
                  multiline
                  rows={2}
                  fullWidth
                  size="small"
                />
              </Grid>
            </Grid>
            <Button type="submit" variant="contained" sx={{ mt: 2 }}>
              Lưu Kịch bản / Video
            </Button>
          </Box>
        </CardContent>
      </Card>

      <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2.5 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>ID</TableCell>
              <TableCell>Product ID</TableCell>
              <TableCell>Caption & Hook</TableCell>
              <TableCell>Trạng thái</TableCell>
              <TableCell align="right">Xóa</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} align="center" sx={{ py: 4, color: "text.secondary" }}>
                  Chưa có kịch bản/video nào
                </TableCell>
              </TableRow>
            ) : (
              items.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell>#{row.id}</TableCell>
                  <TableCell>SP #{row.product_id}</TableCell>
                  <TableCell>
                    <Typography variant="body2" fontWeight={500}>
                      {row.title_caption || "(Chưa có caption)"}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {row.hook_text || ""}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip label={row.status} size="small" color="warning" variant="outlined" />
                  </TableCell>
                  <TableCell align="right">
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
    </Box>
  );
}
