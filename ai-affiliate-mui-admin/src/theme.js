import { createTheme } from "@mui/material/styles";

// Hệ thống theme tối hiện đại, độ tương phản rõ ràng và dễ nhìn cho trang quản trị
export const appTheme = createTheme({
  palette: {
    mode: "dark",
    primary: {
      main: "#818cf8",
      light: "#a5b4fc",
      dark: "#4f46e5",
    },
    secondary: {
      main: "#2dd4bf",
    },
    background: {
      default: "#070b14",
      paper: "#0f172a",
    },
    divider: "rgba(148, 163, 184, 0.14)",
  },
  typography: {
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    h6: {
      fontWeight: 700,
      letterSpacing: "-0.01em",
    },
    subtitle1: {
      fontWeight: 600,
    },
    button: {
      textTransform: "none",
      fontWeight: 600,
    },
  },
  shape: {
    borderRadius: 12,
  },
  components: {
    MuiCard: {
      styleOverrides: {
        root: {
          backgroundImage: "none",
          backgroundColor: "#0f172a",
          borderColor: "rgba(148, 163, 184, 0.16)",
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: "none",
          backgroundColor: "#0f172a",
          borderColor: "rgba(148, 163, 184, 0.16)",
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: "#020617",
          "& fieldset": {
            borderColor: "rgba(148, 163, 184, 0.22)",
          },
          "&:hover fieldset": {
            borderColor: "#818cf8",
          },
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          backgroundColor: "#131c31",
          color: "#cbd5e1",
          fontWeight: 600,
          fontSize: "0.78rem",
          whiteSpace: "nowrap",
          paddingTop: 12,
          paddingBottom: 12,
        },
        body: {
          fontSize: "0.84rem",
          paddingTop: 12,
          paddingBottom: 12,
          borderColor: "rgba(148, 163, 184, 0.1)",
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        contained: {
          boxShadow: "0 4px 14px rgba(79, 70, 229, 0.28)",
        },
      },
    },
  },
});
