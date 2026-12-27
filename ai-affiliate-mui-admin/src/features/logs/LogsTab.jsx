import React, { useEffect, useState } from "react";
import {
  Box,
  Button,
  Chip,
  Paper,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Typography,
} from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import { d1Api } from "../../services/d1Api.js";

const ACTOR_META = {
  ai: { label: "AI", color: "primary" },
  user: { label: "Bạn", color: "warning" },
  system: { label: "Hệ thống", color: "default" },
};

export default function LogsTab({ items = [] }) {
  const safeItems = Array.isArray(items) ? items : [];
  const [tab, setTab] = useState(0);
  const [decisions, setDecisions] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadDecisions = async () => {
    setLoading(true);
    try {
      const res = await d1Api.listDecisionLogs({ limit: 120 });
      setDecisions(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setDecisions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 1) loadDecisions();
  }, [tab]);

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.5} spacing={1}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ minHeight: 36 }}>
          <Tab label={`Nhật ký đăng (${safeItems.length})`} sx={{ minHeight: 36, fontSize: "0.78rem", fontWeight: 600 }} />
          <Tab label={`Quyết định AI & Tay (${decisions.length})`} sx={{ minHeight: 36, fontSize: "0.78rem", fontWeight: 600 }} />
        </Tabs>
        {tab === 1 && (
          <Button size="small" variant="outlined" startIcon={<RefreshIcon />} onClick={loadDecisions} disabled={loading}>
            Làm mới
          </Button>
        )}
      </Stack>

      {tab === 0 ? (
        <>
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
      ) : (
        <TableContainer component={Paper} variant="outlined" sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>ID</TableCell>
                <TableCell>Tác nhân</TableCell>
                <TableCell>Hành động</TableCell>
                <TableCell>Đối tượng</TableCell>
                <TableCell>Lý do</TableCell>
                <TableCell>Thời gian</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {decisions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 5, color: "text.secondary" }}>
                    {loading ? "Đang tải..." : "Chưa có nhật ký quyết định AI / Người dùng"}
                  </TableCell>
                </TableRow>
              ) : (
                decisions.map((row) => {
                  const meta = ACTOR_META[row.actor] || ACTOR_META.system;
                  return (
                    <TableRow key={row.id} hover>
                      <TableCell sx={{ color: "text.secondary", whiteSpace: "nowrap" }}>#{row.id}</TableCell>
                      <TableCell>
                        <Chip size="small" color={meta.color} label={meta.label} variant="outlined" />
                      </TableCell>
                      <TableCell sx={{ fontFamily: "monospace", fontSize: "0.75rem", whiteSpace: "nowrap" }}>
                        {row.action}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>
                        {row.target_type ? `${row.target_type}${row.target_id ? ` #${row.target_id}` : ""}` : "-"}
                      </TableCell>
                      <TableCell sx={{ maxWidth: 360, wordBreak: "break-word" }}>{row.reason || "-"}</TableCell>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>{row.created_at}</TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
}
