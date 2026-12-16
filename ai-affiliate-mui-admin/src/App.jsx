import React, { useState } from "react";
import { CssBaseline, ThemeProvider, createTheme } from "@mui/material";
import AdminStudioShell from "./AdminStudioShell.jsx";

const darkTheme = createTheme({
  palette: {
    mode: "dark",
    primary: { main: "#60a5fa" },
    secondary: { main: "#c084fc" },
    background: {
      default: "#0b1020",
      paper: "#11182c",
    },
  },
});

export default function App() {
  const [videos, setVideos] = useState([]);
  const [products] = useState([]);
  const [prompts, setPrompts] = useState([]);

  const handleCreateVideo = async (payload) => {
    setVideos((prev) => [{ id: Date.now(), ...payload }, ...prev]);
  };

  const handleDeleteVideo = async (id) => {
    setVideos((prev) => prev.filter((item) => item.id !== id));
  };

  const handleCreatePrompt = async (payload) => {
    setPrompts((prev) => [{ id: Date.now(), ...payload }, ...prev]);
  };

  const handleUpdatePrompt = async (id, payload) => {
    setPrompts((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...payload } : item))
    );
  };

  const handleDeletePrompt = async (id) => {
    setPrompts((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <ThemeProvider theme={darkTheme}>
      <CssBaseline />
      <AdminStudioShell
        videos={videos}
        products={products}
        prompts={prompts}
        onCreateVideo={handleCreateVideo}
        onDeleteVideo={handleDeleteVideo}
        onCreatePrompt={handleCreatePrompt}
        onUpdatePrompt={handleUpdatePrompt}
        onDeletePrompt={handleDeletePrompt}
      />
    </ThemeProvider>
  );
}
