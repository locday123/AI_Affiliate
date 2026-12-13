import React, { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";

/**
 * Màn hình đăng nhập bắt buộc mỗi lần mở hoặc tải lại trang.
 * State đăng nhập nằm trong RAM của App nên reload trang sẽ quay về đây.
 */
export default function LoginScreen({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    const result = onLogin(username, password);
    if (!result.success) {
      setError(result.message);
      return;
    }
    setError("");
    setUsername("");
    setPassword("");
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        p: 2,
        background:
          "radial-gradient(circle at 20% 20%, rgba(99, 102, 241, 0.22), transparent 45%), radial-gradient(circle at 80% 80%, rgba(45, 212, 191, 0.14), transparent 45%), #070b14",
      }}
    >
      <Card variant="outlined" sx={{ width: "100%", maxWidth: 420, borderRadius: 3 }}>
        <CardContent sx={{ p: 4 }}>
          <Stack spacing={2} alignItems="center" sx={{ mb: 3 }}>
            <Box
              sx={{
                width: 52,
                height: 52,
                borderRadius: 2.5,
                bgcolor: "primary.dark",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <LockOutlinedIcon />
            </Box>
            <Box textAlign="center">
              <Typography variant="h5" fontWeight={700}>
                AI Affiliate Admin
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                Đăng nhập để kết nối database D1 (ai_affiliate)
              </Typography>
            </Box>
          </Stack>

          <Box component="form" onSubmit={handleSubmit}>
            <Stack spacing={2}>
              <TextField
                label="Tài khoản quản trị"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                fullWidth
                autoFocus
              />
              <TextField
                label="Mật khẩu"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                fullWidth
              />
              {error && <Alert severity="error">{error}</Alert>}
              <Button type="submit" variant="contained" size="large" fullWidth sx={{ py: 1.25 }}>
                Đăng nhập vào hệ thống
              </Button>
            </Stack>
          </Box>

          <Divider sx={{ my: 2.5 }} />
          <Typography variant="caption" color="text.secondary" display="block">
            Mặc định: <strong>admin</strong> / <strong>123456</strong>
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
            Phiên làm việc lưu trên RAM — tải lại trang sẽ yêu cầu đăng nhập lại.
          </Typography>
        </CardContent>
      </Card>
    </Box>
  );
}
