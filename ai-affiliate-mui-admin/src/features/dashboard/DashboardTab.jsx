import React from "react";
import { Box, Card, CardContent, Paper, Stack, Typography } from "@mui/material";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import TagOutlinedIcon from "@mui/icons-material/TagOutlined";
import SmartToyOutlinedIcon from "@mui/icons-material/SmartToyOutlined";
import VideoLibraryOutlinedIcon from "@mui/icons-material/VideoLibraryOutlined";
import { API_BASE_URL } from "../../services/config.js";

/**
 * Tab Tổng quan dùng CSS Grid 4 cột cân đối, khoảng cách thoáng
 */
export default function DashboardTab({ stats }) {
  const cards = [
    {
      label: "Sản phẩm",
      value: stats.products,
      color: "#4f46e5",
      bg: "#eef2ff",
      icon: <Inventory2OutlinedIcon sx={{ color: "#4f46e5", fontSize: 20 }} />,
    },
    {
      label: "Hashtags",
      value: stats.hashtags,
      color: "#0d9488",
      bg: "#f0fdfa",
      icon: <TagOutlinedIcon sx={{ color: "#0d9488", fontSize: 20 }} />,
    },
    {
      label: "Prompts AI",
      value: stats.prompts,
      color: "#16a34a",
      bg: "#f0fdf4",
      icon: <SmartToyOutlinedIcon sx={{ color: "#16a34a", fontSize: 20 }} />,
    },
    {
      label: "Kịch bản & Video",
      value: stats.videos,
      color: "#d97706",
      bg: "#fffbeb",
      icon: <VideoLibraryOutlinedIcon sx={{ color: "#d97706", fontSize: 20 }} />,
    },
  ];

  return (
    <Stack spacing={3}>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            sm: "repeat(2, 1fr)",
            lg: "repeat(4, 1fr)",
          },
          gap: 2.5,
        }}
      >
        {cards.map((item) => (
          <Card key={item.label} variant="outlined">
            <CardContent sx={{ p: 2.5 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="body2" color="text.secondary" fontWeight={500}>
                  {item.label}
                </Typography>
                <Box
                  sx={{
                    width: 36,
                    height: 36,
                    borderRadius: 2,
                    bgcolor: item.bg,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {item.icon}
                </Box>
              </Stack>
              <Typography variant="h4" fontWeight={700} sx={{ mt: 1.5, color: item.color }}>
                {item.value}
              </Typography>
            </CardContent>
          </Card>
        ))}
      </Box>

      <Paper variant="outlined" sx={{ p: 3 }}>
        <Typography variant="subtitle1" gutterBottom>
          Thông tin kết nối Backend
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Database: <strong>ai_affiliate</strong> · Worker API: <code>{API_BASE_URL}</code>
        </Typography>
      </Paper>
    </Stack>
  );
}
