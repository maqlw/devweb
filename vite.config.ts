import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// base "./" + hash routes: the build works from any folder on any static host
export default defineConfig({ base: "./", plugins: [react(), tailwindcss()] });
