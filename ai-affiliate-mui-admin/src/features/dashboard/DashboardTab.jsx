import React from "react";
import { Card, CardContent, Grid, Paper, Stack, Typography } from "@mui/material";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import TagOutlinedIcon from "@mui/icons-material/TagOutlined";
import SmartToyOutlinedIcon from "@mui/icons-material/SmartToyOutlined";
import VideoLibraryOutlinedIcon from "@mui/icons-material/VideoLibraryOutlined";
import { API_BASE_URL } from "../../services/config.js";

/**
 * Tab Tổng quan hiển thị nhanh số lượng bản ghi từ các bảng D1
 */
export default function DashboardTab({ stats }) {
  const cards = [
    {
      label: "Sản phẩm",
      value: stats.products,
      color: "#818cf8",
      icon: <Inventory2OutlinedIcon sx={{ color: "#818cf8" }} />,
    },
    {
      label: "Hashtags",
      value: stats.hashtags,
      color: "#2dd4bf",
      icon: <TagOutlinedIcon sx={{ color: "#2dd4bf" }} />,
    },
    {
      label: "Prompts AI",
      value: stats.prompts,
      color: "#34d399",
      icon: <SmartToyOutlinedIcon sx={{ color: "#34d399" }} />,
    },
    {
      label: "Kịch bản & Video",
      value: stats.videos,
      color: "#fbbf24",
      icon: <VideoLibraryOutlinedIcon sx={{ color: "#fbbf24" }} />,
    },
  ];

  return (
    <Stack spacing={3}>
      <Grid container spacing={2.5}>
        {cards.map((item) => (
          <Grid key={item.label} size={{ xs: 12, sm: 6, lg: 3 }}>
            <Card variant="outlined" sx={{ borderRadius: 3 }}>
              <CardContent sx={{ p: 2.5 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="body2" color="text.secondary">
                    {item.label}
                  </Typography>
                  {item.icon}
                </Stack>
                <Typography variant="h4" fontWeight={700} sx={{ mt: 1.5, color: item.color }}>
                  {item.value}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      <Paper variant="outlined" sx={{ p: 3, borderRadius: 3 }}>
        <Typography variant="subtitle1" gutterBottom>
          Trạng thái kết nối Backend
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Database: <strong>ai_affiliate</strong> · Worker API: <code>{API_BASE_URL}</code>
        </Typography>
      </Paper>
    </Stack>
  );
}
