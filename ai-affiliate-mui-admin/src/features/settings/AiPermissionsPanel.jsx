import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import { d1Api } from "../../services/d1Api.js";

const MODE_LABELS = {
  off: { label: "Tắt", color: "error" },
  propose: { label: "Chờ duyệt", color: "warning" },
  auto: { label: "Tự chạy", color: "success" },
};

export default function AiPermissionsPanel({ active, onNotify }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [savingKey, setSavingKey] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await d1Api.listAiPermissions();
      setItems(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      onNotify?.(`Không tải được bảng quyền AI: ${err?.message || err}`, "error");
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    if (active) load();
  }, [active, load]);

  const grouped = useMemo(() => {
    const map = new Map();
    for (const row of items) {
      const cat = row.category || "Chung";
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat).push(row);
    }
    return Array.from(map.entries());
  }, [items]);

  const handleUpdate = async (toolName, patch) => {
    setSavingKey(toolName);
    try {
      const res = await d1Api.updateAiPermission(toolName, patch);
      const updated = res?.data;
      setItems((prev) =>
        prev.map((row) => (row.tool_name === toolName ? { ...row, ...(updated || patch) } : row))
      );
      onNotify?.(`Đã cập nhật quyền "${toolName}"`, "success");
    } catch (err) {
      onNotify?.(`Lỗi cập nhật quyền "${toolName}": ${err?.message || err}`, "error");
    } finally {
      setSavingKey("");
    }
  };

  if (loading && items.length === 0) {
    return (
      <Stack alignItems="center" py={5} spacing={1}>
        <CircularProgress size={26} />
        <Typography variant="caption" color="text.secondary">
          Đang tải bảng quyền AI từ D1...
        </Typography>
      </Stack>
    );
  }

  return (
    <Stack spacing={2}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
        <Box>
          <Typography variant="subtitle2" fontWeight={700}>
            Phân quyền động cho Trợ lý AI (D1: ai_permissions)
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Chọn mức quyền cho từng hành động: Tắt (chặn hẳn) · Chờ duyệt (đề xuất trên khung chat) · Tự chạy
          </Typography>
        </Box>
        <Button size="small" variant="outlined" startIcon={<RefreshIcon />} onClick={load} disabled={loading}>
          Làm mới
        </Button>
      </Stack>

      {grouped.map(([category, rows]) => (
        <Paper key={category} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
          <Typography variant="caption" fontWeight={700} color="primary" sx={{ display: "block", mb: 1 }}>
            {category.toUpperCase()} ({rows.length})
          </Typography>
          <Stack spacing={1}>
            {rows.map((row) => {
              const modeMeta = MODE_LABELS[row.mode] || MODE_LABELS.propose;
              const isSaving = savingKey === row.tool_name;
              return (
                <Stack
                  key={row.tool_name}
                  direction={{ xs: "column", sm: "row" }}
                  alignItems={{ xs: "flex-start", sm: "center" }}
                  justifyContent="space-between"
                  spacing={1}
                  sx={{
                    p: 1,
                    borderRadius: 1.5,
                    bgcolor: "action.hover",
                    opacity: isSaving ? 0.65 : 1,
                  }}
                >
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap">
                      <Typography variant="body2" fontWeight={600}>
                        {row.label}
                      </Typography>
                      <Chip
                        size="small"
                        label={row.tool_name}
                        sx={{ height: 18, fontSize: "0.65rem", fontFamily: "monospace" }}
                      />
                      <Chip
                        size="small"
                        color={modeMeta.color}
                        variant="outlined"
                        label={modeMeta.label}
                        sx={{ height: 18, fontSize: "0.65rem" }}
                      />
                    </Stack>
                    {row.description && (
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.25 }}>
                        {row.description}
                      </Typography>
                    )}
                  </Box>

                  <Stack direction="row" spacing={1} alignItems="center">
                    <TextField
                      size="small"
                      type="number"
                      label="Giới hạn/ngày"
                      value={row.max_per_day ?? ""}
                      placeholder="∞"
                      onChange={(e) => {
                        const val = e.target.value;
                        setItems((prev) =>
                          prev.map((x) =>
                            x.tool_name === row.tool_name ? { ...x, max_per_day: val === "" ? null : Number(val) } : x
                          )
                        );
                      }}
                      onBlur={(e) => {
                        const val = e.target.value;
                        handleUpdate(row.tool_name, { max_per_day: val === "" ? null : Number(val) });
                      }}
                      sx={{ width: 105 }}
                      inputProps={{ min: 0 }}
                    />

                    <ToggleButtonGroup
                      size="small"
                      exclusive
                      value={row.mode}
                      onChange={(_, nextMode) => {
                        if (!nextMode || nextMode === row.mode) return;
                        handleUpdate(row.tool_name, { mode: nextMode });
                      }}
                    >
                      <ToggleButton value="off" color="error" sx={{ fontSize: "0.7rem", px: 1 }}>
                        Tắt
                      </ToggleButton>
                      <ToggleButton value="propose" color="warning" sx={{ fontSize: "0.7rem", px: 1 }}>
                        Duyệt
                      </ToggleButton>
                      <ToggleButton value="auto" color="success" sx={{ fontSize: "0.7rem", px: 1 }}>
                        Auto
                      </ToggleButton>
                    </ToggleButtonGroup>
                  </Stack>
                </Stack>
              );
            })}
          </Stack>
        </Paper>
      ))}
    </Stack>
  );
}
