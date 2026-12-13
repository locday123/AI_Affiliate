import React, { useState } from "react";
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  IconButton,
  InputAdornment,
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
  price: "0",
  sales_count: "0",
  source_url: "",
  status: "new",
  description: "",
};

/**
 * Chuẩn hóa chuỗi chỉ giữ chữ số và định dạng dấu chấm phân cách hàng nghìn kiểu VND (vd: 432.234.324)
 */
function formatVndDigits(rawValue) {
  const digitsOnly = String(rawValue ?? "").replace(/\D/g, "");
  if (!digitsOnly) return "";
  const normalized = digitsOnly.replace(/^0+(?=\d)/, "");
  return Number(normalized).toLocaleString("vi-VN");
}

/**
 * Chuyển chuỗi đã định dạng dấu chấm (vd: "432.234.324") về số nguyên sạch để lưu vào database
 */
function parseFormattedNumber(formattedValue) {
  const digitsOnly = String(formattedValue ?? "").replace(/\D/g, "");
  return digitsOnly ? Number(digitsOnly) : 0;
}

/**
 * Module quản lý bảng products: định dạng dấu chấm hàng nghìn theo chuẩn VND khi nhập
 */
export default function ProductsTab({ items, onCreate, onDelete }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleFormattedNumberChange = (field) => (e) => {
    const formatted = formatVndDigits(e.target.value);
    setForm((prev) => ({ ...prev, [field]: formatted }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onCreate({
        title: form.title.trim(),
        source: form.source,
        price: parseFormattedNumber(form.price),
        sales_count: parseFormattedNumber(form.sales_count),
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
      <Card variant="outlined">
        <CardContent sx={{ p: 3 }}>
          <Typography variant="subtitle1" sx={{ mb: 2.5 }}>
            Thêm sản phẩm mới
          </Typography>

          <Box component="form" onSubmit={handleSubmit}>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "1fr",
                  md: "2fr 1fr 1fr 1fr",
                },
                gap: 2.5,
                mb: 2.5,
              }}
            >
              <TextField
                label="Tên sản phẩm"
                placeholder="VD: Đèn bàn học chống cận cảm ứng"
                value={form.title}
                onChange={handleChange("title")}
                required
                fullWidth
              />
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
              <TextField
                label="Giá bán (VND)"
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={form.price}
                onChange={handleFormattedNumberChange("price")}
                slotProps={{
                  input: {
                    endAdornment: <InputAdornment position="end">₫</InputAdornment>,
                  },
                }}
                fullWidth
              />
              <TextField
                label="Lượt bán"
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={form.sales_count}
                onChange={handleFormattedNumberChange("sales_count")}
                fullWidth
              />
            </Box>

            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "1fr",
                  md: "1fr 1.4fr 1.6fr",
                },
                gap: 2.5,
              }}
            >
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
              <TextField
                label="Link sản phẩm"
                placeholder="https://..."
                value={form.source_url}
                onChange={handleChange("source_url")}
                fullWidth
              />
              <TextField
                label="Điểm nổi bật / Mô tả ngắn"
                placeholder="Ưu điểm chính để AI viết hook & kịch bản..."
                value={form.description}
                onChange={handleChange("description")}
                fullWidth
              />
            </Box>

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

      <TableContainer component={Paper} variant="outlined">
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
                  Chưa có sản phẩm nào trong database. Hãy thêm sản phẩm mới ở form phía trên.
                </TableCell>
              </TableRow>
            ) : (
              items.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell sx={{ color: "text.secondary" }}>#{row.id}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{row.title}</TableCell>
                  <TableCell>{row.source}</TableCell>
                  <TableCell align="right">
                    {Number(row.price || 0).toLocaleString("vi-VN")} ₫
                  </TableCell>
                  <TableCell align="right">
                    {Number(row.sales_count || 0).toLocaleString("vi-VN")}
                  </TableCell>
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
