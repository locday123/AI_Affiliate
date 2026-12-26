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
import BuildOutlinedIcon from "@mui/icons-material/BuildOutlined";
import DoneAllIcon from "@mui/icons-material/DoneAll";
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
  "Kiểm tra toàn bộ quy tắc đang có và xem có cặp nào cùng phạm vi đá nhau không",
  "Cập nhật #32 bổ sung ưu tiên lấy review từ người dùng thực tế",
  "Biên dịch toàn bộ quy tắc active của Kịch bản AI thành prompt script_hook_cta mới",
];

function proposalTitle(pr) {
  if (pr.kind === "prompt") return `Xuất bản Prompt: ${pr.prompt_key}`;
  if (pr.kind === "tavily_config") return "Cập nhật cấu hình Tavily";
  if (pr.action === "update") return `Cập nhật #${pr.target_id || "?"}`;
  if (pr.action === "reject") return `Bỏ qua #${pr.target_id || "?"}`;
  return "Tạo quy tắc mới";
}

function proposalColor(pr) {
  if (pr.kind === "prompt") return "secondary";
  if (pr.kind === "tavily_config") return "warning";
  if (pr.action === "update") return "info";
  if (pr.action === "reject") return "warning";
  return "success";
}

export default function RuleCoachChat({ onApplied, onNotify }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [applyingKey, setApplyingKey] = useState(null);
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
      const res = await aiApi.orchestrate({ messages: apiMessages });
      const d = res?.data || {};
      const proposals = Array.isArray(d.proposals)
        ? d.proposals.map((pr, idx) => ({
            ...pr,
            _pid: `${Date.now()}-${idx}`,
            kind: pr.kind || "rule",
            status: "pending",
          }))
        : [];
      const assistantMsg = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: String(d.reply || "Mình đã kiểm tra xong."),
        tool_trace: Array.isArray(d.tool_trace) ? d.tool_trace : [],
        clarify_options: Array.isArray(d.clarify_options) ? d.clarify_options : [],
        proposals,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError(err?.message || "Không gửi được yêu cầu tới AI Orchestrator.");
    } finally {
      setSending(false);
    }
  };

  const updateProposalField = (msgId, pid, field, value) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId) return m;
        return {
          ...m,
          proposals: (m.proposals || []).map((p) =>
            p._pid === pid ? { ...p, [field]: value } : p
          ),
        };
      })
    );
  };

  const setProposalStatus = (msgId, pid, status) => {
    updateProposalField(msgId, pid, "status", status);
  };

  const executeSingleProposal = async (pr) => {
    if (pr.kind === "prompt") {
      const res = await aiApi.compileLearningsPrompt({
        scope: pr.prompt_key === "product_enrich" ? "enrich" : "script",
        prompt_key: pr.prompt_key,
        name: pr.name || "",
        compiled_system_prompt: String(pr.system_prompt || "").trim(),
        save: true,
      });
      const ver = res?.data?.prompt?.version;
      onNotify?.(`Đã xuất bản prompt "${pr.prompt_key}"${ver ? ` (v${ver})` : ""} vào D1!`, "success");
      return;
    }

    if (pr.kind === "tavily_config") {
      await d1Api.updateTavilyConfig(pr.patch || {});
      onNotify?.("Đã cập nhật cấu hình Tavily trong D1!", "success");
      return;
    }

    // Rule proposals
    if ((pr.action === "update" || pr.action === "reject") && !pr.target_id) {
      throw new Error("Thiếu mã quy tắc (#id) hợp lệ nên đã chặn để tránh tạo trùng.");
    }
    if (pr.action === "reject") {
      await d1Api.updateAiLearning(pr.target_id, {
        status: "rejected",
        note: pr.note || "Bỏ qua qua AI Orchestrator",
      });
      onNotify?.(`Đã bỏ qua quy tắc #${pr.target_id}!`, "info");
    } else if (pr.action === "update") {
      await d1Api.updateAiLearning(pr.target_id, {
        scope: pr.scope || "global",
        rule_text: String(pr.rule_text || "").trim(),
        note: pr.note || "Cập nhật qua AI Orchestrator",
      });
      onNotify?.(`Đã cập nhật quy tắc #${pr.target_id}!`, "success");
    } else {
      const res = await d1Api.createAiLearning({
        scope: pr.scope || "global",
        rule_text: String(pr.rule_text || "").trim(),
        note: pr.note || "Tạo qua AI Orchestrator",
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
  };

  const handleApplyProposal = async (msgId, pr) => {
    if (!pr || pr.status === "applied") return;
    setApplyingKey(`${msgId}:${pr._pid}`);
    setError("");
    try {
      await executeSingleProposal(pr);
      setProposalStatus(msgId, pr._pid, "applied");
      await onApplied?.();
    } catch (err) {
      setError(err?.message || "Áp dụng đề xuất vào D1 thất bại.");
    } finally {
      setApplyingKey(null);
    }
  };

  const handleApplyAll = async (msg) => {
    const pending = (msg.proposals || []).filter((p) => p.status === "pending");
    if (!pending.length) return;
    setApplyingKey(`${msg.id}:ALL`);
    setError("");
    try {
      for (const pr of pending) {
        await executeSingleProposal(pr);
        setProposalStatus(msg.id, pr._pid, "applied");
      }
      await onApplied?.();
    } catch (err) {
      setError(err?.message || "Một đề xuất không áp dụng được.");
    } finally {
      setApplyingKey(null);
    }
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
            AI ORCHESTRATOR (TOOL CALLING — TỰ ĐỌC D1 & ĐIỀU PHỐI)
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

      <Box
        sx={{
          maxHeight: 460,
          overflowY: "auto",
          mb: 1.25,
          pr: 0.5,
          display: "flex",
          flexDirection: "column",
          gap: 1.25,
        }}
      >
        {messages.length === 0 ? (
          <Box sx={{ py: 1 }}>
            <Typography variant="caption" color="text.secondary" display="block" mb={0.75}>
              Nói thẳng việc bạn muốn — AI tự gọi tool đọc quy tắc, prompt, sản phẩm, cấu hình
              Tavily thật trong D1 rồi tạo bộ thẻ đề xuất đã qua kiểm tra schema để bạn bấm Áp dụng.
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
          messages.map((m) => {
            const pendingCount = (m.proposals || []).filter((p) => p.status === "pending").length;
            return (
              <Box
                key={m.id}
                sx={{
                  alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                  maxWidth: m.role === "user" ? "85%" : "100%",
                  width: m.proposals?.length ? "100%" : "auto",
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
                  {/* Vết gọi tool (tool_trace) để minh bạch AI đã đọc gì từ D1 */}
                  {m.role === "assistant" && m.tool_trace?.length > 0 && (
                    <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap mb={0.75}>
                      {m.tool_trace.map((tr, i) => (
                        <Chip
                          key={`${tr.tool}-${i}`}
                          size="small"
                          variant="outlined"
                          icon={<BuildOutlinedIcon sx={{ fontSize: 12 }} />}
                          label={tr.summary || tr.tool}
                          sx={{ height: 19, fontSize: "0.62rem", opacity: 0.85 }}
                        />
                      ))}
                    </Stack>
                  )}

                  <Typography variant="body2" sx={{ whiteSpace: "pre-line", fontSize: "0.82rem", lineHeight: 1.55 }}>
                    {m.content}
                  </Typography>

                  {/* Nút chọn nhanh khi fallback hỏi lại */}
                  {m.clarify_options?.length > 0 && (
                    <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap mt={1}>
                      {m.clarify_options.map((opt, idx) => (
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

                  {/* Danh sách Action Cards */}
                  {m.proposals?.length > 0 && (
                    <Stack spacing={1} mt={1}>
                      {pendingCount >= 2 && (
                        <Stack direction="row" justifyContent="flex-end">
                          <Button
                            size="small"
                            variant="contained"
                            color="success"
                            startIcon={
                              applyingKey === `${m.id}:ALL` ? (
                                <CircularProgress size={13} color="inherit" />
                              ) : (
                                <DoneAllIcon sx={{ fontSize: 15 }} />
                              )
                            }
                            onClick={() => handleApplyAll(m)}
                            disabled={Boolean(applyingKey)}
                            sx={{ fontSize: "0.68rem", py: 0.25 }}
                          >
                            Áp dụng tất cả ({pendingCount})
                          </Button>
                        </Stack>
                      )}

                      {m.proposals.map((pr) => {
                        const busy = applyingKey === `${m.id}:${pr._pid}` || applyingKey === `${m.id}:ALL`;
                        return (
                          <Box
                            key={pr._pid}
                            sx={{
                              p: 1.25,
                              border: 1,
                              borderColor:
                                pr.status === "applied"
                                  ? "success.main"
                                  : pr.status === "dismissed"
                                  ? "divider"
                                  : "info.main",
                              borderRadius: 1.5,
                              bgcolor: "background.default",
                            }}
                          >
                            <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" mb={0.75}>
                              <Chip
                                size="small"
                                color={proposalColor(pr)}
                                label={proposalTitle(pr)}
                                sx={{ height: 20, fontSize: "0.65rem" }}
                              />
                              {pr.status === "applied" && (
                                <Chip
                                  size="small"
                                  color="success"
                                  icon={<CheckCircleOutlineIcon sx={{ fontSize: 13 }} />}
                                  label="Đã áp dụng"
                                  sx={{ height: 20, fontSize: "0.65rem" }}
                                />
                              )}
                              {pr.status === "dismissed" && (
                                <Chip size="small" label="Đã bỏ qua" sx={{ height: 20, fontSize: "0.65rem" }} />
                              )}
                            </Stack>

                            {pr.scope_reason && (
                              <Typography variant="caption" color="info.main" display="block" mb={0.75}>
                                Lý do: {pr.scope_reason}
                              </Typography>
                            )}

                            {pr.kind === "prompt" ? (
                              <TextField
                                size="small"
                                fullWidth
                                multiline
                                minRows={4}
                                maxRows={12}
                                label={`System Prompt (${pr.prompt_key})`}
                                value={pr.system_prompt || ""}
                                disabled={pr.status !== "pending"}
                                onChange={(e) =>
                                  updateProposalField(m.id, pr._pid, "system_prompt", e.target.value)
                                }
                                InputProps={{ sx: { fontFamily: "monospace", fontSize: "0.76rem" } }}
                              />
                            ) : pr.kind === "tavily_config" ? (
                              <Box
                                sx={{
                                  p: 1,
                                  borderRadius: 1,
                                  bgcolor: "background.paper",
                                  fontFamily: "monospace",
                                  fontSize: "0.74rem",
                                  whiteSpace: "pre-wrap",
                                }}
                              >
                                {JSON.stringify(pr.patch || {}, null, 2)}
                              </Box>
                            ) : pr.action === "reject" ? (
                              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "pre-line", display: "block" }}>
                                {pr.rule_text}
                              </Typography>
                            ) : pr.status === "pending" ? (
                              <Stack spacing={1}>
                                <TextField
                                  select
                                  size="small"
                                  label="Module đích"
                                  value={pr.scope || "global"}
                                  onChange={(e) =>
                                    updateProposalField(m.id, pr._pid, "scope", e.target.value)
                                  }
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
                                  value={pr.rule_text || ""}
                                  onChange={(e) =>
                                    updateProposalField(m.id, pr._pid, "rule_text", e.target.value)
                                  }
                                />
                              </Stack>
                            ) : (
                              <Typography variant="caption" sx={{ whiteSpace: "pre-line", display: "block" }}>
                                {pr.rule_text}
                              </Typography>
                            )}

                            {pr.status === "pending" && (
                              <Stack direction="row" spacing={0.75} justifyContent="flex-end" mt={1}>
                                <Button
                                  size="small"
                                  color="inherit"
                                  disabled={busy}
                                  onClick={() => setProposalStatus(m.id, pr._pid, "dismissed")}
                                >
                                  Bỏ qua
                                </Button>
                                <Button
                                  size="small"
                                  variant="contained"
                                  color={pr.action === "reject" ? "warning" : "success"}
                                  startIcon={
                                    busy ? (
                                      <CircularProgress size={13} color="inherit" />
                                    ) : (
                                      <CheckCircleOutlineIcon sx={{ fontSize: 15 }} />
                                    )
                                  }
                                  onClick={() => handleApplyProposal(m.id, pr)}
                                  disabled={busy}
                                >
                                  Áp dụng vào D1
                                </Button>
                              </Stack>
                            )}
                          </Box>
                        );
                      })}
                    </Stack>
                  )}
                </Box>
              </Box>
            );
          })
        )}
        {sending && (
          <Stack direction="row" spacing={1} alignItems="center" sx={{ px: 1 }}>
            <CircularProgress size={14} />
            <Typography variant="caption" color="text.secondary">
              Orchestrator đang gọi tool đọc D1 & chuẩn bị đề xuất...
            </Typography>
          </Stack>
        )}
        <div ref={bottomRef} />
      </Box>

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
          placeholder="Yêu cầu bất kỳ: cập nhật #32, gộp quy tắc trùng, quét mâu thuẫn, sửa tavily_config, xuất bản prompt mới..."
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
