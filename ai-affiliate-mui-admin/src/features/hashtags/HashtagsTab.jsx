import React, { useState } from "react";
import {
  Box,
  Button,
  Card,
  CardContent,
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
  tag: "",
  category: "niche",
  niche: "",
  growth_score: 8.5,
};

/**
 * Module quản lý bảng hashtags bằng Material-UI
 */
export default function HashtagsTab({ items, onCreate, onDelete }) {
  const [form, setForm] = useState(INITIAL_FORM);

  const handleSubmit = async (e) => {
    e.preventDefault();
    let tag = form.tag.trim();
    if (tag && !tag.startsWith("#")) tag = `#${tag}`;

    await onCreate({
      tag,
      category: form.category,
      niche: form.niche.trim() || null,
      growth_score: Number(form.growth_score || 0),
      is_active: 1,
    });
    setForm(INITIAL_FORM);
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
        <CardContent>
          <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
            Thêm Hashtag mới
          </Typography>
          <Box component="form" onSubmit={handleSubmit}>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
                  label="Hashtag"
                  value={form.tag}
                  onChange={(e) => setForm({ ...form, tag: e.target.value })}
                  placeholder="#reviewcongnghe"
                  required
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
                  select
                  label="Phân loại"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  fullWidth
                  size="small"
                >
                  <MenuItem value="trend">trend (Xu hướng)</MenuItem>
                  <MenuItem value="niche">niche (Ngách)</MenuItem>
                  <MenuItem value="conversion">conversion (Chuyển đổi)</MenuItem>
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
                  label="Ngách"
                  value={form.niche}
                  onChange={(e) => setForm({ ...form, niche: e.target.value })}
                  placeholder="Gia dụng, Công nghệ..."
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
                  label="Điểm tăng trưởng"
                  type="number"
                  inputProps={{ step: "0.1" }}
                  value={form.growth_score}
                  onChange={(e) => setForm({ ...form, growth_score: e.target.value })}
                  fullWidth
                  size="small"
                />
              </Grid>
            </Grid>
            <Button type="submit" variant="contained" sx={{ mt: 2 }}>
              Lưu Hashtag
            </Button>
          </Box>
        </CardContent>
      </Card>

      <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2.5 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>ID</TableCell>
              <TableCell>Tag</TableCell>
              <TableCell>Phân loại</TableCell>
              <TableCell>Ngách</TableCell>
              <TableCell align="right">Điểm</TableCell>
              <TableCell align="right">Xóa</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 4, color: "text.secondary" }}>
                  Chưa có hashtag nào
                </TableCell>
              </TableRow>
            ) : (
              items.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell>#{row.id}</TableCell>
                  <TableCell sx={{ fontWeight: 600, color: "primary.main" }}>{row.tag}</TableCell>
                  <TableCell>{row.category}</TableCell>
                  <TableCell>{row.niche || "-"}</TableCell>
                  <TableCell align="right">{row.growth_score ?? 0}</TableCell>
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
