import { createTheme } from "@mui/material/styles";

export const THEME_TRANSITION =
  "background-color 2.2s cubic-bezier(0.37, 0, 0.63, 1), color 2.0s cubic-bezier(0.37, 0, 0.63, 1), border-color 2.2s cubic-bezier(0.37, 0, 0.63, 1), box-shadow 2.2s cubic-bezier(0.37, 0, 0.63, 1)";

export const LAMP_FADE_MS = 2200;
export const COLOR_MODE_STORAGE_KEY = "ai_affiliate_color_mode";

export function getSavedColorMode() {
  try {
    const saved = window.localStorage.getItem(COLOR_MODE_STORAGE_KEY);
    return saved === "dark" || saved === "light" ? saved : "light";
  } catch {
    return "light";
  }
}

export function saveColorMode(mode) {
  try {
    window.localStorage.setItem(COLOR_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore
  }
}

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
      fontSize: 13,
      h4: {
        fontWeight: 700,
        fontSize: "1.45rem",
        lineHeight: 1.25,
      },
      h6: {
        fontWeight: 700,
        fontSize: "1rem",
        letterSpacing: "-0.01em",
      },
      subtitle1: {
        fontWeight: 600,
        fontSize: "0.875rem",
      },
      body2: {
        fontSize: "0.8125rem",
      },
      caption: {
        fontSize: "0.75rem",
      },
      button: {
        textTransform: "none",
        fontWeight: 600,
        fontSize: "0.8125rem",
      },
    },
    shape: {
      borderRadius: 10,
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          "*": {
            scrollbarWidth: "thin",
            scrollbarColor: isDark
              ? "rgba(148, 163, 184, 0.28) transparent"
              : "rgba(100, 116, 139, 0.28) transparent",
          },
          "*::-webkit-scrollbar": {
            width: "7px",
            height: "7px",
          },
          "*::-webkit-scrollbar-track": {
            background: "transparent",
          },
          "*::-webkit-scrollbar-thumb": {
            backgroundColor: isDark
              ? "rgba(148, 163, 184, 0.28)"
              : "rgba(100, 116, 139, 0.28)",
            borderRadius: "999px",
            border: "2px solid transparent",
            backgroundClip: "content-box",
          },
          "*::-webkit-scrollbar-thumb:hover": {
            backgroundColor: isDark
              ? "rgba(148, 163, 184, 0.52)"
              : "rgba(100, 116, 139, 0.5)",
          },
          "*::-webkit-scrollbar-button": {
            display: "none",
            width: 0,
            height: 0,
          },
          "*::-webkit-scrollbar-corner": {
            background: "transparent",
          },
          html: {
            WebkitTextSizeAdjust: "100%",
          },
          body: {
            fontSize: "0.8125rem",
            overflowX: "clip",
            WebkitTapHighlightColor: "transparent",
            transition: THEME_TRANSITION,
          },
          code: {
            fontSize: "0.78rem",
            wordBreak: "break-word",
          },
          img: {
            maxWidth: "100%",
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
      MuiDialog: {
        styleOverrides: {
          paper: {
            "@media (max-width:600px)": {
              margin: 12,
              width: "calc(100% - 24px)",
              maxHeight: "calc(100dvh - 24px)",
              "&.MuiDialog-paperFullScreen": {
                margin: 0,
                width: "100%",
                maxHeight: "100dvh",
                borderRadius: 0,
              },
            },
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: ({ theme }) => ({
            backgroundColor: isDark ? "#0f172a" : "#ffffff",
            borderRadius: 8,
            fontSize: "0.8125rem",
            transition: THEME_TRANSITION,
            // Tránh iOS Safari tự zoom khi focus input (< 16px)
            "@media (max-width:600px)": {
              fontSize: "16px",
            },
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
            fontSize: "0.8125rem",
            transition: "color 2.0s cubic-bezier(0.37, 0, 0.63, 1)",
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: ({ theme }) => ({
            backgroundColor: isDark ? "#1e293b" : "#f1f5f9",
            color: isDark ? "#e2e8f0" : "#334155",
            fontWeight: 600,
            fontSize: "0.75rem",
            letterSpacing: "0.02em",
            whiteSpace: "nowrap",
            paddingTop: 10,
            paddingBottom: 10,
            borderColor: theme.palette.divider,
            transition: THEME_TRANSITION,
          }),
          body: ({ theme }) => ({
            fontSize: "0.8125rem",
            paddingTop: 11,
            paddingBottom: 11,
            borderColor: theme.palette.divider,
            transition: THEME_TRANSITION,
          }),
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            fontSize: "0.8125rem",
            touchAction: "manipulation",
            transition:
              "background-color 2.0s cubic-bezier(0.37, 0, 0.63, 1), color 2.0s cubic-bezier(0.37, 0, 0.63, 1), border-color 2.0s cubic-bezier(0.37, 0, 0.63, 1), transform 0.2s ease",
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            touchAction: "manipulation",
          },
        },
      },
    },
  });
}
