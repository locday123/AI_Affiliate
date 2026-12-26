import React, { useEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import SendIcon from "@mui/icons-material/Send";
import DeleteSweepOutlinedIcon from "@mui/icons-material/DeleteSweepOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import SmartToyOutlinedIcon from "@mui/icons-material/SmartToyOutlined";
import { aiApi } from "../../services/aiApi.js";
import { d1Api } from "../../services/d1Api.js";

const COACH_SCOPE_LABELS = {
  global: "Chung (Global)",
  enrich: "Tavily Enrich",
  script: "Kịch bản AI",
  voice: "Giọng nói / TTS",
  image: "AI Image",
};

const QUICK_STARTERS = [
  "Hiện tại tôi có những quy tắc nào về Tavily?",
  "Viết ngắn gọn hơn đi",
  "Khi Tavily lấy review_count thì bỏ qua bài báo, chỉ lấy trang bán hàng",
];

export default function RuleCoachChat({ onApplied, onNotify }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [applyingId, setApplyingId] = useState(null);
  const [error, setError] = useState("");
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const sendMessage = async (textOverride) => {
    const content = String(textOverride ?? input).trim();
    if (!content || sending) return;
    setError("");
    setInput("");

    const userMsg = { id: `u-${Date.now()}`, role: "user", content };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setSending(true);

    try {
      const apiMessages = nextHistory.map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const res = await aiApi.chatLearningCoach({ messages: apiMessages });
      const d = res?.data || {};
      const assistantMsg = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: String(d.reply || "Mình đã kiểm tra xong."),
        mode: d.mode || "answer",
        options: Array.isArray(d.options) ? d.options : [],
        proposal: d.proposal
          ? {
              ...d.proposal,
              status: "pending",
            }
          : null,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError(err?.message || "Không gửi được tin nhắn tới Trợ lý Quy tắc.");
    } finally {
      setSending(false);
    }
  };

  const updateProposalField = (msgId, field, value) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId && m.proposal
          ? { ...m, proposal: { ...m.proposal, [field]: value } }
          : m
      )
    );
  };

  const handleApplyProposal = async (msg) => {
    const pr = msg?.proposal;
    if (!pr || pr.status === "applied") return;
    setApplyingId(msg.id);
    setError("");
    try {
      if ((pr.action === "update" || pr.action === "reject") && !pr.target_id) {
        setError("Thiếu mã quy tắc (#id) cần cập nhật/bỏ qua nên đã chặn để tránh tạo trùng. Bạn vui lòng nhắn lại kèm #id.");
        setApplyingId(null);
        return;
      }
      if (pr.action === "reject" && pr.target_id) {
        await d1Api.updateAiLearning(pr.target_id, {
          status: "rejected",
          note: pr.note || "Bỏ qua qua Chat Trợ lý Quy tắc",
        });
        onNotify?.(`Đã bỏ qua quy tắc #${pr.target_id}!`, "info");
      } else if (pr.action === "update" && pr.target_id) {
        await d1Api.updateAiLearning(pr.target_id, {
          scope: pr.scope || "global",
          rule_text: String(pr.rule_text || "").trim(),
          note: pr.note || "Cập nhật qua Chat Trợ lý Quy tắc",
        });
        onNotify?.(`Đã cập nhật quy tắc #${pr.target_id}!`, "success");
      } else {
        const res = await d1Api.createAiLearning({
          scope: pr.scope || "global",
          rule_text: String(pr.rule_text || "").trim(),
          note: pr.note || "Tạo qua Chat Trợ lý Quy tắc",
          source: "auto",
          status: "active",
        });
        onNotify?.(
          res?.data?.merged
            ? "Quy tắc trùng nội dung — đã gộp vào dòng cũ!"
            : "Đã lưu quy tắc mới (Đang áp dụng) vào D1!",
          "success"
        );
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id && m.proposal
            ? { ...m, proposal: { ...m.proposal, status: "applied" } }
            : m
        )
      );
      await onApplied?.();
    } catch (err) {
      setError(err?.message || "Áp dụng đề xuất vào D1 thất bại.");
    } finally {
      setApplyingId(null);
    }
  };

  const handleDismissProposal = (msgId) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId && m.proposal
          ? { ...m, proposal: { ...m.proposal, status: "dismissed" } }
          : m
      )
    );
  };

  return (
    <Box
      sx={{
        p: 1.5,
        border: 1,
        borderColor: "divider",
        borderRadius: 2,
        bgcolor: "background.default",
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
        <Stack direction="row" spacing={0.75} alignItems="center">
          <SmartToyOutlinedIcon sx={{ fontSize: 18, color: "primary.main" }} />
          <Typography variant="caption" fontWeight={700}>
            CHAT TRỢ LÝ QUY TẮC (HIỂU RÕ MODULE & HỎI LẠI KHI MƠ HỒ)
          </Typography>
        </Stack>
        {messages.length > 0 && (
          <Tooltip title="Xóa đoạn chat để bắt đầu mới">
            <IconButton size="small" onClick={() => setMessages([])} disabled={sending}>
              <DeleteSweepOutlinedIcon sx={{ fontSize: 17 }} />
            </IconButton>
          </Tooltip>
        )}
      </Stack>

      {error && (
        <Typography variant="caption" color="error.main" display="block" mb={1}>
          {error}
        </Typography>
      )}

      {/* Vùng hội thoại */}
      <Box
        sx={{
          maxHeight: 440,
          overflowY: "auto",
          mb: 1.25,
          pr: 0.5,
          display: "flex",
          flexDirection: "column",
          gap: 1,
        }}
      >
        {messages.length === 0 ? (
          <Box sx={{ py: 1 }}>
            <Typography variant="caption" color="text.secondary" display="block" mb={0.75}>
              Nhắn tự nhiên bằng tiếng Việt — Trợ lý đọc trực tiếp sơ đồ module (`enrich`, `script`,
              `voice`, `image`) và toàn bộ quy tắc trong D1. Nếu bạn nói mơ hồ, nó sẽ hỏi lại kèm
              nút chọn nhanh.
            </Typography>
            <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
              {QUICK_STARTERS.map((q) => (
                <Chip
                  key={q}
                  size="small"
                  variant="outlined"
                  label={q}
                  onClick={() => sendMessage(q)}
                  sx={{ fontSize: "0.68rem", cursor: "pointer" }}
                />
              ))}
            </Stack>
          </Box>
        ) : (
          messages.map((m) => (
            <Box
              key={m.id}
              sx={{
                alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                maxWidth: m.role === "user" ? "85%" : "100%",
                width: m.proposal ? "100%" : "auto",
              }}
            >
              <Box
                sx={{
                  px: 1.25,
                  py: 0.9,
                  borderRadius: 2,
                  border: 1,
                  borderColor: m.role === "user" ? "primary.main" : "divider",
                  bgcolor: m.role === "user" ? "primary.main" : "background.paper",
                  color: m.role === "user" ? "primary.contrastText" : "text.primary",
                }}
              >
                <Typography variant="body2" sx={{ whiteSpace: "pre-line", fontSize: "0.82rem", lineHeight: 1.55 }}>
                  {m.content}
                </Typography>

                {/* Nút chọn nhanh khi AI hỏi lại làm rõ module */}
                {m.mode === "clarify" && Array.isArray(m.options) && m.options.length > 0 && (
                  <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap mt={1}>
                    {m.options.map((opt, idx) => (
                      <Button
                        key={`${opt.label}-${idx}`}
                        size="small"
                        variant="outlined"
                        color="info"
                        disabled={sending}
                        onClick={() => sendMessage(opt.message || opt.label)}
                        sx={{ fontSize: "0.7rem", py: 0.25, textTransform: "none" }}
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </Stack>
                )}

                {/* Thẻ đề xuất (Draft Card) chờ người dùng bấm Áp dụng */}
                {m.proposal && (
                  <Box
                    sx={{
                      mt: 1,
                      p: 1.25,
                      border: 1,
                      borderColor:
                        m.proposal.status === "applied"
                          ? "success.main"
                          : m.proposal.status === "dismissed"
                          ? "divider"
                          : "info.main",
                      borderRadius: 1.5,
                      bgcolor: "background.default",
                    }}
                  >
                    <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" mb={0.75}>
                      <Chip
                        size="small"
                        color={
                          m.proposal.action === "update"
                            ? "info"
                            : m.proposal.action === "reject"
                            ? "warning"
                            : "success"
                        }
                        label={
                          m.proposal.action === "update"
                            ? `Cập nhật #${m.proposal.target_id || "?"}`
                            : m.proposal.action === "reject"
                            ? `Bỏ qua #${m.proposal.target_id || "?"}`
                            : "Tạo quy tắc mới"
                        }
                        sx={{ height: 20, fontSize: "0.65rem" }}
                      />
                      {m.proposal.status === "applied" && (
                        <Chip
                          size="small"
                          color="success"
                          icon={<CheckCircleOutlineIcon sx={{ fontSize: 13 }} />}
                          label="Đã áp dụng vào D1"
                          sx={{ height: 20, fontSize: "0.65rem" }}
                        />
                      )}
                      {m.proposal.status === "dismissed" && (
                        <Chip size="small" label="Đã bỏ qua" sx={{ height: 20, fontSize: "0.65rem" }} />
                      )}
                    </Stack>

                    {m.proposal.scope_reason && (
                      <Typography variant="caption" color="info.main" display="block" mb={0.75}>
                        Lý do chọn module: {m.proposal.scope_reason}
                      </Typography>
                    )}

                    {m.proposal.status === "pending" && m.proposal.action !== "reject" ? (
                      <Stack spacing={1}>
                        <TextField
                          select
                          size="small"
                          label="Module đích"
                          value={m.proposal.scope || "global"}
                          onChange={(e) => updateProposalField(m.id, "scope", e.target.value)}
                          sx={{ maxWidth: 220 }}
                        >
                          {Object.entries(COACH_SCOPE_LABELS).map(([k, lbl]) => (
                            <MenuItem key={k} value={k}>
                              {lbl}
                            </MenuItem>
                          ))}
                        </TextField>
                        <TextField
                          size="small"
                          fullWidth
                          multiline
                          minRows={3}
                          maxRows={10}
                          label="Nội dung quy tắc (Living Prompt)"
                          value={m.proposal.rule_text || ""}
                          onChange={(e) => updateProposalField(m.id, "rule_text", e.target.value)}
                        />
                        <Stack direction="row" spacing={0.75} justifyContent="flex-end">
                          <Button
                            size="small"
                            color="inherit"
                            onClick={() => handleDismissProposal(m.id)}
                            disabled={applyingId === m.id}
                          >
                            Bỏ qua
                          </Button>
                          <Button
                            size="small"
                            variant="contained"
                            color="success"
                            startIcon={
                              applyingId === m.id ? (
                                <CircularProgress size={13} color="inherit" />
                              ) : (
                                <CheckCircleOutlineIcon sx={{ fontSize: 15 }} />
                              )
                            }
                            onClick={() => handleApplyProposal(m)}
                            disabled={applyingId === m.id}
                          >
                            Áp dụng vào D1
                          </Button>
                        </Stack>
                      </Stack>
                    ) : (
                      <Box>
                        <Typography variant="caption" color="text.secondary" display="block" mb={0.25}>
                          Module: <strong>{COACH_SCOPE_LABELS[m.proposal.scope] || m.proposal.scope}</strong>
                        </Typography>
                        {m.proposal.rule_text && (
                          <Typography variant="caption" sx={{ whiteSpace: "pre-line", display: "block" }}>
                            {m.proposal.rule_text}
                          </Typography>
                        )}
                        {m.proposal.status === "pending" && m.proposal.action === "reject" && (
                          <Stack direction="row" spacing={0.75} justifyContent="flex-end" mt={0.75}>
                            <Button size="small" color="inherit" onClick={() => handleDismissProposal(m.id)}>
                              Bỏ qua
                            </Button>
                            <Button
                              size="small"
                              variant="contained"
                              color="warning"
                              onClick={() => handleApplyProposal(m)}
                              disabled={applyingId === m.id}
                            >
                              Xác nhận bỏ qua #{m.proposal.target_id}
                            </Button>
                          </Stack>
                        )}
                      </Box>
                    )}
                  </Box>
                )}
              </Box>
            </Box>
          ))
        )}
        {sending && (
          <Stack direction="row" spacing={1} alignItems="center" sx={{ px: 1 }}>
            <CircularProgress size={14} />
            <Typography variant="caption" color="text.secondary">
              Trợ lý đang đọc quy tắc D1 & kiểm tra module...
            </Typography>
          </Stack>
        )}
        <div ref={bottomRef} />
      </Box>

      {/* Ô nhập tin nhắn */}
      <Stack direction="row" spacing={1} alignItems="flex-end">
        <TextField
          size="small"
          fullWidth
          multiline
          maxRows={4}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              sendMessage();
            }
          }}
          placeholder="Nhắn với Trợ lý: VD 'Thêm ý vào #14: hạn chế từ sáo rỗng' hoặc 'ngắn gọn hơn đi'..."
          disabled={sending}
        />
        <Button
          variant="contained"
          size="small"
          onClick={() => sendMessage()}
          disabled={sending || !input.trim()}
          sx={{ minWidth: 42, height: 38, px: 1.5 }}
        >
          <SendIcon sx={{ fontSize: 17 }} />
        </Button>
      </Stack>
    </Box>
  );
}
