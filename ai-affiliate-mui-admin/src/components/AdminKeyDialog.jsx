import React, { useState, useEffect } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from "@mui/material";
import { getAdminApiKey } from "../services/config.js";

/**
 * Dialog nhập/xóa ADMIN_API_KEY lưu trong localStorage khi Workers bật xác thực.
 */
export default function AdminKeyDialog({ open, onClose, onSaved }) {
  const [value, setValue] = useState("");

  useEffect(() => {
    if (open) {
      setValue(getAdminApiKey());
    }
  }, [open]);

  const handleSave = () => {
    const clean = String(value || "").trim();
    try {
      if (clean) {
        window.localStorage.setItem("ai_affiliate_admin_key", clean);
      } else {
        window.localStorage.removeItem("ai_affiliate_admin_key");
      }
    } catch {
      // ignore storage errors
    }
    if (typeof onSaved === "function") onSaved(clean);
    if (typeof onClose === "function") onClose();
  };

  const handleClear = () => {
    setValue("");
    try {
      window.localStorage.removeItem("ai_affiliate_admin_key");
    } catch {
      // ignore
    }
    if (typeof onSaved === "function") onSaved("");
    if (typeof onClose === "function") onClose();
  };

  return (
    <Dialog open={Boolean(open)} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Nhập ADMIN_API_KEY</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Máy chủ yêu cầu khóa xác thực. Khóa sẽ được lưu trong trình duyệt (localStorage) và tự gửi kèm mọi yêu cầu API.
        </Typography>
        <TextField
          autoFocus
          fullWidth
          size="small"
          type="password"
          label="ADMIN_API_KEY"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSave();
          }}
        />
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={handleClear}>
          Xóa khóa
        </Button>
        <Button onClick={onClose}>Hủy</Button>
        <Button variant="contained" onClick={handleSave}>
          Lưu & Tải lại
        </Button>
      </DialogActions>
    </Dialog>
  );
}
