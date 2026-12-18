import React from "react";
import {
  Box,
  Chip,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";

export default function LogsTab({ items = [] }) {
  const safeItems = Array.isArray(items) ? items : [];

  return (
    <>
      {/* Mobile card list */}
      <Stack spacing={1.25} sx={{ display: { xs: "flex", sm: "none" } }}>
        {safeItems.length === 0 ? (
          <Paper variant="outlined" sx={{ p: 4, textAlign: "center", color: "text.secondary" }}>
            Chưa có nhật ký đăng nào
          </Paper>
        ) : (
          safeItems.map((row) => (
            <Paper key={row.id} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="subtitle2" fontWeight={700}>
                    Video #{row.video_id}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Log #{row.id} · {row.target_platform || "-"} · Lần thử {row.attempt_no ?? 1}
                  </Typography>
                </Box>
                <Chip label={row.status} size="small" />
              </Stack>
              {row.error_detail ? (
                <Typography
                  variant="caption"
                  sx={{ display: "block", mt: 0.75, color: "error.main", wordBreak: "break-word" }}
                >
                  {row.error_detail}
                </Typography>
              ) : null}
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                {row.created_at}
              </Typography>
            </Paper>
          ))
        )}
      </Stack>

      {/* Tablet & Desktop table */}
      <TableContainer
        component={Paper}
        variant="outlined"
        sx={{ display: { xs: "none", sm: "block" }, overflowX: "auto" }}
      >
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>ID</TableCell>
              <TableCell>Video ID</TableCell>
              <TableCell>Nền tảng</TableCell>
              <TableCell align="right">Lần thử</TableCell>
              <TableCell>Trạng thái</TableCell>
              <TableCell>Lỗi</TableCell>
              <TableCell>Thời gian</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {safeItems.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} align="center" sx={{ py: 5, color: "text.secondary" }}>
                  Chưa có nhật ký đăng nào
                </TableCell>
              </TableRow>
            ) : (
              safeItems.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell sx={{ color: "text.secondary", whiteSpace: "nowrap" }}>#{row.id}</TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>Video #{row.video_id}</TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{row.target_platform}</TableCell>
                  <TableCell align="right">{row.attempt_no}</TableCell>
                  <TableCell>
                    <Chip label={row.status} size="small" />
                  </TableCell>
                  <TableCell sx={{ color: "error.main", maxWidth: 280, wordBreak: "break-word" }}>
                    {row.error_detail || "-"}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{row.created_at}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </>
  );
}
