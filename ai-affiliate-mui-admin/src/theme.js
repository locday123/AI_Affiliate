import { createTheme } from "@mui/material/styles";

// Hiệu ứng chuyển sáng/tối chậm rãi kiểu bóng đèn dimmer (~1.15s)
export const THEME_TRANSITION =
  "background-color 1.15s cubic-bezier(0.37, 0, 0.63, 1), color 1.05s cubic-bezier(0.37, 0, 0.63, 1), border-color 1.15s cubic-bezier(0.37, 0, 0.63, 1), box-shadow 1.15s cubic-bezier(0.37, 0, 0.63, 1)";

export const LAMP_FADE_MS = 1150;

/**
 * Tạo theme sáng hoặc tối đồng bộ cho toàn bộ ứng dụng
 */
export function createAppTheme(mode = "light") {
  const isDark = mode === "dark";

  return createTheme({
    palette: {
      mode,
      primary: {
        main: isDark ? "#818cf8" : "#4f46e5",
        light: "#a5b4fc",
        dark: "#3730a3",
      },
      secondary: {
        main: isDark ? "#2dd4bf" : "#0d9488",
      },
      background: {
        default: isDark ? "#0b1120" : "#f8fafc",
        paper: isDark ? "#111827" : "#ffffff",
      },
      text: {
        primary: isDark ? "#f1f5f9" : "#0f172a",
        secondary: isDark ? "#94a3b8" : "#64748b",
      },
      divider: isDark ? "#1e293b" : "#e2e8f0",
    },
    typography: {
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      h6: {
        fontWeight: 700,
        fontSize: "1.125rem",
        letterSpacing: "-0.015em",
      },
      subtitle1: {
        fontWeight: 600,
        fontSize: "0.95rem",
      },
      button: {
        textTransform: "none",
        fontWeight: 600,
      },
    },
    shape: {
      borderRadius: 10,
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            transition: THEME_TRANSITION,
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: ({ theme }) => ({
            backgroundImage: "none",
            backgroundColor: theme.palette.background.paper,
            borderColor: theme.palette.divider,
            boxShadow: isDark
              ? "0 1px 2px rgba(0, 0, 0, 0.35)"
              : "0 1px 2px rgba(15, 23, 42, 0.04)",
            transition: THEME_TRANSITION,
          }),
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: ({ theme }) => ({
            backgroundImage: "none",
            backgroundColor: theme.palette.background.paper,
            borderColor: theme.palette.divider,
            boxShadow: isDark
              ? "0 1px 2px rgba(0, 0, 0, 0.35)"
              : "0 1px 2px rgba(15, 23, 42, 0.04)",
            transition: THEME_TRANSITION,
          }),
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: ({ theme }) => ({
            backgroundColor: isDark ? "#0f172a" : "#ffffff",
            borderRadius: 8,
            transition: THEME_TRANSITION,
            "& fieldset": {
              borderColor: isDark ? "#334155" : "#cbd5e1",
              transition: THEME_TRANSITION,
            },
            "&:hover fieldset": {
              borderColor: theme.palette.primary.main,
            },
          }),
        },
      },
      MuiInputLabel: {
        styleOverrides: {
          root: {
            fontSize: "0.875rem",
            transition: "color 1.05s cubic-bezier(0.37, 0, 0.63, 1)",
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: ({ theme }) => ({
            backgroundColor: isDark ? "#1e293b" : "#f1f5f9",
            color: isDark ? "#e2e8f0" : "#334155",
            fontWeight: 600,
            fontSize: "0.78rem",
            letterSpacing: "0.02em",
            whiteSpace: "nowrap",
            paddingTop: 12,
            paddingBottom: 12,
            borderColor: theme.palette.divider,
            transition: THEME_TRANSITION,
          }),
          body: ({ theme }) => ({
            fontSize: "0.85rem",
            paddingTop: 13,
            paddingBottom: 13,
            borderColor: theme.palette.divider,
            transition: THEME_TRANSITION,
          }),
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            transition:
              "background-color 1s cubic-bezier(0.37, 0, 0.63, 1), color 1s cubic-bezier(0.37, 0, 0.63, 1), border-color 1s cubic-bezier(0.37, 0, 0.63, 1), transform 0.2s ease",
          },
        },
      },
    },
  });
}
