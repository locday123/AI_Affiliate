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
  title: "",
  source: "manual",
  price: 0,
  sales_count: 0,
  source_url: "",
  status: "new",
  description: "",
};

/**
 * Module quản lý bảng products bằng Material-UI
 */
export default function ProductsTab({ items, onCreate, onDelete }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onCreate({
        title: form.title.trim(),
        source: form.source,
        price: Number(form.price || 0),
        sales_count: Number(form.sales_count || 0),
        source_url: form.source_url.trim() || null,
        status: form.status,
        description: form.description.trim() || null,
      });
      setForm(INITIAL_FORM);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
        <CardContent>
          <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
            Thêm sản phẩm mới
          </Typography>
          <Box component="form" onSubmit={handleSubmit}>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, md: 4 }}>
                <TextField
                  label="Tên sản phẩm"
                  value={form.title}
                  onChange={handleChange("title")}
                  required
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                <TextField
                  select
                  label="Nguồn"
                  value={form.source}
                  onChange={handleChange("source")}
                  fullWidth
                  size="small"
                >
                  <MenuItem value="manual">manual</MenuItem>
                  <MenuItem value="shopee">shopee</MenuItem>
                  <MenuItem value="tiktok">tiktok</MenuItem>
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                <TextField
                  label="Giá bán (VND)"
                  type="number"
                  value={form.price}
                  onChange={handleChange("price")}
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                <TextField
                  label="Lượt bán"
                  type="number"
                  value={form.sales_count}
                  onChange={handleChange("sales_count")}
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                <TextField
                  select
                  label="Trạng thái"
                  value={form.status}
                  onChange={handleChange("status")}
                  fullWidth
                  size="small"
                >
                  <MenuItem value="new">new</MenuItem>
                  <MenuItem value="analyzing">analyzing</MenuItem>
                  <MenuItem value="ready">ready</MenuItem>
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <TextField
                  label="Link sản phẩm"
                  value={form.source_url}
                  onChange={handleChange("source_url")}
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <TextField
                  label="Điểm nổi bật / Mô tả"
                  value={form.description}
                  onChange={handleChange("description")}
                  fullWidth
                  size="small"
                />
              </Grid>
            </Grid>
            <Button
              type="submit"
              variant="contained"
              disabled={submitting}
              sx={{ mt: 2 }}
            >
              {submitting ? "Đang lưu..." : "Lưu sản phẩm"}
            </Button>
          </Box>
        </CardContent>
      </Card>

      <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2.5 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>ID</TableCell>
              <TableCell>Tên sản phẩm</TableCell>
              <TableCell>Nguồn</TableCell>
              <TableCell align="right">Giá</TableCell>
              <TableCell align="right">Lượt bán</TableCell>
              <TableCell>Trạng thái</TableCell>
              <TableCell align="right">Xóa</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} align="center" sx={{ py: 4, color: "text.secondary" }}>
                  Chưa có sản phẩm nào
                </TableCell>
              </TableRow>
            ) : (
              items.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell>#{row.id}</TableCell>
                  <TableCell sx={{ fontWeight: 500 }}>{row.title}</TableCell>
                  <TableCell>{row.source}</TableCell>
                  <TableCell align="right">
                    {Number(row.price || 0).toLocaleString("vi-VN")} đ
                  </TableCell>
                  <TableCell align="right">{row.sales_count || 0}</TableCell>
                  <TableCell>
                    <Chip label={row.status} size="small" color="primary" variant="outlined" />
                  </TableCell>
                  <TableCell align="right">
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => onDelete(row.id)}
                    >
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
