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
    <Stack spacing={3}>
      <Card variant="outlined" sx={{ borderRadius: 3 }}>
        <CardContent sx={{ p: 3 }}>
          <Typography variant="subtitle1" sx={{ mb: 2.5 }}>
            Thêm Hashtag mới
          </Typography>
          <Box component="form" onSubmit={handleSubmit}>
            <Grid container spacing={2.5}>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
                  label="Hashtag"
                  value={form.tag}
                  onChange={(e) => setForm({ ...form, tag: e.target.value })}
                  placeholder="#reviewcongnghe"
                  required
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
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
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
                  label="Ngách"
                  value={form.niche}
                  onChange={(e) => setForm({ ...form, niche: e.target.value })}
                  placeholder="Gia dụng, Công nghệ..."
                  fullWidth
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
                />
              </Grid>
            </Grid>

            <Box sx={{ mt: 2.5, display: "flex", justifyContent: "flex-end" }}>
              <Button type="submit" variant="contained" startIcon={<AddIcon />} sx={{ px: 2.5, py: 1 }}>
                Lưu Hashtag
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
              <TableCell>Hashtag</TableCell>
              <TableCell>Phân loại</TableCell>
              <TableCell>Ngách</TableCell>
              <TableCell align="right">Điểm</TableCell>
              <TableCell align="right">Thao tác</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 5, color: "text.secondary" }}>
                  Chưa có hashtag nào trong kho
                </TableCell>
              </TableRow>
            ) : (
              items.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell sx={{ color: "text.secondary" }}>#{row.id}</TableCell>
                  <TableCell sx={{ fontWeight: 600, color: "primary.light" }}>{row.tag}</TableCell>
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
    </Stack>
  );
}
