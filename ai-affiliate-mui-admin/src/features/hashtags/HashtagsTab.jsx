import React, { useState } from "react";
import {
  Box,
  Button,
  Card,
  CardContent,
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
      <Card variant="outlined">
        <CardContent sx={{ p: 3 }}>
          <Typography variant="subtitle1" sx={{ mb: 2.5 }}>
            Thêm Hashtag mới
          </Typography>
          <Box component="form" onSubmit={handleSubmit}>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "1fr",
                  sm: "repeat(2, 1fr)",
                  md: "1.4fr 1.2fr 1.4fr 1fr",
                },
                gap: 2.5,
              }}
            >
              <TextField name="hashtag_hashtag_1"
                label="Hashtag"
                value={form.tag}
                onChange={(e) => setForm({ ...form, tag: e.target.value })}
                placeholder="#reviewcongnghe"
                required
                fullWidth
              />
              <TextField name="hashtag_ph_n_lo_i_2"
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
                label="Ngách"
                value={form.niche}
                onChange={(e) => setForm({ ...form, niche: e.target.value })}
                placeholder="Gia dụng, Công nghệ..."
                fullWidth
              />
              <TextField name="hashtag_i_m_t_ng_tr_ng_3"
                label="Điểm tăng trưởng"
                type="number"
                inputProps={{ step: "0.1" }}
                value={form.growth_score}
                onChange={(e) => setForm({ ...form, growth_score: e.target.value })}
                fullWidth
              />
            </Box>

            <Box sx={{ mt: 2.5, display: "flex", justifyContent: "flex-end" }}>
              <Button type="submit" variant="contained" startIcon={<AddIcon />} sx={{ px: 2.5, py: 1 }}>
                Lưu Hashtag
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
    </Stack>
  );
}
