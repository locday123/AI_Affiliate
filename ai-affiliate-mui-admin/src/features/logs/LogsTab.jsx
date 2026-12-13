import React from "react";
import {
  Chip,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from "@mui/material";

/**
 * Module hiển thị nhật ký xuất bản từ bảng publish_logs
 */
export default function LogsTab({ items }) {
  return (
    <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 3 }}>
      <Table>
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
          {items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7} align="center" sx={{ py: 5, color: "text.secondary" }}>
                Chưa có nhật ký đăng nào
              </TableCell>
            </TableRow>
          ) : (
            items.map((row) => (
              <TableRow key={row.id} hover>
                <TableCell sx={{ color: "text.secondary" }}>#{row.id}</TableCell>
                <TableCell>Video #{row.video_id}</TableCell>
                <TableCell>{row.target_platform}</TableCell>
                <TableCell align="right">{row.attempt_no}</TableCell>
                <TableCell>
                  <Chip label={row.status} size="small" />
                </TableCell>
                <TableCell sx={{ color: "error.main" }}>{row.error_detail || "-"}</TableCell>
                <TableCell>{row.created_at}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
