import React, { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";

const INITIAL_SCHEDULE = {
  name: "",
  prompt_key: "script_hook_cta",
  cron_expr: "* * * * *",
  min_hot_score: 0,
  batch_size: 50,
  target_status: "pending_approval",
  is_active: 1,
};

export default function SchedulesTab({
  schedules = [],
  prompts = [],
  onCreate,
  onToggleActive,
  onDelete,
  onAutoTick,
}) {
  const [form, setForm] = useState(INITIAL_SCHEDULE);

  const safeSchedules = Array.isArray(schedules) ? schedules : [];
  const safePrompts = Array.isArray(prompts) ? prompts : [];

  // Tự động quét & thực thi kịch bản/video đến thời gian định kỳ mà không cần bấm nút
  useEffect(() => {
    if (typeof onAutoTick !== "function") return;
    const timer = window.setInterval(() => {
      onAutoTick();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [onAutoTick]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    await onCreate({
      ...form,
      name: form.name.trim(),
      prompt_key: form.prompt_key.trim() || "script_hook_cta",
      cron_expr: form.cron_expr.trim() || "* * * * *",
      min_hot_score: Number(form.min_hot_score || 0),
      batch_size: Math.min(100, Math.max(1, Number(form.batch_size || 50))),
      target_status: form.target_status || "pending_approval",
      is_active: Number(form.is_active) === 1 ? 1 : 0,
    });
    setForm(INITIAL_SCHEDULE);
  };

  return (
    <Stack spacing={3}>
      <Alert severity="info">
        <strong>Tự động theo lịch Kịch bản / Video:</strong> Hệ thống tự đọc thời gian thực thi
        của từng kịch bản/video đã tạo và tự động sinh nội dung khi tới giờ — không cần bấm nút
        thủ công bên Lịch AI.
      </Alert>

      <Card variant="outlined">
        <CardContent sx={{ p: 3 }}>
          <Typography variant="subtitle1" sx={{ mb: 2.5 }}>
            Cấu hình tự động xử lý kịch bản theo lịch
          </Typography>

          <Box component="form" onSubmit={handleSubmit}>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "1fr",
                  sm: "repeat(2, 1fr)",
                  md: "1.6fr 1.2fr 1.1fr 0.9fr 0.9fr 1.2fr",
                },
                gap: 2,
              }}
            >
              <TextField
                size="small"
                label="Tên cấu hình Lịch AI *"
                placeholder="VD: Tự động tạo kịch bản tới giờ"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />

              <TextField
                size="small"
                select
                label="Prompt AI"
                value={form.prompt_key}
                onChange={(e) => setForm({ ...form, prompt_key: e.target.value })}
              >
                {safePrompts.length === 0 ? (
                  <MenuItem value="script_hook_cta">script_hook_cta</MenuItem>
                ) : (
                  safePrompts.map((pr) => (
                    <MenuItem key={pr.id} value={pr.prompt_key}>
                      {pr.prompt_key} (v{pr.version})
                    </MenuItem>
                  ))
                )}
              </TextField>

              <TextField
                size="small"
                label="Nhịp cron"
                value={form.cron_expr}
                onChange={(e) => setForm({ ...form, cron_expr: e.target.value })}
              />

              <TextField
                size="small"
                type="number"
                inputProps={{ step: "1", min: "0", max: "100" }}
                label="Hot >= điểm"
                value={form.min_hot_score}
                onChange={(e) => setForm({ ...form, min_hot_score: e.target.value })}
              />

              <TextField
                size="small"
                type="number"
                inputProps={{ min: "1", max: "100" }}
                label="Số SP / lượt"
                value={form.batch_size}
                onChange={(e) => setForm({ ...form, batch_size: e.target.value })}
              />

              <TextField
                size="small"
                select
                label="Trạng thái khi xong"
                value={form.target_status}
                onChange={(e) => setForm({ ...form, target_status: e.target.value })}
              >
                <MenuItem value="pending_approval">pending_approval (Chờ duyệt)</MenuItem>
                <MenuItem value="draft">draft (Bản nháp)</MenuItem>
                <MenuItem value="scheduled">scheduled (Đã lên lịch)</MenuItem>
              </TextField>
            </Box>

            <Box sx={{ mt: 2, display: "flex", justifyContent: "flex-end" }}>
              <Button type="submit" variant="contained" startIcon={<AddIcon />}>
                Lưu cấu hình tự động
              </Button>
            </Box>
          </Box>
        </CardContent>
      </Card>

      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>ID</TableCell>
              <TableCell>Tên cấu hình</TableCell>
              <TableCell>Prompt / Cron</TableCell>
              <TableCell align="right">Hot &gt;= / Lượt</TableCell>
              <TableCell>Trạng thái khi xong</TableCell>
              <TableCell>Tiến độ tự động gần nhất</TableCell>
              <TableCell align="center">Bật/Tắt</TableCell>
              <TableCell align="right">Xóa</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {safeSchedules.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} align="center" sx={{ py: 4, color: "text.secondary" }}>
                  Chưa có cấu hình Lịch AI nào
                </TableCell>
              </TableRow>
            ) : (
              safeSchedules.map((sch) => {
                const isOn = Number(sch.is_active) === 1;
                return (
                  <TableRow key={sch.id} hover>
                    <TableCell>#{sch.id}</TableCell>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>
                        {sch.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {sch.last_run_summary || "-"}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontFamily: "monospace" }}>
                        {sch.prompt_key}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {sch.cron_expr}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2">
                        &gt;= {Number(sch.min_hot_score || 0)}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Tối đa {Number(sch.batch_size || 50)} kịch bản
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={sch.target_status || "pending_approval"}
                        color="success"
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={sch.last_run_status || "idle"}
                        color={
                          sch.last_run_status === "failed"
                            ? "error"
                            : sch.last_run_status === "success"
                            ? "primary"
                            : "default"
                        }
                      />
                      {sch.last_run_at && (
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                          {sch.last_run_at}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell align="center">
                      <Switch
                        size="small"
                        checked={isOn}
                        onChange={() => onToggleActive(sch)}
                      />
                    </TableCell>
                    <TableCell align="right">
                      <Tooltip title="Xóa cấu hình">
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => onDelete(sch.id)}
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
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
