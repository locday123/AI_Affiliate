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
import AddIcon from "@mui/icons-material/Add";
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
 * Module quản lý bảng products: form thoáng, nhãn đầy đủ, bảng dữ liệu rõ nét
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
    <Stack spacing={3}>
      <Card variant="outlined" sx={{ borderRadius: 3 }}>
        <CardContent sx={{ p: 3 }}>
          <Typography variant="subtitle1" sx={{ mb: 2.5 }}>
            Thêm sản phẩm mới
          </Typography>

          <Box component="form" onSubmit={handleSubmit}>
            <Grid container spacing={2.5}>
              <Grid size={{ xs: 12, md: 6 }}>
                <TextField
                  label="Tên sản phẩm"
                  placeholder="VD: Đèn bàn học chống cận cảm ứng"
                  value={form.title}
                  onChange={handleChange("title")}
                  required
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                <TextField
                  select
                  label="Nguồn"
                  value={form.source}
                  onChange={handleChange("source")}
                  fullWidth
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
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                <TextField
                  label="Lượt bán"
                  type="number"
                  value={form.sales_count}
                  onChange={handleChange("sales_count")}
                  fullWidth
                />
              </Grid>

              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
                  select
                  label="Trạng thái"
                  value={form.status}
                  onChange={handleChange("status")}
                  fullWidth
                >
                  <MenuItem value="new">new (Mới)</MenuItem>
                  <MenuItem value="analyzing">analyzing (Đang phân tích)</MenuItem>
                  <MenuItem value="ready">ready (Sẵn sàng)</MenuItem>
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                <TextField
                  label="Link sản phẩm"
                  placeholder="https://..."
                  value={form.source_url}
                  onChange={handleChange("source_url")}
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 12, md: 5 }}>
                <TextField
                  label="Điểm nổi bật / Mô tả ngắn"
                  placeholder="Ưu điểm chính để AI viết hook & kịch bản..."
                  value={form.description}
                  onChange={handleChange("description")}
                  fullWidth
                />
              </Grid>
            </Grid>

            <Box sx={{ mt: 2.5, display: "flex", justifyContent: "flex-end" }}>
              <Button
                type="submit"
                variant="contained"
                startIcon={<AddIcon />}
                disabled={submitting}
                sx={{ px: 2.5, py: 1 }}
              >
                {submitting ? "Đang lưu..." : "Lưu sản phẩm"}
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
              <TableCell>Tên sản phẩm</TableCell>
              <TableCell>Nguồn</TableCell>
              <TableCell align="right">Giá bán</TableCell>
              <TableCell align="right">Lượt bán</TableCell>
              <TableCell>Trạng thái</TableCell>
              <TableCell align="right">Thao tác</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} align="center" sx={{ py: 5, color: "text.secondary" }}>
                  Chưa có sản phẩm nào trong database. Hãy thêm sản phẩm đầu tiên ở form phía trên.
                </TableCell>
              </TableRow>
            ) : (
              items.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell sx={{ color: "text.secondary" }}>#{row.id}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{row.title}</TableCell>
                  <TableCell>{row.source}</TableCell>
                  <TableCell align="right">
                    {Number(row.price || 0).toLocaleString("vi-VN")} đ
                  </TableCell>
                  <TableCell align="right">{Number(row.sales_count || 0).toLocaleString("vi-VN")}</TableCell>
                  <TableCell>
                    <Chip label={row.status} size="small" color="primary" variant="outlined" />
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
    </Stack>
  );
}
