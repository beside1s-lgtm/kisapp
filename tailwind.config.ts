import type { Config } from "tailwindcss"

const config = {
  darkMode: ["class"],
  // [중요] 설정 파일이 루트에 있을 때, src 폴더 내부를 바라보도록 경로 설정
  content: [
    './pages/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './app/**/*.{ts,tsx}',
    './src/**/*.{ts,tsx}',
  ],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      // ShadCN UI 및 globals.css 변수와 매핑되는 색상 설정
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        // 구 테마 색(indigo/violet) → 학교 메인 블루(#0E6EB8) 스케일로 일괄 치환
        // 기존 화면의 bg-indigo-600, text-violet-700 등 하드코딩 클래스가 코드 수정 없이 브랜드 블루로 표시된다.
        // purple 포함 (스쿨버스 '방과후' 표시 등 구분 색도 브랜드 블루로 통일)
        purple: {
          50: "#eef6fc",
          100: "#d9ebf8",
          200: "#b6d8f1",
          300: "#85bde6",
          400: "#4a9bd6",
          500: "#1f82c9",
          600: "#0e6eb8",
          700: "#0b5a97",
          800: "#0d4b7b",
          900: "#103f66",
          950: "#0b2843",
        },
        indigo: {
          50: "#eef6fc",
          100: "#d9ebf8",
          200: "#b6d8f1",
          300: "#85bde6",
          400: "#4a9bd6",
          500: "#1f82c9",
          600: "#0e6eb8",
          700: "#0b5a97",
          800: "#0d4b7b",
          900: "#103f66",
          950: "#0b2843",
        },
        violet: {
          50: "#eef6fc",
          100: "#d9ebf8",
          200: "#b6d8f1",
          300: "#85bde6",
          400: "#4a9bd6",
          500: "#1f82c9",
          600: "#0e6eb8",
          700: "#0b5a97",
          800: "#0d4b7b",
          900: "#103f66",
          950: "#0b2843",
        },
        // 학교 공식 테마 브랜드 색상 토큰 (School Brand Color Tokens)
        brand: {
          DEFAULT: "var(--primary-color, #0E6EB8)",
          blue: {
            DEFAULT: "var(--primary-color, #0E6EB8)",
            hover: "var(--brand-blue-hover, #0b5a97)",
            light: "var(--brand-blue-light, #eef6fc)",
          },
          red: {
            DEFAULT: "var(--secondary-color, #C30D23)",
            hover: "var(--brand-red-hover, #a00b1d)",
            light: "var(--brand-red-light, #fdf2f2)",
          },
          gold: {
            DEFAULT: "var(--accent-color, #CEA320)",
            hover: "var(--brand-gold-hover, #ad881a)",
            light: "var(--brand-gold-light, #fcf8ee)",
          },
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config

export default config