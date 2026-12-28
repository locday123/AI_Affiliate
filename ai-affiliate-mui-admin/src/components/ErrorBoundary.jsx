import React from "react";
import { Box, Button, Paper, Typography, Stack } from "@mui/material";

/**
 * React ErrorBoundary để cô lập lỗi render (tránh trắng toàn bộ giao diện Desktop).
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error("[ErrorBoundary]", this.props.name || "App", error, info?.componentStack);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    if (typeof this.props.onReset === "function") {
      this.props.onReset();
    }
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const label = this.props.name || "Mô-đun";
    const message = String(this.state.error?.message || "Lỗi hiển thị không xác định.");

    return (
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          p: 3,
          minHeight: this.props.fullScreen ? "100vh" : 220,
          bgcolor: this.props.fullScreen ? "#0f172a" : "transparent",
        }}
      >
        <Paper
          elevation={3}
          sx={{
            p: 3,
            maxWidth: 480,
            width: "100%",
            borderRadius: 2,
            border: "1px solid",
            borderColor: "error.light",
          }}
        >
          <Typography variant="h6" color="error.main" gutterBottom fontWeight={600}>
            {label} gặp sự cố hiển thị
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2, wordBreak: "break-word" }}>
            {message}
          </Typography>
          <Stack direction="row" spacing={1.5}>
            <Button variant="contained" size="small" onClick={this.handleReset}>
              Thử lại
            </Button>
            <Button variant="outlined" size="small" onClick={this.handleReload}>
              Tải lại trang
            </Button>
          </Stack>
        </Paper>
      </Box>
    );
  }
}
