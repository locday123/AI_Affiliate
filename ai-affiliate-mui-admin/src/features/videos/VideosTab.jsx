import React, { useMemo, useState } from "react";
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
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
  product_id: "",
  title_caption: "",
  status: "draft",
  hook_text: "",
  script_body: "",
  cta_text: "",
};

/**
 * Module quản lý bảng videos (kịch bản & video): chọn sản phẩm từ danh sách hiện có
 */
export default function VideosTab({ items, products = [], onCreate, onDelete }) {
  const [form, setForm] = useState(INITIAL_FORM);

  const productMap = useMemo(() => {
    const map = new Map();
    products.forEach((p) => {
      map.set(Number(p.id), p);
    });
    return map;
  }, [products]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.product_id) return;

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
    <Stack spacing={3}>
      <Card variant="outlined">
        <CardContent sx={{ p: 3 }}>
          <Typography variant="subtitle1" sx={{ mb: 2.5 }}>
            Tạo bản nháp Kịch bản / Video
          </Typography>
          <Box component="form" onSubmit={handleSubmit}>
            <Stack spacing={2.5}>
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "1fr",
                    md: "1.4fr 1.8fr 1.1fr",
                  },
                  gap: 2.5,
                }}
              >
                <TextField
                  select
                  label="Sản phẩm"
                  value={form.product_id}
                  onChange={(e) => setForm({ ...form, product_id: e.target.value })}
                  required
                  fullWidth
                  helperText={
                    products.length === 0
                      ? "Chưa có sản phẩm nào — hãy thêm ở tab Sản phẩm trước"
                      : undefined
                  }
                >
                  {products.length === 0 ? (
                    <MenuItem value="" disabled>
                      Không có sản phẩm nào
                    </MenuItem>
                  ) : (
                    products.map((product) => (
                      <MenuItem key={product.id} value={String(product.id)}>
                        #{product.id} — {product.title}
                      </MenuItem>
                    ))
                  )}
                </TextField>
                <TextField
                  label="Tiêu đề / Caption"
                  value={form.title_caption}
                  onChange={(e) => setForm({ ...form, title_caption: e.target.value })}
                  fullWidth
                />
                <TextField
                  select
                  label="Trạng thái"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  fullWidth
                >
                  <MenuItem value="draft">draft</MenuItem>
                  <MenuItem value="pending_approval">pending_approval</MenuItem>
                  <MenuItem value="scheduled">scheduled</MenuItem>
                  <MenuItem value="published">published</MenuItem>
                </TextField>
              </Box>

              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "1fr",
                    md: "repeat(3, 1fr)",
                  },
                  gap: 2.5,
                }}
              >
                <TextField
                  label="Hook (3s đầu)"
                  value={form.hook_text}
                  onChange={(e) => setForm({ ...form, hook_text: e.target.value })}
                  multiline
                  rows={2}
                  fullWidth
                />
                <TextField
                  label="Script Body"
                  value={form.script_body}
                  onChange={(e) => setForm({ ...form, script_body: e.target.value })}
                  multiline
                  rows={2}
                  fullWidth
                />
                <TextField
                  label="CTA"
                  value={form.cta_text}
                  onChange={(e) => setForm({ ...form, cta_text: e.target.value })}
                  multiline
                  rows={2}
                  fullWidth
                />
              </Box>
            </Stack>

            <Box sx={{ mt: 2.5, display: "flex", justifyContent: "flex-end" }}>
              <Button
                type="submit"
                variant="contained"
                startIcon={<AddIcon />}
                disabled={!form.product_id}
                sx={{ px: 2.5, py: 1 }}
              >
                Lưu Kịch bản / Video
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
              <TableCell>Sản phẩm</TableCell>
              <TableCell>Caption & Hook</TableCell>
              <TableCell>Trạng thái</TableCell>
              <TableCell align="right">Thao tác</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} align="center" sx={{ py: 5, color: "text.secondary" }}>
                  Chưa có kịch bản/video nào
                </TableCell>
              </TableRow>
            ) : (
              items.map((row) => {
                const matchedProduct = productMap.get(Number(row.product_id));
                return (
                  <TableRow key={row.id} hover>
                    <TableCell sx={{ color: "text.secondary" }}>#{row.id}</TableCell>
                    <TableCell sx={{ fontWeight: 500 }}>
                      {matchedProduct
                        ? `#${matchedProduct.id} — ${matchedProduct.title}`
                        : `SP #${row.product_id}`}
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>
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
                );
              })
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  );
}
